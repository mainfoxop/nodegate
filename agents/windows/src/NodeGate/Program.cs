using System.ServiceProcess;
using NodeGate.Agent;
using NodeGate.Common;
using NodeGate.Session;
using NodeGate.Setup;
using NodeGate.UI;

namespace NodeGate;

/// <summary>
/// Um único executável com vários papéis:
///   (sem argumentos)      instalado: abre o app; senão, tela de instalação / atualização
///   --tray [--show]       app da bandeja (usuário logado, início com o Windows)
///   --pair                tela de vinculação (elevada)
///   --admin-op &lt;op&gt;      operação de administrador pedida pelo app (elevada)
///   --service             serviço do Windows (SYSTEM): gateway, comandos, sessões
///   --session &lt;pipe&gt;     ajudante na sessão do usuário: captura, vídeo, entrada
///   --console [--code X]  modo desenvolvimento: agente + sessão no mesmo processo, sem serviço
///   /S [/code=X]          instalação silenciosa · --update · --uninstall
/// </summary>
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var a = new Args(args);
        try
        {
            if (a.Has("--service"))
            {
                Log.Init("service");
                ServiceBase.Run(new AgentWindowsService());
                return 0;
            }
            if (a.Has("--session"))
            {
                Log.Init("session");
                return SessionProcess.Run(a.Value("--session") ?? "");
            }
            if (a.Has("--console"))
            {
                Paths.DevMode = true;
                Log.Init("console", toConsole: true);
                return ConsoleMode.Run(a.Value("--code"), a.Value("--server"));
            }
            if (a.Has("--tray"))
            {
                if (a.Has("--dev")) Paths.DevMode = true;
                return TrayMain(a.Has("--show") || a.Has("--page"), a.Value("--page"));
            }
            if (a.Has("--diag-capture")) { Paths.DevMode = true; Log.Init("diag", toConsole: true); return Diagnostics.Capture(); }
            if (a.Has("--uninstall")) { Log.Init("setup"); return Installer.Uninstall(a.Has("/S") || a.Has("--quiet")); }
            if (a.Has("--update")) { Log.Init("setup"); return Installer.Update(); }
            if (a.Has("/S") || a.Has("--install"))
            {
                Log.Init("setup");
                return Installer.InstallSilent(a.Value("/code") ?? a.Value("--code") ?? Installer.CodeFromFileName());
            }

            // Já instalado e abrindo o próprio app (menu Iniciar) ou um instalador da mesma versão: abre a janela, sem UAC.
            var code = a.Value("--code") ?? Installer.CodeFromFileName();
            if (!a.Has("--pair") && !a.Has("--admin-op") && Installer.IsInstalled && !Installer.IsUpgrade && (Installer.RunningInstalled || code == null))
            {
                if (Installer.RunningInstalled) return TrayMain(show: true);
                Native.AllowSetForegroundWindow(Native.ASFW_ANY);
                try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Paths.InstalledExe, "--tray --show") { UseShellExecute = false }); } catch { }
                return 0;
            }

            // Instalar/vincular mexe no serviço e na pasta protegida: pede elevação (UAC).
            if (!Installer.IsAdmin)
            {
                try { Installer.Elevate(string.Join(' ', args.Select(x => x.Contains(' ') ? $"\"{x}\"" : x))); }
                catch (System.ComponentModel.Win32Exception) { /* usuário recusou o UAC */ }
                return 0;
            }
            if (a.Has("--admin-op")) { Log.Init("setup"); return AdminOp.Run(a.Value("--admin-op") ?? "", a.Value("--args")); }
            Log.Init("ui");
            ApplicationConfiguration.Initialize();
            Application.Run(new MainForm(code));
            return 0;
        }
        catch (Exception e)
        {
            Log.Error("fatal", e);
            return 1;
        }
    }

    /// <summary>App da bandeja: um por sessão do Windows; abrir de novo só mostra a janela.</summary>
    private static int TrayMain(bool show, string? page = null)
    {
        Log.Init("tray");
        Native.ProcessIdToSessionId((uint)Environment.ProcessId, out var sid);
        using var mutex = new Mutex(true, WinSession.TrayMutex(sid), out bool first);
        using var showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\NodeGate.Tray.Show");
        if (!first)
        {
            // Quem foi aberto pelo usuário pode passar o primeiro plano para a instância que já roda.
            if (show) { Native.AllowSetForegroundWindow(Native.ASFW_ANY); showEvent.Set(); }
            return 0;
        }
        ApplicationConfiguration.Initialize();
        using var app = new TrayApp(show, page);
        // Outra instância (menu Iniciar, instalador) pediu para mostrar a janela.
        var sync = new WindowsFormsSynchronizationContext();
        new Thread(() => { while (showEvent.WaitOne()) sync.Post(_ => app.ShowWindow(), null); }) { IsBackground = true, Name = "ng-tray-show" }.Start();
        Application.Run(app);
        GC.KeepAlive(mutex);
        return 0;
    }
}

/// <summary>Operações elevadas pedidas pelo app da bandeja (nunca recebem senha pela linha de comando).</summary>
internal static class AdminOp
{
    private static readonly HashSet<string> PipeOps = ["unblock", "fixed_remove", "variable_off", "consent_off", "unlock", "clear_history", "unpair", "rotate", "perms"];

    public static int Run(string op, string? argsB64)
    {
        try
        {
            if (op == "start_service")
            {
                if (!Installer.IsInstalled) throw new InvalidOperationException("O NodeGate não está instalado.");
                Installer.StartService();
                return 0;
            }
            if (!PipeOps.Contains(op)) throw new ArgumentException("operação desconhecida: " + op);
            var args = argsB64 == null ? new System.Text.Json.Nodes.JsonObject()
                : System.Text.Json.Nodes.JsonNode.Parse(System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(argsB64)))?.AsObject() ?? [];
            ControlClient.Call(op, args);
            Log.Info("operação de administrador: " + op);
            return 0;
        }
        catch (Exception e)
        {
            Log.Warn($"operação {op}: {e.Message}");
            MessageBox.Show(e.Message, "NodeGate", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }
}

/// <summary>Argumentos no estilo "--chave valor", "--chave=valor" ou "/chave=valor".</summary>
internal sealed class Args(string[] args)
{
    public bool Has(string k) => args.Any(x => x.Equals(k, StringComparison.OrdinalIgnoreCase) || x.StartsWith(k + "=", StringComparison.OrdinalIgnoreCase));

    public string? Value(string k)
    {
        for (int i = 0; i < args.Length; i++)
        {
            if (args[i].StartsWith(k + "=", StringComparison.OrdinalIgnoreCase)) return args[i][(k.Length + 1)..];
            if (args[i].Equals(k, StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length && !args[i + 1].StartsWith("-")) return args[i + 1];
        }
        return null;
    }
}
