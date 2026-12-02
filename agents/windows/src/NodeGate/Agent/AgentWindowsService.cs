using System.ServiceProcess;
using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>
/// Serviço "NodeGate" (LocalSystem, início automático). Sobe no boot, antes de qualquer
/// login — por isso o computador aparece online e dá para acessar a tela de login.
/// Sem vínculo, fica esperando a tela de vinculação gravar a configuração.
/// </summary>
internal sealed class AgentWindowsService : ServiceBase
{
    private AgentCore? _core;
    private HelperSessionLink? _session;
    private FileSystemWatcher? _watcher;
    private ControlServer? _control;
    private readonly object _gate = new();

    public AgentWindowsService()
    {
        ServiceName = Paths.ServiceName;
        CanStop = true;
        CanShutdown = true;
    }

    protected override void OnStart(string[] args)
    {
        Paths.EnsureDataDir();
        AccessConfig.Load(); // migra senha/consentimento do config.json antigo antes de qualquer gravação
        AccessHistory.CloseOpen();
        _session = new HelperSessionLink();
        StartCore();
        _control = new ControlServer(() => _core);
        _control.Start();
        // Recém-instalado/atualizado com alguém logado: abre o app da bandeja na sessão dele.
        Task.Delay(3000).ContinueWith(_ => WinSession.EnsureTray());
        // A tela de vinculação grava config.json: recarrega sem reiniciar o serviço.
        _watcher = new FileSystemWatcher(Paths.DataDir, "config.json") { NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.FileName | NotifyFilters.CreationTime };
        _watcher.Changed += (_, _) => Reload();
        _watcher.Created += (_, _) => Reload();
        _watcher.Renamed += (_, _) => Reload();
        _watcher.Deleted += (_, _) => Reload();
        _watcher.EnableRaisingEvents = true;
    }

    private DateTime _lastReload;

    private void Reload()
    {
        lock (_gate)
        {
            if (DateTime.UtcNow - _lastReload < TimeSpan.FromSeconds(1)) return;
            _lastReload = DateTime.UtcNow;
        }
        Task.Delay(500).ContinueWith(_ =>
        {
            lock (_gate)
            {
                Log.Info("configuração mudou — reconectando");
                _core?.Dispose(); _core = null;
                _session?.Stop();
                StartCore();
                WinSession.EnsureTray();
            }
        });
    }

    private void StartCore()
    {
        var cfg = AgentConfig.Load();
        if (!cfg.Paired)
        {
            Log.Info("aguardando vinculação");
            new AgentStatus { Connected = false, Error = "não vinculado" }.Write();
            return;
        }
        _core = new AgentCore(cfg, _session!);
        _core.Start();
    }

    protected override void OnStop()
    {
        Log.Info("serviço parando");
        _watcher?.Dispose();
        _control?.Dispose();
        _core?.Dispose();
        _session?.Dispose();
    }

    protected override void OnShutdown() => OnStop();
}

/// <summary>Modo desenvolvimento: agente e sessão no mesmo processo, sem instalar nada.</summary>
internal static class ConsoleMode
{
    public static int Run(string? code, string? server)
    {
        var cfg = AgentConfig.Load();
        if (code != null)
            cfg = AgentCore.Pair(server ?? cfg.Server, code).GetAwaiter().GetResult();
        if (!cfg.Paired) { Log.Error("não vinculado: use --console --code XXXXXXXX"); return 2; }
        AccessHistory.CloseOpen();
        using var session = new InProcSessionLink();
        using var core = new AgentCore(cfg, session);
        using var control = new ControlServer(() => core);
        control.Start();
        var done = new ManualResetEventSlim();
        core.Unpaired += done.Set;
        Console.CancelKeyPress += (_, e) => { e.Cancel = true; done.Set(); };
        core.Start();
        Log.Info($"agente rodando como {Environment.UserName} — Ctrl+C para sair");
        done.Wait();
        return 0;
    }
}
