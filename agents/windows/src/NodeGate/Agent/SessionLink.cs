using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.Json.Nodes;
using NodeGate.Common;
using NodeGate.Session;

namespace NodeGate.Agent;

/// <summary>O que o agente pede à sessão do usuário (tela, entrada, ações).</summary>
internal interface ISessionLink : IDisposable
{
    bool Active { get; }
    void Start(StartOptions options);
    void Stop();
    /// <summary>Desfecho da confirmação na tela (sid, status ok/prompt/denied, método: confirmação/código).</summary>
    Action<string, string, string?>? OnAuth { get; set; }
    /// <summary>Sessão encerrada; reason "device" = encerrada na tela do aparelho.</summary>
    Action<string, string>? OnEnded { get; set; }
    Task<byte[]?> Snapshot(int maxSide);
    Task Action(string name, JsonObject? p);
    /// <summary>Lança um programa como o usuário logado.</summary>
    void RunAsUser(string exe, string args);
    void Message(string title, string text, int seconds);
}

/// <summary>Modo console (desenvolvimento): tudo no mesmo processo, como o usuário atual.</summary>
internal sealed class InProcSessionLink : ISessionLink
{
    private readonly SessionRunner _runner = new(() => Log.Warn("Ctrl+Alt+Del só funciona com o serviço instalado"), r => { });
    private SessionBanner? _banner;
    public Action<string, string, string?>? OnAuth { get; set; }
    public Action<string, string>? OnEnded { get; set; }

    public bool Active => _runner.Active;

    public void Start(StartOptions o)
    {
        AccessGate.Handle(o,
            (status, method) => OnAuth?.Invoke(o.Sid, status, method),
            () =>
            {
                _runner.Start(o.Url);
                _banner?.Hide();
                _banner = new SessionBanner(o.ViewerName, o.ViewerEmail, () => { Stop(); OnEnded?.Invoke(o.Sid, "device"); });
                _banner.Show();
            });
    }

    public void Stop() { AccessGate.Cancel(); _banner?.Hide(); _banner = null; Task.Run(() => _runner.Stop("painel encerrou")); }
    public Task<byte[]?> Snapshot(int maxSide) => Task.Run(() => SessionRunner.Snapshot(maxSide));
    public Task Action(string name, JsonObject? p) => Task.Run(() => SessionProcess.DoAction(name, p));
    public void RunAsUser(string exe, string args) => Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = true });
    public void Message(string title, string text, int seconds) =>
        new Thread(() => MessageBox.Show(text, title, MessageBoxButtons.OK, MessageBoxIcon.Information)) { IsBackground = true }.Start();
    public void Dispose() => _runner.Dispose();
}

/// <summary>
/// Serviço: mantém o processo ajudante (--session) vivo na sessão certa enquanto há
/// sessão remota (ou um pedido de miniatura). Se o usuário troca/sai, relança na sessão nova.
/// </summary>
internal sealed class HelperSessionLink : ISessionLink
{
    private readonly object _gate = new();
    private readonly ConcurrentDictionary<string, TaskCompletionSource<JsonObject>> _pending = new();
    private NamedPipeServerStream? _pipe;
    private StreamWriter? _writer;
    private int _pid;
    private uint _session = Native.INVALID_SESSION;
    private string? _relayUrl;
    private DateTime _lastUse = DateTime.UtcNow;
    private readonly Timer _watch;
    private volatile bool _disposed;
    private JsonObject? _startMsg;
    private string _sid = "";
    public Action<string, string, string?>? OnAuth { get; set; }
    public Action<string, string>? OnEnded { get; set; }

    public HelperSessionLink() => _watch = new Timer(_ => Watch(), null, 2000, 2000);

    public bool Active => _relayUrl != null;

    public void Start(StartOptions o)
    {
        lock (_gate)
        {
            _relayUrl = o.Url;
            _sid = o.Sid;
            _startMsg = o.ToPipe();
            _lastUse = DateTime.UtcNow;
            if (EnsureHelper()) Send(_startMsg);
        }
    }

    public void Stop()
    {
        lock (_gate)
        {
            _relayUrl = null;
            _startMsg = null;
            Send(new JsonObject { ["t"] = "stop", ["reason"] = "painel encerrou" });
        }
    }

    public async Task<byte[]?> Snapshot(int maxSide)
    {
        var r = await Request(new JsonObject { ["t"] = "snap", ["maxSide"] = maxSide }, 12_000);
        var b64 = (string?)r["jpeg"];
        return b64 == null ? null : Convert.FromBase64String(b64);
    }

    public async Task Action(string name, JsonObject? p)
    {
        var r = await Request(new JsonObject { ["t"] = "action", ["name"] = name, ["params"] = p?.DeepClone() }, 10_000);
        if ((bool?)r["ok"] != true) throw new InvalidOperationException((string?)r["error"] ?? "falhou");
    }

    public void RunAsUser(string exe, string args) => WinSession.StartAsUser(WinSession.Target(), exe, args);

    public void Message(string title, string text, int seconds) => WinSession.Message(WinSession.Target(), title, text, seconds);

    private async Task<JsonObject> Request(JsonObject msg, int timeoutMs)
    {
        var id = Guid.NewGuid().ToString("N");
        var tcs = new TaskCompletionSource<JsonObject>(TaskCreationOptions.RunContinuationsAsynchronously);
        _pending[id] = tcs;
        msg["id"] = id;
        lock (_gate)
        {
            _lastUse = DateTime.UtcNow;
            if (!EnsureHelper()) { _pending.TryRemove(id, out _); throw new InvalidOperationException("sem sessão de usuário disponível"); }
            Send(msg);
        }
        var done = await Task.WhenAny(tcs.Task, Task.Delay(timeoutMs));
        _pending.TryRemove(id, out _);
        if (done != tcs.Task) throw new TimeoutException("a sessão do usuário não respondeu");
        return tcs.Task.Result;
    }

    private void Send(JsonObject o)
    {
        try { _writer?.WriteLine(o.ToJsonString()); }
        catch (Exception e) { Log.Warn("pipe: " + e.Message); KillHelper(); }
    }

    /// <summary>Garante o ajudante conectado na sessão alvo. Chamar com _gate travado.</summary>
    private bool EnsureHelper()
    {
        uint target = WinSession.Target();
        if (target == Native.INVALID_SESSION) return false;
        if (_writer != null && _session == target && HelperAlive()) return true;
        KillHelper();

        var name = "NodeGate.session." + Guid.NewGuid().ToString("N");
        var sec = new PipeSecurity();
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), PipeAccessRights.FullControl, AccessControlType.Allow));
        var pipe = NamedPipeServerStreamAcl.Create(name, PipeDirection.InOut, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 0, sec);
        try
        {
            _pid = WinSession.StartSystemInSession(target, Paths.CurrentExe, $"--session {name}");
            var wait = pipe.WaitForConnectionAsync();
            if (!wait.Wait(15_000)) throw new TimeoutException("ajudante não conectou");
        }
        catch (Exception e)
        {
            Log.Error($"ajudante na sessão {target}", e);
            pipe.Dispose();
            return false;
        }
        _pipe = pipe;
        _session = target;
        _writer = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true };
        var reader = new StreamReader(pipe, new UTF8Encoding(false));
        Log.Info($"ajudante pid={_pid} na sessão {target}");
        _ = Task.Run(() => ReadLoop(pipe, reader));
        return true;
    }

    private void ReadLoop(NamedPipeServerStream pipe, StreamReader reader)
    {
        try
        {
            string? line;
            while ((line = reader.ReadLine()) != null)
            {
                JsonObject? m;
                try { m = JsonNode.Parse(line)?.AsObject(); } catch { continue; }
                if (m == null) continue;
                switch ((string?)m["t"])
                {
                    case "sas":
                        Log.Info("Ctrl+Alt+Del pedido pelo técnico");
                        try { Native.SendSAS(false); } catch (Exception e) { Log.Warn("SendSAS: " + e.Message); }
                        break;
                    case "ended":
                    {
                        var reason = (string?)m["reason"] ?? "";
                        lock (_gate) if (_pipe == pipe) { _relayUrl = null; _startMsg = null; }
                        Log.Info("sessão terminou no ajudante: " + reason);
                        if (_sid != "") OnEnded?.Invoke(_sid, reason);
                        break;
                    }
                    case "auth":
                        OnAuth?.Invoke((string?)m["sid"] ?? _sid, (string?)m["status"] ?? "", (string?)m["method"]);
                        break;
                    case "snap":
                    case "result":
                        if ((string?)m["id"] is { } id && _pending.TryRemove(id, out var tcs)) tcs.TrySetResult(m);
                        break;
                }
            }
        }
        catch (Exception e) { Log.Warn("leitura do ajudante: " + e.Message); }
        lock (_gate) if (_pipe == pipe) { _writer = null; _pipe = null; }
        try { pipe.Dispose(); } catch { }
    }

    private bool HelperAlive()
    {
        try { return _pid != 0 && !Process.GetProcessById(_pid).HasExited; } catch { return false; }
    }

    private void KillHelper()
    {
        try { _pipe?.Dispose(); } catch { }
        _pipe = null; _writer = null;
        if (_pid != 0) { try { Process.GetProcessById(_pid).Kill(); } catch { } _pid = 0; }
        _session = Native.INVALID_SESSION;
    }

    /// <summary>A cada 2 s: segue a troca de sessão (login/logoff/RDP) e encerra o ajudante ocioso.</summary>
    private void Watch()
    {
        if (_disposed) return;
        lock (_gate)
        {
            try
            {
                if (_relayUrl != null)
                {
                    uint target = WinSession.Target();
                    if (_session != target || _writer == null || !HelperAlive())
                    {
                        Log.Info($"sessão alvo mudou ({_session} → {target}) ou ajudante caiu — relançando");
                        if (EnsureHelper() && _startMsg != null) Send(_startMsg);
                    }
                }
                else if (_writer != null && DateTime.UtcNow - _lastUse > TimeSpan.FromMinutes(2))
                {
                    Send(new JsonObject { ["t"] = "exit" });
                    KillHelper();
                }
            }
            catch (Exception e) { Log.Warn("watch: " + e.Message); }
        }
    }

    public void Dispose()
    {
        _disposed = true;
        _watch.Dispose();
        lock (_gate) { Send(new JsonObject { ["t"] = "exit" }); KillHelper(); }
    }
}
