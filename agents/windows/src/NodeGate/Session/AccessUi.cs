using System.Drawing;
using System.Drawing.Drawing2D;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>Parâmetros de início de uma sessão remota (do painel, via remote_start).</summary>
/// <remarks>
/// A senha nunca chega à sessão do usuário: o serviço a confere (<see cref="Agent.AccessPolicy"/>)
/// e só manda <see cref="Granted"/>. Aqui fica apenas a confirmação na tela e o código único.
/// </remarks>
internal sealed record StartOptions(string Url, string Sid, string? ViewerName, string? ViewerEmail, bool Granted, string? Otp)
{
    public JsonObject ToPipe() => new()
    {
        ["t"] = "start", ["url"] = Url, ["sid"] = Sid, ["viewerName"] = ViewerName,
        ["viewerEmail"] = ViewerEmail, ["granted"] = Granted, ["otp"] = Otp,
    };

    public static StartOptions FromPipe(JsonObject m) => new(
        (string?)m["url"] ?? "", (string?)m["sid"] ?? "", (string?)m["viewerName"], (string?)m["viewerEmail"],
        (bool?)m["granted"] ?? false, (string?)m["otp"]);
}

/// <summary>
/// Telas mostradas na sessão do usuário durante o acesso remoto (rodam no processo ajudante):
///  - <see cref="ConsentDialog"/>: pede Aceitar/Recusar e mostra o código de acesso único;
///  - <see cref="SessionBanner"/>: aviso fixo com quem está acessando e botão Encerrar.
/// Cada janela roda na própria thread STA com seu laço de mensagens.
/// </summary>
internal static class AccessColors
{
    public static readonly Color Bg = ColorTranslator.FromHtml("#0B1430"), Card = ColorTranslator.FromHtml("#101B3D"),
        Line = ColorTranslator.FromHtml("#26386D"), Fg = ColorTranslator.FromHtml("#E8EDFB"), Fg2 = ColorTranslator.FromHtml("#A9B4D6"),
        Fg3 = ColorTranslator.FromHtml("#6F7CA6"), Brand = ColorTranslator.FromHtml("#0A5CFF"), Cyan = ColorTranslator.FromHtml("#00C8FF"),
        Ok = ColorTranslator.FromHtml("#22D39A"), Err = ColorTranslator.FromHtml("#FF5470");
}

/// <summary>Pede autorização na tela do aparelho. Retorna true se o usuário aceitou.</summary>
internal sealed class ConsentDialog
{
    private Form? _form;
    private volatile bool _accepted;
    private readonly ManualResetEventSlim _closed = new();

    public string? ViewerName { get; init; }
    public string? ViewerEmail { get; init; }
    public string? Otp { get; init; }
    public int TimeoutSec { get; init; } = 60;

    public void Show()
    {
        var t = new Thread(Run) { IsBackground = true, Name = "ng-consent" };
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
    }

    /// <summary>Fecha a janela de fora (ex.: o técnico digitou o código no painel).</summary>
    public void CloseAccepted()
    {
        _accepted = true;
        Close();
    }

    public void Close()
    {
        var f = _form;
        if (f != null) { try { f.BeginInvoke(() => f.Close()); } catch { } }
        else _closed.Set();
    }

    /// <summary>Espera o desfecho (aceitar/recusar/tempo). Bloqueante.</summary>
    public bool Wait()
    {
        _closed.Wait();
        return _accepted;
    }

    private void Run()
    {
        try
        {
            Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
            var f = new Form
            {
                Text = "NodeGate", FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.CenterScreen,
                BackColor = AccessColors.Bg, ForeColor = AccessColors.Fg, ClientSize = new Size(440, Otp != null ? 340 : 268),
                TopMost = true, ShowInTaskbar = false, Font = new Font("Segoe UI", 10f),
            };
            f.Paint += (_, e) => { using var pen = new Pen(AccessColors.Line); e.Graphics.DrawRectangle(pen, 0, 0, f.Width - 1, f.Height - 1); };

            int y = 28;
            void Lbl(string text, float size, Color color, bool bold = false)
            {
                var l = new Label { Text = text, AutoSize = false, Size = new Size(392, size > 13 ? 30 : 48), Location = new Point(24, y),
                    ForeColor = color, Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular), TextAlign = ContentAlignment.TopLeft };
                f.Controls.Add(l); y += l.Height + 4;
            }

            Lbl("Pedido de acesso remoto", 15f, AccessColors.Fg, true);
            var who = string.IsNullOrWhiteSpace(ViewerName) ? "Um técnico" : ViewerName!;
            Lbl($"{who}{(string.IsNullOrWhiteSpace(ViewerEmail) ? "" : $"  ·  {ViewerEmail}")}", 10.5f, AccessColors.Fg2);
            Lbl("quer ver e controlar esta tela pelo painel NodeGate.", 10.5f, AccessColors.Fg3);

            if (Otp != null)
            {
                y += 6;
                var box = new Panel { Location = new Point(24, y), Size = new Size(392, 58), BackColor = AccessColors.Card };
                box.Paint += (_, e) => { using var pen = new Pen(AccessColors.Line); e.Graphics.DrawRectangle(pen, 0, 0, box.Width - 1, box.Height - 1); };
                box.Controls.Add(new Label { Text = "Código de acesso único", AutoSize = true, Location = new Point(14, 9), ForeColor = AccessColors.Fg3, Font = new Font("Segoe UI", 8.5f) });
                box.Controls.Add(new Label { Text = Spaced(Otp!), AutoSize = true, Location = new Point(12, 24), ForeColor = AccessColors.Cyan, Font = new Font("Consolas", 18f, FontStyle.Bold) });
                f.Controls.Add(box); y += 70;
            }

            var btnDeny = Pill("Recusar", AccessColors.Card, AccessColors.Fg, 24, y);
            var btnOk = Pill("Aceitar", AccessColors.Brand, Color.White, 232, y);
            btnDeny.Click += (_, _) => { _accepted = false; f.Close(); };
            btnOk.Click += (_, _) => { _accepted = true; f.Close(); };
            f.Controls.Add(btnDeny); f.Controls.Add(btnOk);

            var left = TimeoutSec;
            var timer = new System.Windows.Forms.Timer { Interval = 1000 };
            timer.Tick += (_, _) => { if (--left <= 0) { timer.Stop(); f.Close(); } else btnDeny.Text = $"Recusar ({left})"; };

            _form = f;
            f.FormClosed += (_, _) => { timer.Stop(); _form = null; _closed.Set(); };
            f.Shown += (_, _) => { timer.Start(); Native.SetForegroundWindow(f.Handle); };
            Application.Run(f);
        }
        catch (Exception e) { Log.Warn("consentimento: " + e.Message); _closed.Set(); }
    }

    private static Button Pill(string text, Color back, Color fore, int x, int y)
    {
        var b = new Button { Text = text, FlatStyle = FlatStyle.Flat, BackColor = back, ForeColor = fore, Cursor = Cursors.Hand,
            Size = new Size(184, 46), Location = new Point(x, y), Font = new Font("Segoe UI", 11f, FontStyle.Bold) };
        b.FlatAppearance.BorderSize = 0;
        return b;
    }

    private static string Spaced(string s) => string.Join(" ", s.ToCharArray());
}

/// <summary>Aviso fixo no topo: quem está acessando + botão Encerrar. Thread STA própria.</summary>
internal sealed class SessionBanner
{
    private Form? _form;
    private readonly Action _onEnd;
    private readonly string _text;

    public SessionBanner(string? viewerName, string? viewerEmail, Action onEnd)
    {
        _onEnd = onEnd;
        var who = string.IsNullOrWhiteSpace(viewerName) ? "Técnico NodeGate" : viewerName!;
        _text = string.IsNullOrWhiteSpace(viewerEmail) ? who : $"{who}  ·  {viewerEmail}";
    }

    public void Show()
    {
        var t = new Thread(Run) { IsBackground = true, Name = "ng-banner" };
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
    }

    public void Hide()
    {
        var f = _form;
        if (f != null) { try { f.BeginInvoke(() => f.Close()); } catch { } }
    }

    private void Run()
    {
        try
        {
            var f = new Form
            {
                FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, BackColor = AccessColors.Brand,
                ShowInTaskbar = false, TopMost = true, Size = new Size(430, 44), Font = new Font("Segoe UI", 9.5f),
            };
            var scr = Screen.PrimaryScreen!.WorkingArea;
            f.Location = new Point(scr.X + (scr.Width - f.Width) / 2, scr.Y + 10);
            f.Region = Rounded(f.ClientRectangle, 18);

            var dot = new Label { Text = "●", AutoSize = true, ForeColor = Color.White, Location = new Point(14, 12), Font = new Font("Segoe UI", 9f) };
            var lbl = new Label { Text = "Acesso remoto · " + _text, AutoSize = true, ForeColor = Color.White, Location = new Point(34, 13), Font = new Font("Segoe UI", 9.5f, FontStyle.Bold) };
            var end = new Button { Text = "Encerrar", FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(40, 255, 255, 255), ForeColor = Color.White,
                Cursor = Cursors.Hand, Font = new Font("Segoe UI", 9f, FontStyle.Bold), AutoSize = false };
            end.FlatAppearance.BorderSize = 0;
            f.Controls.AddRange([dot, lbl, end]);

            void Layout()
            {
                f.Width = Math.Min(680, 34 + lbl.PreferredWidth + 14 + 92 + 14);
                end.Size = new Size(84, 28);
                end.Location = new Point(f.Width - 98, 8);
                f.Location = new Point(scr.X + (scr.Width - f.Width) / 2, scr.Y + 10);
                f.Region = Rounded(f.ClientRectangle, 18);
            }
            end.Click += (_, _) => { try { _onEnd(); } catch { } f.Close(); };
            f.Shown += (_, _) => Layout();
            _form = f;
            f.FormClosed += (_, _) => _form = null;
            Application.Run(f);
        }
        catch (Exception e) { Log.Warn("banner: " + e.Message); }
    }

    private static Region Rounded(Rectangle r, int radius)
    {
        int d = radius * 2;
        var p = new GraphicsPath();
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return new Region(p);
    }
}

/// <summary>
/// Lado da tela da autorização: o serviço já decidiu senha/bloqueio; aqui, se ele pedir,
/// mostra Aceitar/Recusar com um código único que o técnico pode digitar no painel.
/// Chama <c>report(status, método)</c> ("ok"/"prompt"/"denied") e <c>grant</c> ao liberar.
/// </summary>
internal static class AccessGate
{
    private static readonly object Lock = new();
    private static ConsentDialog? _dialog;
    private static string? _otp;
    private static string? _grantedSid;
    private static string? _dialogMethod = "confirmação";

    public static void Handle(StartOptions o, Action<string, string?> report, Action grant)
    {
        lock (Lock)
        {
            // Já autorizada: reconexões do aparelho na mesma sessão não pedem de novo.
            if (!string.IsNullOrEmpty(o.Sid) && o.Sid == _grantedSid) { report("ok", null); grant(); return; }

            bool otpOk = _otp != null && !string.IsNullOrEmpty(o.Otp) &&
                         string.Equals(o.Otp.Replace(" ", ""), _otp, StringComparison.OrdinalIgnoreCase);
            if (o.Granted || otpOk)
            {
                var method = o.Granted ? null : "código";
                if (_dialog != null) { _dialogMethod = method; _dialog.CloseAccepted(); return; } // null: o serviço já registrou qual senha // a thread de espera libera
                _otp = null; _grantedSid = o.Sid; report("ok", method); grant(); return;
            }

            // Confirmação na tela (acesso único). Uma de cada vez.
            if (_dialog != null) { report("prompt", null); return; }
            _otp = RandomCode();
            _dialogMethod = "confirmação";
            report("prompt", null);
            var dlg = new ConsentDialog { ViewerName = o.ViewerName, ViewerEmail = o.ViewerEmail, Otp = _otp, TimeoutSec = 60 };
            _dialog = dlg;
            dlg.Show();
            new Thread(() =>
            {
                bool ok = dlg.Wait();
                lock (Lock)
                {
                    _dialog = null;
                    _otp = null;
                    if (ok) { _grantedSid = o.Sid; report("ok", _dialogMethod); grant(); }
                    else report("denied", null);
                }
            }) { IsBackground = true, Name = "ng-consent-wait" }.Start();
        }
    }

    /// <summary>Cancela um pedido pendente (sessão parada / técnico desistiu).</summary>
    public static void Cancel()
    {
        lock (Lock) { _dialog?.Close(); _dialog = null; _otp = null; _grantedSid = null; }
    }

    private static string RandomCode()
    {
        var n = System.Security.Cryptography.RandomNumberGenerator.GetInt32(0, 1_000_000);
        return n.ToString("D6");
    }
}
