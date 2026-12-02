using System.Diagnostics;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>
/// Conexão permanente com o NodeGate (gateway WebSocket): presença, telemetria e comandos.
/// Reconecta sozinho com espera crescente. Usado pelo serviço e pelo modo console.
/// </summary>
internal sealed class AgentCore : IDisposable
{
    private readonly AgentConfig _cfg;
    private readonly ISessionLink _session;
    private readonly Commands _commands;
    private readonly CancellationTokenSource _cts = new();
    private readonly AgentStatus _status = new();
    private ClientWebSocket? _ws;
    private readonly SemaphoreSlim _sendLock = new(1, 1);
    private int _telemetrySec = 30;

    public HashSet<string> AllowedRelayHosts { get; private set; } = ["relay.nodegate.com.br"];
    public event Action? Unpaired;

    public AgentCore(AgentConfig cfg, ISessionLink session)
    {
        _cfg = cfg;
        _session = session;
        _commands = new Commands(this, session);
        // O aparelho decide a autorização (senha/consentimento) e o fim na tela: avisa o servidor.
        session.OnAuth = (sid, status, method) =>
        {
            AccessPolicy.OnScreenAuth(sid, status, method);
            _ = ReportAuth(sid, status);
        };
        session.OnEnded = (sid, reason) =>
        {
            AccessPolicy.Ended(sid, reason == "device" ? "encerrada na tela" : reason);
            if (reason == "device") _ = SendEvent("remote_end", new JsonObject { ["sid"] = sid });
        };
    }

    public Task ReportAuth(string sid, string status) => SendEvent("remote_auth", new JsonObject { ["sid"] = sid, ["status"] = status });

    public bool Connected => _ws?.State == WebSocketState.Open;
    public string? LastError => _status.Error;

    /// <summary>Encerra o acesso em andamento a pedido de quem está no computador (app da bandeja).</summary>
    public void EndCurrent(string reason)
    {
        var sid = AccessPolicy.CurrentSid;
        AccessPolicy.Revoke();
        AccessPolicy.EndGrants(reason);
        _session.Stop();
        AccessPolicy.Ended(sid, reason);
        if (sid != null) _ = SendEvent("remote_end", new JsonObject { ["sid"] = sid });
    }

    /// <summary>Controle de acesso mudou no app: avisa o painel já (sem esperar a telemetria).</summary>
    public void AccessChanged() => _ = Task.Run(async () => { try { await CheckAccessChange(); } catch { } });

    private async Task SendEvent(string ev, JsonObject data)
    {
        try { await SendAsync(new JsonObject { ["t"] = "event", ["ev"] = ev, ["data"] = data }); }
        catch (Exception e) { Log.Warn($"evento {ev}: {e.Message}"); }
    }

    /// <summary>Reenvia o hello quando o controle de acesso muda (senha definida/removida no app).</summary>
    private string _lastAccess = "";
    private async Task CheckAccessChange()
    {
        var a = SystemInfo.AccessInfo().ToJsonString();
        if (a == _lastAccess) return;
        _lastAccess = a;
        await SendAsync(new JsonObject { ["t"] = "hello", ["protocol"] = 1, ["info"] = SystemInfo.Info() });
    }

    public void Start() => _ = Task.Run(() => Loop(_cts.Token));

    public void Dispose()
    {
        _cts.Cancel();
        try { _ws?.Abort(); } catch { }
        _status.Connected = false; _status.Write();
    }

    // ───────────────────────── vinculação ─────────────────────────

    /// <summary>Troca o código do painel por um token do aparelho e salva a configuração.</summary>
    public static async Task<AgentConfig> Pair(string server, string rawCode)
    {
        var code = new string(rawCode.ToUpperInvariant().Where(char.IsLetterOrDigit).ToArray());
        if (code.Length < 6) throw new ArgumentException("Digite o código mostrado no painel NodeGate.");
        server = server.TrimEnd('/');
        var body = new JsonObject { ["code"] = code, ["info"] = SystemInfo.Info() };
        using var r = await Http.Client.PostAsync($"{server}/agent/v1/pair",
            new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json"));
        var json = JsonNode.Parse(await r.Content.ReadAsStringAsync())?.AsObject() ?? [];
        if (!r.IsSuccessStatusCode) throw new InvalidOperationException((string?)json["error"] ?? $"Erro {(int)r.StatusCode}");
        var cfg = new AgentConfig
        {
            Server = server,
            DeviceId = (string?)json["deviceId"],
            Token = (string?)json["token"],
            Name = (string?)json["name"],
            Org = (string?)json["orgName"],
            WsUrl = (string?)json["wsUrl"],
        };
        cfg.Save();
        Log.Info($"vinculado: {cfg.Name} ({cfg.DeviceId}) em {cfg.Org}");
        return cfg;
    }

    // ───────────────────────── gateway ─────────────────────────

    private string WsUrl => _cfg.WsUrl ?? System.Text.RegularExpressions.Regex.Replace(_cfg.Server, "^http", "ws") + "/agent/v1/ws";

    private async Task Loop(CancellationToken ct)
    {
        int backoff = 2000;
        while (!ct.IsCancellationRequested)
        {
            var token = _cfg.Token;
            if (token == null) { Log.Warn("sem token — aguardando vinculação"); await Task.Delay(10_000, ct).ContinueWith(_ => { }); continue; }
            var ws = new ClientWebSocket();
            ws.Options.SetRequestHeader("Authorization", "Bearer " + token);
            ws.Options.SetRequestHeader("User-Agent", $"NodeGateAgent/{Paths.Version} (Windows)");
            ws.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);
            _ws = ws;
            try
            {
                await ws.ConnectAsync(new Uri(WsUrl), ct);
                Log.Info("gateway conectado");
                backoff = 2000;
                _status.Connected = true; _status.Error = null; _status.Write();
                _lastAccess = SystemInfo.AccessInfo().ToJsonString();
                await SendAsync(new JsonObject { ["t"] = "hello", ["protocol"] = 1, ["info"] = SystemInfo.Info() });
                await SendAsync(new JsonObject { ["t"] = "telemetry", ["data"] = SystemInfo.Telemetry() });
                using var telemetry = new Timer(_ => _ = SafeTelemetry(), null, _telemetrySec * 1000, _telemetrySec * 1000);
                var closed = await ReceiveLoop(ws, ct);
                if (closed is WebSocketCloseStatus s && ((int)s == 4001 || (int)s == 4003)) { OnUnpaired(); return; }
            }
            catch (Exception e) when (!ct.IsCancellationRequested)
            {
                Log.Warn("gateway: " + e.Message);
                _status.Error = e.Message;
            }
            finally
            {
                _status.Connected = false; _status.SessionActive = _session.Active; _status.Write();
                try { ws.Dispose(); } catch { }
            }
            if (ct.IsCancellationRequested) break;
            await Task.Delay(backoff, ct).ContinueWith(_ => { });
            backoff = Math.Min(backoff * 2, 60_000);
        }
    }

    private async Task SafeTelemetry()
    {
        try
        {
            await SendAsync(new JsonObject { ["t"] = "telemetry", ["data"] = SystemInfo.Telemetry() });
            await CheckAccessChange();
            _status.SessionActive = _session.Active; _status.Write();
        }
        catch { }
    }

    private async Task<WebSocketCloseStatus?> ReceiveLoop(ClientWebSocket ws, CancellationToken ct)
    {
        var buf = new byte[64 * 1024];
        var ms = new MemoryStream();
        while (ws.State == WebSocketState.Open)
        {
            var r = await ws.ReceiveAsync(buf, ct);
            if (r.MessageType == WebSocketMessageType.Close)
            {
                Log.Info($"gateway fechou: {(int?)r.CloseStatus} {r.CloseStatusDescription}");
                return r.CloseStatus;
            }
            ms.Write(buf, 0, r.Count);
            if (!r.EndOfMessage) continue;
            var text = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
            ms.SetLength(0);
            JsonObject? m;
            try { m = JsonNode.Parse(text)?.AsObject(); } catch { continue; }
            if (m != null) Handle(m);
        }
        return null;
    }

    private void Handle(JsonObject m)
    {
        switch ((string?)m["t"])
        {
            case "welcome":
                _telemetrySec = Math.Clamp((int?)m["telemetryIntervalSec"] ?? 30, 10, 300);
                ApplySettings(m["settings"]?.AsObject());
                if ((string?)m["name"] is { } name && name != _cfg.Name) { _cfg.Name = name; try { _cfg.Save(); } catch { } }
                break;
            case "settings": ApplySettings(m["settings"]?.AsObject()); break;
            case "unpaired": OnUnpaired(); break;
            case "cmd":
                var id = (string?)m["id"] ?? "";
                var name2 = (string?)m["name"] ?? "";
                var p = m["params"]?.AsObject() ?? [];
                _ = Task.Run(async () =>
                {
                    var resp = new JsonObject { ["t"] = "resp", ["id"] = id };
                    try
                    {
                        resp["data"] = await _commands.Run(name2, p);
                        resp["ok"] = true;
                    }
                    catch (Exception e)
                    {
                        Log.Warn($"{name2}: {e.Message}");
                        resp["ok"] = false; resp["error"] = e.Message;
                        if (e is CommandDeniedException d) resp["code"] = d.Code;
                    }
                    if (id != "") await SendAsync(resp);
                });
                break;
        }
    }

    private void ApplySettings(JsonObject? s)
    {
        if (s?["allowedRelayHosts"] is JsonArray hosts)
            AllowedRelayHosts = hosts.Select(h => (string?)h ?? "").Where(h => h != "").ToHashSet();
    }

    private void OnUnpaired()
    {
        Log.Warn("aparelho desvinculado pelo servidor");
        _session.Stop();
        AgentConfig.Delete();
        _cts.Cancel();
        Unpaired?.Invoke();
    }

    public async Task SendAsync(JsonObject o)
    {
        var ws = _ws;
        if (ws?.State != WebSocketState.Open) return;
        var bytes = Encoding.UTF8.GetBytes(o.ToJsonString());
        await _sendLock.WaitAsync();
        try { await ws.SendAsync(bytes, WebSocketMessageType.Text, true, CancellationToken.None); }
        catch (Exception e) { Log.Warn("envio ao gateway: " + e.Message); }
        finally { _sendLock.Release(); }
    }

    // ───────────────────────── HTTP ─────────────────────────

    public async Task UploadThumbnail(byte[] jpeg)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, $"{_cfg.Server}/agent/v1/thumbnail") { Content = new ByteArrayContent(jpeg) };
        req.Content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _cfg.Token);
        using var r = await Http.Client.SendAsync(req);
        if (!r.IsSuccessStatusCode) throw new InvalidOperationException($"upload da miniatura: {(int)r.StatusCode}");
    }

    /// <summary>Baixa o instalador novo (só do próprio servidor) e o executa com --update.</summary>
    public Task SelfUpdate(string url)
    {
        if (Paths.DevMode) throw new NotSupportedException("atualização só com o serviço instalado");
        var server = new Uri(_cfg.Server);
        if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme != "https" || u.Host != server.Host)
            throw new UnauthorizedAccessException("atualização só pelo servidor NodeGate");
        // Responde ao painel na hora; o download (lento em alguns links) segue em segundo plano.
        _ = Task.Run(async () =>
        {
            try { await DownloadAndUpdate(u); }
            catch (Exception e) { Log.Warn("atualização: " + e.Message); }
        });
        return Task.CompletedTask;
    }

    private static async Task DownloadAndUpdate(Uri u)
    {
        var file = Path.Combine(Path.GetTempPath(), $"NodeGate-Setup-{Guid.NewGuid():N}.exe");
        // O instalador tem ~80 MB: o cliente HTTP comum (timeout de 60 s) corta o download em links lentos.
        using var cts = new CancellationTokenSource(TimeSpan.FromMinutes(15));
        using (var resp = await Http.Client.GetAsync(u, HttpCompletionOption.ResponseHeadersRead, cts.Token))
        {
            resp.EnsureSuccessStatusCode();
            await using var src = await resp.Content.ReadAsStreamAsync(cts.Token);
            await using var dst = File.Create(file);
            await src.CopyToAsync(dst, cts.Token);
        }
        var head = new byte[2];
        long size;
        await using (var f = File.OpenRead(file)) { size = f.Length; _ = await f.ReadAsync(head); }
        if (size < 1_000_000 || head[0] != 'M' || head[1] != 'Z') { File.Delete(file); throw new InvalidDataException("instalador inválido"); }
        Log.Info($"atualizando com {file} ({size / 1024} KB)");
        Process.Start(new ProcessStartInfo(file, "--update") { UseShellExecute = false, CreateNoWindow = true });
    }
}
