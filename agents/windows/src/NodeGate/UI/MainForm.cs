using System.Drawing.Drawing2D;
using NodeGate.Agent;
using NodeGate.Common;
using NodeGate.Setup;

namespace NodeGate.UI;

/// <summary>
/// Instalador do NodeGate no Windows (elevado):
///   não instalado → instalar (e já vincular, se houver código)
///   versão mais nova → atualizar
///   instalado sem vínculo → digitar o código do painel
///   pronto → aponta para o app da bandeja, onde fica todo o resto
/// </summary>
internal sealed class MainForm : Form
{
    private static readonly Color Bg = ColorTranslator.FromHtml("#050A1A"), Surface = ColorTranslator.FromHtml("#0B1430"),
        Line = ColorTranslator.FromHtml("#1C2A55"), Fg = ColorTranslator.FromHtml("#E8EDFB"), Fg2 = ColorTranslator.FromHtml("#A9B4D6"),
        Fg3 = ColorTranslator.FromHtml("#6F7CA6"), Brand = ColorTranslator.FromHtml("#0A5CFF"), Cyan = ColorTranslator.FromHtml("#00C8FF"),
        Ok = ColorTranslator.FromHtml("#22D39A"), Warn = ColorTranslator.FromHtml("#FFB547"), Err = ColorTranslator.FromHtml("#FF5470");

    private readonly Panel _card = new();
    private readonly System.Windows.Forms.Timer _timer = new() { Interval = 2000 };
    private readonly string? _initialCode;
    private string _mode = "";
    private bool _busy;

    // controles reaproveitados entre telas
    private TextBox? _code;
    private Button? _primary;
    private Label? _msg, _statusText, _statusDot;

    public MainForm(string? code)
    {
        _initialCode = code;
        Text = "NodeGate";
        Icon = Icon.ExtractAssociatedIcon(Paths.CurrentExe);
        BackColor = Bg;
        ForeColor = Fg;
        Font = new Font("Segoe UI", 10f);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(560, 560);
        AutoScaleMode = AutoScaleMode.Dpi;

        var header = new Panel { Dock = DockStyle.Top, Height = 92, BackColor = Bg };
        header.Paint += PaintHeader;
        _card.SetBounds(24, 96, 512, 420);
        _card.BackColor = Surface;
        _card.Paint += (_, e) => RoundBorder(e.Graphics, _card.ClientRectangle, Line);
        var version = new Label { Text = "v" + Paths.Version, ForeColor = Fg3, AutoSize = true, Font = new Font(Font.FontFamily, 8f), Location = new Point(24, 528) };
        Controls.AddRange([header, _card, version]);

        _timer.Tick += (_, _) => Render();
        Shown += (_, _) => { Render(); _timer.Start(); };
    }

    // ───────────────────────── telas ─────────────────────────

    private void Render()
    {
        if (_busy) return;
        var installed = Installer.IsInstalled;
        var cfg = AgentConfig.Load();
        var mode = !installed ? "install" : Installer.IsUpgrade ? "update" : !cfg.Paired ? "pair" : "status";
        if (mode != _mode) { _mode = mode; Build(mode, cfg); }
        if (mode == "status") UpdateStatus();
    }

    private void Build(string mode, AgentConfig cfg)
    {
        _card.SuspendLayout();
        _card.Controls.Clear();
        _code = null; _primary = null; _msg = null; _statusText = null; _statusDot = null;
        int y = 22;
        Label Add(string text, float size, Color color, bool bold = false, int h = 0)
        {
            var l = new Label
            {
                Text = text, ForeColor = color, BackColor = Surface, AutoSize = h == 0, MaximumSize = new Size(464, 0),
                Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular), Location = new Point(24, y),
            };
            if (h > 0) l.Size = new Size(464, h);
            _card.Controls.Add(l);
            y += (h > 0 ? h : l.PreferredHeight) + 6;
            return l;
        }

        switch (mode)
        {
            case "install":
                Add("Instalar o NodeGate", 15, Fg, true);
                Add("O NodeGate roda como serviço do Windows: o computador fica disponível no painel mesmo na tela de login e volta sozinho após reiniciar.", 9.5f, Fg2);
                y += 8;
                Add("Código de vinculação (opcional)", 9, Fg3);
                _code = CodeBox(ref y);
                _primary = PrimaryButton("Instalar", ref y, () => Run(DoInstall));
                _msg = Add("", 9.5f, Fg2, h: 40);
                break;

            case "update":
                Add("Atualizar o NodeGate", 15, Fg, true);
                Add($"Este computador já tem o NodeGate v{Installer.InstalledVersion?.ToString(3)}. Este arquivo é a v{Paths.Version}.", 9.5f, Fg2);
                Add("A atualização mantém o vínculo com o painel e as configurações. O acesso remoto fica indisponível por alguns segundos enquanto o serviço reinicia.", 9.5f, Fg3);
                y += 8;
                _primary = PrimaryButton("Atualizar agora", ref y, () => Run(DoInstall));
                _msg = Add("", 9.5f, Fg2, h: 40);
                break;

            case "pair":
                Add("Vincular este computador", 15, Fg, true);
                Add("No painel NodeGate, vá em Aparelhos → Adicionar aparelho → Computador Windows e digite aqui o código gerado.", 9.5f, Fg2);
                y += 8;
                _code = CodeBox(ref y);
                _primary = PrimaryButton("Vincular", ref y, () => Run(DoPair));
                _msg = Add("", 9.5f, Fg2, h: 40);
                LinkButton("Desinstalar", 360, 286, () => Installer.Uninstall(false));
                break;

            case "status":
                Add(cfg.Name ?? Environment.MachineName, 15, Fg, true);
                Add(cfg.Org ?? "", 10, Fg2);
                y += 10;
                _statusDot = new Label { Text = "●", ForeColor = Warn, BackColor = Surface, AutoSize = true, Font = new Font("Segoe UI", 12f), Location = new Point(22, y - 3) };
                _statusText = new Label { Text = "Conectando…", ForeColor = Fg, BackColor = Surface, AutoSize = true, Location = new Point(46, y) };
                _card.Controls.AddRange([_statusDot, _statusText]);
                y += 40;
                y += 6;
                var sep = new Panel { BackColor = Line, Location = new Point(24, y), Size = new Size(464, 1) };
                _card.Controls.Add(sep); y += 16;
                Add("Tudo pronto", 12, Fg, true);
                Add("O NodeGate fica no ícone perto do relógio do Windows. Por ele você vê a senha de acesso, quem está acessando, encerra ou bloqueia acessos, define a senha fixa e consulta o histórico.", 9.5f, Fg2);
                y += 6;
                _primary = PrimaryButton("Abrir o NodeGate", ref y, () => { OpenApp(); Close(); });

                if (!Installer.RunningInstalled)
                    LinkButton("Reinstalar com este arquivo", 24, 380, () => Run(DoInstall));
                LinkButton("Desinstalar", 400, 380, () => { Installer.Uninstall(false); if (!Installer.IsInstalled) Close(); });
                break;
        }
        if (_code != null && _initialCode != null) _code.Text = Format(_initialCode);
        _card.ResumeLayout();
        if (_code != null) ActiveControl = _code;
        else if (_primary != null) ActiveControl = _primary; // Enter confirma (ex.: "Atualizar agora")
    }

    private void UpdateStatus()
    {
        if (_statusText == null || _statusDot == null) return;
        var st = AgentStatus.Read();
        bool fresh = st != null && DateTime.UtcNow - st.Updated < TimeSpan.FromSeconds(90);
        bool online = st is { Connected: true } && fresh;
        _statusDot.ForeColor = online ? Ok : Warn;
        _statusText.Text = online
            ? st!.SessionActive ? "Conectado · sessão remota em andamento" : "Conectado ao NodeGate"
            : st?.Error is { } e && fresh ? "Sem conexão: " + Trim(e, 60) : "Conectando…";
    }

    // ───────────────────────── ações ─────────────────────────

    private async void Run(Func<Task> action)
    {
        if (_busy) return;
        _busy = true;
        if (_primary != null) _primary.Enabled = false;
        try { await action(); }
        catch (Exception e) { Msg(e.Message, Err); Log.Warn("ui: " + e.Message); }
        finally
        {
            _busy = false;
            if (_primary != null && !_primary.IsDisposed) _primary.Enabled = true;
            Render();
        }
    }

    private async Task DoInstall()
    {
        var code = _code?.Text;
        await Task.Run(() => Installer.Install(s => BeginInvoke(() => Msg(s, Fg2))));
        if (!string.IsNullOrWhiteSpace(code) && !AgentConfig.Load().Paired)
        {
            Msg("Vinculando…", Fg2);
            await AgentCore.Pair(AgentConfig.Load().Server, code);
        }
        _mode = "";
    }

    private async Task DoPair()
    {
        Msg("Vinculando…", Fg2);
        await AgentCore.Pair(AgentConfig.Load().Server, _code?.Text ?? "");
        _mode = "";
    }

    /// <summary>
    /// Abre o app da bandeja como o usuário (esta janela é elevada: abrir direto deixaria o app
    /// como administrador). O Explorer lança sem elevação; sem argumentos o executável instalado
    /// mostra a janela, ou acorda a instância que o serviço já abriu.
    /// </summary>
    private static void OpenApp()
    {
        try
        {
            Native.AllowSetForegroundWindow(Native.ASFW_ANY);
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"\"{Paths.InstalledExe}\"") { UseShellExecute = false });
        }
        catch (Exception e) { Log.Warn("abrir o app: " + e.Message); }
    }

    private void Msg(string text, Color color)
    {
        if (_msg == null || _msg.IsDisposed) return;
        _msg.Text = text; _msg.ForeColor = color;
    }

    // ───────────────────────── controles ─────────────────────────

    private TextBox CodeBox(ref int y)
    {
        var holder = new Panel { BackColor = ColorTranslator.FromHtml("#070E24"), Location = new Point(24, y), Size = new Size(464, 52) };
        holder.Paint += (_, e) => RoundBorder(e.Graphics, holder.ClientRectangle, holder.ContainsFocus ? Brand : ColorTranslator.FromHtml("#26386D"));
        var tb = new TextBox
        {
            BorderStyle = BorderStyle.None, BackColor = holder.BackColor, ForeColor = Fg, CharacterCasing = CharacterCasing.Upper,
            Font = new Font("Consolas", 18f, FontStyle.Bold), TextAlign = HorizontalAlignment.Center, MaxLength = 12,
            PlaceholderText = "CÓDIGO", Location = new Point(12, 12), Width = 440,
        };
        tb.GotFocus += (_, _) => holder.Invalidate();
        tb.LostFocus += (_, _) => holder.Invalidate();
        tb.KeyDown += (_, e) => { if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; _primary?.PerformClick(); } };
        holder.Controls.Add(tb);
        _card.Controls.Add(holder);
        y += 64;
        return tb;
    }

    private Button PrimaryButton(string text, ref int y, Action onClick)
    {
        var b = new Button
        {
            Text = text, FlatStyle = FlatStyle.Flat, BackColor = Brand, ForeColor = Color.White, Cursor = Cursors.Hand,
            Font = new Font("Segoe UI", 11f, FontStyle.Bold), Location = new Point(24, y), Size = new Size(464, 46),
        };
        b.FlatAppearance.BorderSize = 0;
        b.FlatAppearance.MouseOverBackColor = ColorTranslator.FromHtml("#2F7DFF");
        b.Click += (_, _) => onClick();
        _card.Controls.Add(b);
        AcceptButton = b;
        y += 58;
        return b;
    }

    private void LinkButton(string text, int x, int y, Action onClick)
    {
        var l = new LinkLabel
        {
            Text = text, AutoSize = true, Location = new Point(x, y), BackColor = Surface, LinkColor = Fg2, ActiveLinkColor = Cyan,
            LinkBehavior = LinkBehavior.HoverUnderline, Font = new Font("Segoe UI", 9f),
        };
        l.LinkClicked += (_, _) => onClick();
        _card.Controls.Add(l);
    }

    private static string Format(string code)
    {
        var c = new string(code.ToUpperInvariant().Where(char.IsLetterOrDigit).ToArray());
        return c.Length == 8 ? c[..4] + "-" + c[4..] : c;
    }

    private static string Trim(string s, int n) => s.Length <= n ? s : s[..n] + "…";

    private void PaintHeader(object? sender, PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
        var mark = new Rectangle(24, 26, 44, 44);
        using (var path = Rounded(mark, 10))
        using (var br = new LinearGradientBrush(mark, Brand, Cyan, 45f))
            g.FillPath(br, path);
        using (var f = new Font("Segoe UI", 20f, FontStyle.Bold))
        {
            TextRenderer.DrawText(g, "N", f, mark, Color.White, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            TextRenderer.DrawText(g, "NodeGate", f, new Point(78, 29), Fg);
        }
    }

    private static void RoundBorder(Graphics g, Rectangle r, Color c)
    {
        g.SmoothingMode = SmoothingMode.AntiAlias;
        r.Width -= 1; r.Height -= 1;
        using var p = Rounded(r, 12);
        using var pen = new Pen(c);
        g.DrawPath(pen, p);
    }

    private static GraphicsPath Rounded(Rectangle r, int radius)
    {
        int d = radius * 2;
        var p = new GraphicsPath();
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }
}
