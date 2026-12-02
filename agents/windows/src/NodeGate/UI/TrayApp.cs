using System.Diagnostics;
using System.Text.Json.Nodes;
using NodeGate.Common;
using NodeGate.Setup;

namespace NodeGate.UI;

/// <summary>Último estado lido do serviço (null = serviço fora do ar).</summary>
internal sealed class AgentState
{
    public JsonObject? Raw { get; init; }
    public string? ServiceError { get; init; }

    public bool ServiceUp => Raw != null;
    public bool Paired => (bool?)Raw?["paired"] ?? false;
    public bool Connected => (bool?)Raw?["connected"] ?? false;
    public bool Admin => (bool?)Raw?["admin"] ?? false;
    public string? Str(string key) => (string?)Raw?[key];
    public JsonObject Access => Raw?["access"]?.AsObject() ?? [];
    public bool Blocked => (bool?)Access["blocked"] ?? false;
    public bool HasFixed => (bool?)Access["fixed"] ?? false;
    public bool VariableEnabled => (bool?)Access["variableEnabled"] ?? false;
    public string? Variable => (string?)Access["variable"];
    public bool Rotate => (bool?)Access["rotate"] ?? true;
    public bool Consent => (bool?)Access["consent"] ?? false;
    public DateTime? LockedUntil => DateTime.TryParse((string?)Access["lockedUntil"], null, System.Globalization.DateTimeStyles.RoundtripKind, out var d) ? d : null;
    public JsonObject? Current => Raw?["current"]?.AsObject();
    public bool InSession => (string?)Current?["result"] == "ok";
    public JsonObject? Last => Raw?["last"]?.AsObject();
    public JsonObject Perms => Raw?["perms"]?.AsObject() ?? [];

    public static string Who(JsonObject? e)
    {
        var name = (string?)e?["name"];
        return string.IsNullOrWhiteSpace(name) ? "Técnico NodeGate" : name!;
    }
}

/// <summary>
/// App da bandeja (roda como o usuário logado, sem UAC): ícone perto do relógio, menu,
/// avisos de acesso e a janela completa. Fechar a janela só a esconde.
/// </summary>
internal sealed class TrayApp : ApplicationContext
{
    private readonly NotifyIcon _icon;
    private readonly ContextMenuStrip _menu;
    private readonly ToolStripMenuItem _miStatus, _miEnd, _miBlock, _miCopy;
    private readonly System.Windows.Forms.Timer _poll = new() { Interval = 2000 };
    private readonly Icon _baseIcon;
    private Icon? _stateIcon;
    private AppWindow? _window;
    private bool _polling, _hiddenHintShown;
    private string? _notifiedSid;
    private string? _lastLockNotice;

    public AgentState State { get; private set; } = new();
    public event Action? StateChanged;

    public TrayApp(bool showWindow, string? page = null)
    {
        _baseIcon = Icon.ExtractAssociatedIcon(Paths.CurrentExe) ?? SystemIcons.Application;
        _menu = new ContextMenuStrip { ShowImageMargin = false, Font = Theme.F(9.5f), Renderer = new MenuRenderer() };
        _menu.Items.Add(new ToolStripMenuItem("Abrir NodeGate", null, (_, _) => ShowWindow()) { Font = Theme.F(9.5f, true) });
        _miStatus = new ToolStripMenuItem("…") { Enabled = false };
        _menu.Items.Add(_miStatus);
        _menu.Items.Add(new ToolStripSeparator());
        _miEnd = new ToolStripMenuItem("Encerrar acesso atual", null, async (_, _) => await Do("end_session"));
        _miBlock = new ToolStripMenuItem("Bloquear acessos", null, async (_, _) => await ToggleBlock());
        _miCopy = new ToolStripMenuItem("Copiar senha variável", null, (_, _) => CopyVariable());
        _menu.Items.AddRange([_miEnd, _miBlock, _miCopy, new ToolStripSeparator()]);
        _menu.Items.Add(new ToolStripMenuItem("Desinstalar o NodeGate…", null, (_, _) => Uninstall()));
        _menu.Items.Add(new ToolStripMenuItem("Fechar o ícone", null, (_, _) => ExitTray()));

        _icon = new NotifyIcon { Icon = _baseIcon, Text = "NodeGate", ContextMenuStrip = _menu, Visible = true };
        _icon.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) ShowWindow(); };
        _icon.BalloonTipClicked += (_, _) => ShowWindow();

        _poll.Tick += async (_, _) => await Refresh();
        _poll.Start();
        _ = Refresh();
        if (showWindow) ShowWindow(page);
        else FirstRunHint();
    }

    /// <summary>Na primeira vez, mostra onde o ícone fica (no Windows 11 ele começa escondido na seta ^).</summary>
    private void FirstRunHint()
    {
        try
        {
            var flag = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NodeGate", "tray-hint");
            if (File.Exists(flag)) return;
            Directory.CreateDirectory(Path.GetDirectoryName(flag)!);
            File.WriteAllText(flag, DateTime.Now.ToString("o"));
            Balloon("O NodeGate está ativo", "Ele fica aqui perto do relógio (se não aparecer, clique na seta ^). Clique no ícone para abrir.", ToolTipIcon.Info);
        }
        catch { }
    }

    // ───────────────────────── estado ─────────────────────────

    public async Task Refresh()
    {
        if (_polling) return;
        _polling = true;
        try
        {
            AgentState st;
            try { st = new AgentState { Raw = await Task.Run(() => ControlClient.Call("status")) }; }
            catch (Exception e) { st = new AgentState { ServiceError = e.Message }; }
            var prev = State;
            State = st;
            Notify(prev, st);
            UpdateTray(st);
            StateChanged?.Invoke();
        }
        finally { _polling = false; }
    }

    private void UpdateTray(AgentState s)
    {
        string status = !s.ServiceUp ? "Serviço parado"
            : !s.Paired ? "Não vinculado"
            : s.Blocked ? "Acessos bloqueados"
            : s.InSession ? "Em acesso: " + AgentState.Who(s.Current)
            : s.Connected ? "Conectado · ninguém acessando" : "Sem conexão com o NodeGate";
        _miStatus.Text = status;
        _icon.Text = Trim("NodeGate — " + status, 63);
        _miEnd.Visible = s.InSession || s.Current != null;
        _miBlock.Text = s.Blocked ? "Desbloquear acessos" : "Bloquear acessos";
        _miBlock.Enabled = s.ServiceUp;
        _miCopy.Visible = s.VariableEnabled && s.Variable != null;

        Color? dot = !s.ServiceUp || !s.Paired ? Theme.Fg3 : s.Blocked ? Theme.Err : s.InSession ? Theme.Warn : s.Connected ? null : Theme.Fg3;
        var old = _stateIcon;
        _stateIcon = dot == null ? null : WithDot(_baseIcon, dot.Value);
        _icon.Icon = _stateIcon ?? _baseIcon;
        old?.Dispose();
    }

    /// <summary>Avisa (balão do Windows) quando alguém entra, erra a senha ou o acesso trava.</summary>
    private void Notify(AgentState prev, AgentState s)
    {
        if (!s.ServiceUp) return;
        var cur = s.Current;
        var sid = (string?)cur?["sid"];
        if (s.InSession && sid != null && sid != _notifiedSid)
        {
            _notifiedSid = sid;
            var email = (string?)cur!["email"];
            var mgmt = (string?)cur["kind"] == "gerenciamento";
            Balloon(mgmt ? "Acesso a arquivos/programas" : "Acesso remoto iniciado",
                $"{AgentState.Who(cur)}{(string.IsNullOrEmpty(email) ? "" : $" ({email})")} está {(mgmt ? $"usando {(string?)cur["detail"] ?? "arquivos"} d" : "acessando ")}este computador. Clique para ver ou encerrar.", ToolTipIcon.Warning);
        }
        if (!s.InSession && prev.InSession) _notifiedSid = null;

        var last = s.Last;
        var failures = (int?)last?["failures"] ?? 0;
        var before = (string?)prev.Last?["sid"] == (string?)last?["sid"] ? (int?)prev.Last?["failures"] ?? 0 : 0;
        if (prev.ServiceUp && failures > before)
            Balloon("Senha de acesso incorreta", $"{AgentState.Who(last)} tentou acessar com uma senha errada.", ToolTipIcon.Warning);

        var locked = s.LockedUntil?.ToString("o");
        if (locked != null && locked != _lastLockNotice)
            Balloon("Acesso por senha travado", $"Muitas senhas erradas. Ninguém entra por senha até {s.LockedUntil!.Value.ToLocalTime():HH:mm}. A senha variável foi trocada.", ToolTipIcon.Error);
        _lastLockNotice = locked;
    }

    private void Balloon(string title, string text, ToolTipIcon icon) => _icon.ShowBalloonTip(8000, title, text, icon);

    // ───────────────────────── ações ─────────────────────────

    /// <summary>
    /// Executa uma operação no serviço. Se ela diminuir a proteção, pede a senha fixa atual
    /// ou a confirmação de administrador do Windows (UAC).
    /// </summary>
    public async Task<bool> Do(string op, JsonObject? args = null, IWin32Window? owner = null)
    {
        try
        {
            await Task.Run(() => ControlClient.Call(op, args));
            await Refresh();
            return true;
        }
        catch (ControlClient.DeniedException e) when (e.Code == "admin_required" && !op.StartsWith("fixed_set"))
        {
            var r = AuthorizeDialog.Ask(owner ?? _window, State.HasFixed);
            if (r.Password != null) return await Do(op, With(args, "current", r.Password), owner);
            if (r.Admin) return await RunElevated(op, args);
            return false;
        }
        catch (Exception e)
        {
            MessageBox.Show(owner ?? _window, e.Message, "NodeGate", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            await Refresh();
            return false;
        }
    }

    private static JsonObject With(JsonObject? args, string k, string v)
    {
        var o = args?.DeepClone().AsObject() ?? [];
        o[k] = v;
        return o;
    }

    /// <summary>Repete a operação num processo elevado (UAC). Nunca leva senha na linha de comando.</summary>
    public async Task<bool> RunElevated(string op, JsonObject? args = null)
    {
        // Só dados não secretos vão na linha de comando (pastas, liga/desliga); nunca senhas.
        var safe = args?.DeepClone().AsObject() ?? [];
        safe.Remove("current"); safe.Remove("password");
        var extra = safe.Count > 0 ? " --args " + Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(safe.ToJsonString())) : "";
        try
        {
            var p = Process.Start(new ProcessStartInfo(Paths.CurrentExe, $"--admin-op {op}{extra}") { UseShellExecute = true, Verb = "runas" });
            if (p == null) return false;
            await p.WaitForExitAsync();
            await Refresh();
            return p.ExitCode == 0;
        }
        catch (System.ComponentModel.Win32Exception) { return false; } // UAC recusado
    }

    public async Task ToggleBlock()
    {
        if (State.Blocked) { await Do("unblock"); return; }
        if (State.InSession && MessageBox.Show(_window, "Bloquear agora encerra o acesso em andamento e impede novos acessos, mesmo com senha. Continuar?",
                "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return;
        await Do("block");
    }

    public void CopyVariable()
    {
        var v = State.Variable;
        if (v == null) return;
        try { Clipboard.SetText(v); Balloon("Senha copiada", "A senha variável está na área de transferência.", ToolTipIcon.Info); } catch { }
    }

    public void Uninstall()
    {
        try { Installer.Elevate("--uninstall"); }
        catch (System.ComponentModel.Win32Exception) { }
    }

    public void Pair()
    {
        try { Installer.Elevate("--pair"); }
        catch (System.ComponentModel.Win32Exception) { }
    }

    public void ShowWindow(string? page = null)
    {
        if (_window == null || _window.IsDisposed)
        {
            _window = new AppWindow(this);
            _window.FormClosing += (_, e) =>
            {
                if (e.CloseReason != CloseReason.UserClosing) return;
                e.Cancel = true;
                _window.Hide();
                if (!_hiddenHintShown)
                {
                    _hiddenHintShown = true;
                    Balloon("O NodeGate continua aqui", "A janela foi para a bandeja, perto do relógio. Clique no ícone para abrir de novo.", ToolTipIcon.Info);
                }
            };
        }
        if (page != null) _window.Go(page);
        _window.Show();
        if (_window.WindowState == FormWindowState.Minimized) _window.WindowState = FormWindowState.Normal;
        // Sem isso o Windows deixa a janela atrás das outras quando o pedido vem de outro processo.
        Native.ShowWindow(_window.Handle, 9 /*SW_RESTORE*/);
        _window.TopMost = true;
        _window.Activate();
        Native.SetForegroundWindow(_window.Handle);
        _window.TopMost = false;
        _window.BringToFront();
    }

    private void ExitTray()
    {
        if (MessageBox.Show(_window, "Fechar o ícone do NodeGate?\n\nO serviço continua rodando: o computador segue disponível no painel e protegido pelas suas senhas. O ícone volta no próximo login.",
                "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        _poll.Stop();
        _icon.Visible = false;
        _window?.Dispose();
        ExitThread();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _icon.Dispose(); _poll.Dispose(); _stateIcon?.Dispose(); }
        base.Dispose(disposing);
    }

    // ───────────────────────── util ─────────────────────────

    private static string Trim(string s, int n) => s.Length <= n ? s : s[..(n - 1)] + "…";

    private static Icon WithDot(Icon baseIcon, Color c)
    {
        using var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            Theme.Draw(g);
            using (var ico = new Icon(baseIcon, 32, 32)) g.DrawIcon(ico, new Rectangle(0, 0, 32, 32));
            using var ring = new SolidBrush(Theme.Bg);
            using var fill = new SolidBrush(c);
            g.FillEllipse(ring, 17, 17, 15, 15);
            g.FillEllipse(fill, 19, 19, 11, 11);
        }
        var h = bmp.GetHicon();
        try { return (Icon)Icon.FromHandle(h).Clone(); }
        finally { DestroyIcon(h); }
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool DestroyIcon(IntPtr h);

    private sealed class MenuRenderer() : ToolStripProfessionalRenderer(new MenuColors())
    {
        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
        {
            e.TextColor = e.Item.Enabled ? Theme.Fg : Theme.Fg3;
            base.OnRenderItemText(e);
        }
    }

    private sealed class MenuColors : ProfessionalColorTable
    {
        public override Color ToolStripDropDownBackground => Theme.Surface;
        public override Color MenuBorder => Theme.Line2;
        public override Color MenuItemSelected => Theme.Raised;
        public override Color MenuItemBorder => Theme.Line2;
        public override Color SeparatorDark => Theme.Line;
        public override Color SeparatorLight => Theme.Line;
        public override Color ImageMarginGradientBegin => Theme.Surface;
        public override Color ImageMarginGradientMiddle => Theme.Surface;
        public override Color ImageMarginGradientEnd => Theme.Surface;
    }
}
