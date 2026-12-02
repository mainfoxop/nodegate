using System.Text.Json.Nodes;

namespace NodeGate.UI;

/// <summary>Base dos diálogos do app: escuro, sem redimensionar, centralizado na janela.</summary>
internal class DarkDialog : Form
{
    protected int Y = 24;
    protected const int W = 420;

    protected DarkDialog(string title, int height)
    {
        Text = title;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        StartPosition = FormStartPosition.CenterParent;
        MaximizeBox = false; MinimizeBox = false; ShowInTaskbar = false;
        BackColor = Theme.Surface; ForeColor = Theme.Fg; Font = Theme.F(10f);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(W + 48, height);
        try { Icon = Icon.ExtractAssociatedIcon(Common.Paths.CurrentExe); } catch { }
    }

    protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); Theme.DarkTitle(Handle); }

    protected Label Add(string text, float size, Color color, bool bold = false)
    {
        var l = Theme.Lbl(text, size, color, 24, Y, bold, W);
        Controls.Add(l);
        Y += l.PreferredHeight + 8;
        return l;
    }

    protected TextBox Field(string hint)
    {
        var holder = new Panel { BackColor = Theme.Input, Location = new Point(24, Y), Size = new Size(W, 42) };
        var tb = new TextBox
        {
            BorderStyle = BorderStyle.None, BackColor = Theme.Input, ForeColor = Theme.Fg, UseSystemPasswordChar = true,
            Font = Theme.F(11f), PlaceholderText = hint, Location = new Point(12, 11), Width = W - 24,
        };
        holder.Paint += (_, e) => { using var pen = new Pen(holder.ContainsFocus ? Theme.Brand : Theme.Line2); e.Graphics.DrawRectangle(pen, 0, 0, holder.Width - 1, holder.Height - 1); };
        tb.GotFocus += (_, _) => holder.Invalidate();
        tb.LostFocus += (_, _) => holder.Invalidate();
        holder.Controls.Add(tb);
        Controls.Add(holder);
        Y += 52;
        return tb;
    }
}

/// <summary>Pede autorização para uma alteração que diminui a proteção.</summary>
internal sealed class AuthorizeDialog : DarkDialog
{
    public readonly record struct Result(string? Password, bool Admin);

    private Result _result;

    private AuthorizeDialog(bool hasFixed) : base("Confirmar alteração — NodeGate", hasFixed ? 290 : 210)
    {
        Add("Confirme que é você", 13f, Theme.Fg, true);
        Add(hasFixed
            ? "Esta alteração diminui a proteção do computador. Digite a senha fixa atual ou confirme como administrador do Windows."
            : "Esta alteração diminui a proteção do computador e precisa da confirmação de um administrador do Windows.", 9.5f, Theme.Fg2);
        TextBox? pass = hasFixed ? Field("Senha fixa atual") : null;
        Y += 6;
        var ok = Theme.Btn(hasFixed ? "Confirmar" : "Continuar como administrador", Theme.Kind.Primary, 24, Y);
        Controls.Add(ok);
        ok.Click += (_, _) =>
        {
            if (pass != null && pass.Text.Length == 0) { pass.Focus(); return; }
            _result = pass != null ? new Result(pass.Text, false) : new Result(null, true);
            DialogResult = DialogResult.OK;
        };
        int x = ok.Right + 10;
        if (hasFixed)
        {
            var admin = Theme.Btn("Usar administrador", Theme.Kind.Secondary, x, Y);
            admin.Click += (_, _) => { _result = new Result(null, true); DialogResult = DialogResult.OK; };
            Controls.Add(admin);
            x = admin.Right + 10;
        }
        var cancel = Theme.Btn("Cancelar", Theme.Kind.Ghost, x, Y);
        cancel.Click += (_, _) => DialogResult = DialogResult.Cancel;
        Controls.Add(cancel);
        AcceptButton = ok; CancelButton = cancel;
    }

    public static Result Ask(IWin32Window? owner, bool hasFixed)
    {
        using var d = new AuthorizeDialog(hasFixed);
        return d.ShowDialog(owner) == DialogResult.OK ? d._result : default;
    }
}

/// <summary>Define ou troca a senha fixa (acesso não assistido).</summary>
internal sealed class FixedPasswordDialog : DarkDialog
{
    private readonly TrayApp _app;
    private readonly TextBox? _current;
    private readonly TextBox _pass, _confirm;
    private readonly Label _msg;

    public FixedPasswordDialog(TrayApp app, bool hasFixed) : base(hasFixed ? "Alterar senha fixa — NodeGate" : "Definir senha fixa — NodeGate", hasFixed ? 400 : 344)
    {
        _app = app;
        Add(hasFixed ? "Alterar senha fixa" : "Definir senha fixa", 13f, Theme.Fg, true);
        Add("Com a senha fixa, quem tem acesso à sua conta no painel entra neste computador mesmo sem ninguém na frente dele. Use pelo menos 6 caracteres e não a reutilize.", 9.5f, Theme.Fg2);
        if (hasFixed) _current = Field("Senha fixa atual");
        _pass = Field("Nova senha");
        _confirm = Field("Repetir a nova senha");
        _msg = Add("", 9.5f, Theme.Err);
        _msg.MinimumSize = new Size(W, 20);
        var save = Theme.Btn("Salvar", Theme.Kind.Primary, 24, ClientSize.Height - 62, 120);
        var cancel = Theme.Btn("Cancelar", Theme.Kind.Ghost, 154, ClientSize.Height - 62, 120);
        save.Click += async (_, _) => await Save();
        cancel.Click += (_, _) => DialogResult = DialogResult.Cancel;
        Controls.AddRange([save, cancel]);
        AcceptButton = save; CancelButton = cancel;
    }

    private async Task Save()
    {
        if (_pass.Text.Length < 6) { _msg.Text = "A senha precisa de pelo menos 6 caracteres."; return; }
        if (_pass.Text != _confirm.Text) { _msg.Text = "As senhas não coincidem."; return; }
        if (_current != null && _current.Text.Length == 0) { _msg.Text = "Digite a senha fixa atual."; return; }
        var args = new JsonObject { ["password"] = _pass.Text };
        if (_current != null) args["current"] = _current.Text;
        Enabled = false;
        try
        {
            await Task.Run(() => ControlClient.Call("fixed_set", args));
            await _app.Refresh();
            DialogResult = DialogResult.OK;
        }
        catch (Exception e) { _msg.Text = e.Message; }
        finally { Enabled = true; }
    }
}
