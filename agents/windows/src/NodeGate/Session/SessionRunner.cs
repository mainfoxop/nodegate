using System.Diagnostics;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Sessão de acesso remoto no Windows (mesmo protocolo do agente Android):
///   relay (role=device) ← vídeo H.264/JPEG + estado; → comandos de mouse/teclado/qualidade.
/// Uma sessão por vez. Precisa rodar na sessão do usuário (ajudante --session ou modo console).
/// </summary>
internal sealed class SessionRunner : IDisposable
{
    private const byte T_KEY = 0x02, T_DELTA = 0x03;
    private const long QueueLow = 16 * 1024;
    private static readonly TimeSpan IdleLimit = TimeSpan.FromMinutes(3);
    /// <summary>O técnico estava vendo e saiu (fechou o painel): encerra logo, só com folga para reconexão.</summary>
    private static readonly TimeSpan LeftLimit = TimeSpan.FromSeconds(45);

    private readonly Action _requestSas;
    private readonly Action<string> _onEnded;
    private readonly object _gate = new();

    private string? _relayUrl;
    private volatile bool _active;
    private ClientWebSocket? _ws;
    private CancellationTokenSource? _wsCts;
    private Channel<(byte[] data, bool text)>? _out;
    private long _pending;

    private Thread? _captureThread, _cursorThread;
    private InputInjector? _input;
    private ClipboardSync? _clipboard;
    private FileReceiver? _files;
    private List<MonitorInfo> _monitors = [];
    private volatile int _monitorIndex;

    private volatile int _viewers;
    private volatile bool _hadViewers;
    private DateTime _noViewersSince = DateTime.UtcNow;

    // Qualidade (pedida pelo painel)
    private volatile string _codec = "h264";
    private volatile bool _auto = true;
    private volatile int _kbpsCap = 2500, _side = 1600, _fps = 30, _jpegQ = 60;
    private volatile int _bitrate = 1_500_000;
    private volatile bool _reconfigure, _wantKey = true, _waitKey = true;
    private int _stable;
    // Cursor desenhado pelo painel (forma + posição em JSON) em vez de dentro do vídeo
    private volatile bool _clientCursor, _resendCursor;

    // Estatística da janela de 1 s
    private long _winBytes; private int _winFrames, _winDropped;
    private Timer? _meter;
    private string _lastState = "starting";
    private string _encoderName = "-";

    public SessionRunner(Action requestSas, Action<string> onEnded)
    {
        _requestSas = requestSas;
        _onEnded = onEnded;
    }

    public bool Active => _active;

    // ───────────────────────── ciclo de vida ─────────────────────────

    public void Start(string relayUrl)
    {
        lock (_gate)
        {
            if (_active && relayUrl == _relayUrl && _ws?.State == WebSocketState.Open) return;
            _relayUrl = relayUrl;
            if (_active)
            {
                // Ticket novo (reconexão do painel / sessão nova): só troca o relay.
                Log.Info("relay mudou — reconectando sem reiniciar a captura");
                ConnectRelay();
                return;
            }
            _active = true;
            _viewers = 0;
            _hadViewers = false;
            _noViewersSince = DateTime.UtcNow;
            H264Encoder.Warmup();
            _monitors = ScreenCapturer.Enumerate();
            _monitorIndex = 0;
            _input = new InputInjector(() => CurrentMonitor, _requestSas);
            _clipboard = new ClipboardSync(text => SendJson(new JsonObject { ["t"] = "clipboard", ["v"] = text }));
            _files = new FileReceiver(SendJson);
            _captureThread = new Thread(CaptureLoop) { IsBackground = true, Name = "ng-capture", Priority = ThreadPriority.AboveNormal };
            _captureThread.Start();
            _cursorThread = new Thread(CursorLoop) { IsBackground = true, Name = "ng-cursor" };
            _cursorThread.Start();
            _meter = new Timer(_ => Meter(), null, 1000, 1000);
            Log.Info($"sessão iniciada · {_monitors.Count} monitor(es)");
            ConnectRelay();
        }
    }

    public void Stop(string reason)
    {
        lock (_gate)
        {
            if (!_active) return;
            Log.Info("sessão encerrada: " + reason);
            _active = false;
            _meter?.Dispose(); _meter = null;
            _input?.Dispose(); _input = null;
            _clipboard?.Dispose(); _clipboard = null;
            _files?.Dispose(); _files = null;
            CloseRelay(reason);
            _relayUrl = null;
        }
        _captureThread?.Join(3000);
        _captureThread = null;
        _cursorThread?.Join(1000);
        _cursorThread = null;
        _onEnded(reason);
    }

    public void Dispose() => Stop("encerrando");

    private MonitorInfo CurrentMonitor
    {
        get
        {
            var list = _monitors;
            return list.Count == 0 ? new MonitorInfo(0, "", 0, 0, 1920, 1080, true, -1, -1) : list[Math.Clamp(_monitorIndex, 0, list.Count - 1)];
        }
    }

    // ───────────────────────── relay ─────────────────────────

    private void ConnectRelay()
    {
        CloseRelay("troca");
        _files?.AbortAll();
        var url = _relayUrl;
        if (url == null) return;
        var ws = new ClientWebSocket();
        var invoker = new HttpMessageInvoker(new SocketsHttpHandler { ConnectCallback = ConnectSocket });
        ws.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);
        ws.Options.SetRequestHeader("User-Agent", $"NodeGateAgent/{Paths.Version} (Windows)");
        var cts = new CancellationTokenSource();
        var ch = Channel.CreateUnbounded<(byte[], bool)>(new UnboundedChannelOptions { SingleReader = true });
        _ws = ws; _wsCts = cts; _out = ch; Interlocked.Exchange(ref _pending, 0);
        _ = Task.Run(async () =>
        {
            try
            {
                await ws.ConnectAsync(new Uri(url), invoker, cts.Token);
                Log.Info("relay conectado");
                _waitKey = true; _wantKey = true;
                SendState("device_ready");
                _ = Task.Run(() => SendLoop(ws, ch, cts.Token));
                await ReceiveLoop(ws, cts.Token);
            }
            catch (Exception e) when (!cts.IsCancellationRequested)
            {
                bool unauthorized = e.Message.Contains("401");
                Log.Warn($"relay: {e.Message}");
                // 401 = ticket vencido: o painel reenvia remote_start com ticket novo.
                if (_active && !unauthorized && ReferenceEquals(_ws, ws))
                {
                    await Task.Delay(3000);
                    if (_active && ReferenceEquals(_ws, ws)) lock (_gate) ConnectRelay();
                }
            }
            finally { invoker.Dispose(); }
        });
    }

    /// <summary>
    /// TCP sem Nagle e com buffer de envio pequeno: sem isso o Windows aceita megabytes de vídeo
    /// no buffer do socket, a fila "pending" parece vazia e o atraso cresce sem a qualidade baixar.
    /// </summary>
    private static async ValueTask<Stream> ConnectSocket(SocketsHttpConnectionContext ctx, CancellationToken ct)
    {
        var s = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true, SendBufferSize = 128 * 1024 };
        try { await s.ConnectAsync(ctx.DnsEndPoint, ct); return new NetworkStream(s, true); }
        catch { s.Dispose(); throw; }
    }

    /// <summary>Bytes na fila de envio que equivalem a <paramref name="ms"/> de vídeo na taxa atual.</summary>
    private long QueueFor(int ms, long min) => Math.Max(min, (long)_bitrate / 8 * ms / 1000);
    private long QueueFull => QueueFor(_codec == "jpeg" ? 600 : 400, 160 * 1024);
    private long QueueHigh => QueueFor(150, 48 * 1024);

    private void CloseRelay(string reason)
    {
        var ws = _ws; var cts = _wsCts;
        _ws = null; _wsCts = null; _out?.Writer.TryComplete(); _out = null;
        if (ws == null) return;
        try { cts?.CancelAfter(1500); } catch { }
        _ = Task.Run(async () =>
        {
            try { if (ws.State == WebSocketState.Open) await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, reason, CancellationToken.None); } catch { }
            try { cts?.Cancel(); } catch { }
            ws.Dispose();
        });
    }

    private async Task SendLoop(ClientWebSocket ws, Channel<(byte[] data, bool text)> ch, CancellationToken ct)
    {
        try
        {
            await foreach (var (data, text) in ch.Reader.ReadAllAsync(ct))
            {
                await ws.SendAsync(data, text ? WebSocketMessageType.Text : WebSocketMessageType.Binary, true, ct);
                Interlocked.Add(ref _pending, -data.Length);
            }
        }
        catch (Exception e) when (!ct.IsCancellationRequested) { Log.Warn("envio: " + e.Message); try { ws.Abort(); } catch { } }
        catch { }
    }

    private async Task ReceiveLoop(ClientWebSocket ws, CancellationToken ct)
    {
        var buf = new byte[64 * 1024];
        var ms = new MemoryStream();
        while (ws.State == WebSocketState.Open && !ct.IsCancellationRequested)
        {
            var r = await ws.ReceiveAsync(buf, ct);
            if (r.MessageType == WebSocketMessageType.Close)
            {
                Log.Info($"relay fechou ({r.CloseStatus} {r.CloseStatusDescription})");
                if (_active && ReferenceEquals(_ws, ws) && r.CloseStatus != WebSocketCloseStatus.NormalClosure) throw new WebSocketException("fechado pelo relay");
                return;
            }
            ms.Write(buf, 0, r.Count);
            if (!r.EndOfMessage) continue;
            if (r.MessageType == WebSocketMessageType.Text)
            {
                try { OnControl(JsonNode.Parse(Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length))?.AsObject()); }
                catch (Exception e) { Log.Warn("controle: " + e.Message); }
            }
            else if (ms.Length > 0 && ms.GetBuffer()[0] == FileReceiver.T_FILE)
            {
                _files?.OnChunk(ms.GetBuffer().AsSpan(0, (int)ms.Length));
            }
            ms.SetLength(0);
        }
    }

    private void Enqueue(byte[] data, bool text)
    {
        var ch = _out;
        if (ch == null || _ws?.State != WebSocketState.Open) return;
        Interlocked.Add(ref _pending, data.Length);
        if (!ch.Writer.TryWrite((data, text))) Interlocked.Add(ref _pending, -data.Length);
    }

    private void SendJson(JsonObject o) => Enqueue(Encoding.UTF8.GetBytes(o.ToJsonString()), true);

    private void SendState(string state)
    {
        _lastState = state;
        var m = CurrentMonitor;
        var (w, h) = Scaler.Target(m.Width, m.Height, _side);
        var mons = new JsonArray();
        foreach (var x in _monitors) mons.Add(new JsonObject { ["i"] = x.Index, ["w"] = x.Width, ["h"] = x.Height, ["primary"] = x.Primary });
        SendJson(new JsonObject
        {
            ["t"] = "state", ["state"] = state, ["w"] = w, ["h"] = h, ["rw"] = m.Width, ["rh"] = m.Height,
            ["a11y"] = true, ["root"] = true, ["codec"] = _codec, ["monitors"] = mons, ["monitor"] = m.Index,
            ["encoder"] = _encoderName,
        });
    }

    // ───────────────────────── comandos do painel ─────────────────────────

    private void OnControl(JsonObject? o)
    {
        if (o == null) return;
        switch ((string?)o["t"])
        {
            case "viewers":
                _viewers = (int?)o["n"] ?? 0;
                if (_viewers == 0) _noViewersSince = DateTime.UtcNow;
                if (_viewers > 0) { _hadViewers = true; _wantKey = true; _waitKey = true; _resendCursor = true; }
                break;
            case "quality": ApplyQuality(o); break;
            case "keyframe": _wantKey = true; _waitKey = true; break;
            case "clipboard": _clipboard?.Set((string?)o["v"] ?? ""); break;
            case "stop": _ = Task.Run(() => Stop("painel encerrou")); break;
            case "file_begin": case "file_end": case "file_cancel": case "file_reveal": _files?.OnControl(o); break;
            case "cmd":
                if ((string?)o["a"] == "monitor")
                {
                    int i = (int?)o["i"] ?? 0;
                    if (i >= 0 && i < _monitors.Count && i != _monitorIndex) { _monitorIndex = i; _reconfigure = true; Log.Info($"monitor → {i}"); }
                    break;
                }
                _input?.Post(o);
                break;
        }
    }

    private void ApplyQuality(JsonObject o)
    {
        var codec = (string?)o["codec"] == "jpeg" ? "jpeg" : "h264";
        bool auto = (bool?)o["auto"] ?? _auto;
        int kbps = Math.Clamp((int?)o["kbps"] ?? _kbpsCap, 200, 20000);
        int side = Math.Clamp((int?)o["lado"] ?? _side, 480, 3840);
        int fps = Math.Clamp((int?)o["fps"] ?? _fps, 1, 60);
        int q = Math.Clamp((int?)o["q"] ?? _jpegQ, 20, 90);
        bool clientCursor = (bool?)o["cursor"] ?? false;
        if (clientCursor != _clientCursor) { _clientCursor = clientCursor; _resendCursor = true; _wantKey = true; }
        bool rebuild = codec != _codec || side != _side || fps != _fps;
        _codec = codec; _auto = auto; _kbpsCap = kbps; _side = side; _fps = fps; _jpegQ = q;
        if (!auto) _bitrate = kbps * 1000;
        else _bitrate = Math.Min(_bitrate, kbps * 1000);
        _reconfigure |= rebuild;
        _wantKey = true;
        Log.Info($"qualidade: {codec} auto={auto} {kbps}kbps lado={side} {fps}fps q={q}");
    }

    // ───────────────────────── captura + codificação ─────────────────────────

    private void CaptureLoop()
    {
        try { Native.SetProcessDpiAwarenessContext(Native.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); } catch { }
        var desk = new InputDesktop();
        ScreenCapturer? cap = null;
        H264Encoder? enc = null;
        var scaler = new Scaler();
        var deskCheck = Stopwatch.StartNew();
        int fails = 0;
        bool forceGdi = false;
        var lastFrame = Stopwatch.StartNew();

        void Reset() { cap?.Dispose(); cap = null; enc?.Dispose(); enc = null; }

        while (_active)
        {
            try
            {
                if (deskCheck.ElapsedMilliseconds > 250)
                {
                    deskCheck.Restart();
                    if (desk.Sync()) { Reset(); _monitors = ScreenCapturer.Enumerate(); _wantKey = true; }
                }
                if (_viewers <= 0)
                {
                    if (DateTime.UtcNow - _noViewersSince > (_hadViewers ? LeftLimit : IdleLimit))
                    {
                        var why = _hadViewers ? "o técnico saiu do painel" : "ninguém assistindo há 3 min";
                        _ = Task.Run(() => Stop(why));
                        break;
                    }
                    _waitKey = true;
                    Thread.Sleep(150);
                    continue;
                }
                if (_reconfigure) { _reconfigure = false; Reset(); }
                if (cap == null)
                {
                    cap = new ScreenCapturer(CurrentMonitor, forceGdi);
                    _wantKey = true;
                    SendState("capture_ready");
                }
                cap.DrawCursor = !_clientCursor;

                int interval = 1000 / Math.Max(1, _codec == "jpeg" ? Math.Min(_fps, 15) : _fps);
                var res = cap.Grab(Math.Max(1, interval - (int)Math.Min(interval, lastFrame.ElapsedMilliseconds)));
                bool key = _wantKey;
                if (res != CaptureResult.Changed && !key) continue;
                if (lastFrame.ElapsedMilliseconds < interval && !key) Thread.Sleep(interval - (int)lastFrame.ElapsedMilliseconds);
                lastFrame.Restart();

                var frame = cap.Compose();
                var (tw, th) = Scaler.Target(frame.Width, frame.Height, _side);
                var scaled = scaler.Scale(frame, tw, th);

                if (_codec == "jpeg")
                {
                    enc?.Dispose(); enc = null;
                    _wantKey = false;
                    if (Interlocked.Read(ref _pending) > QueueFull) { _winDropped++; continue; }
                    var jpg = JpegEncoder.Encode(scaled, _jpegQ);
                    Count(jpg.Length);
                    Enqueue(jpg, false);
                    continue;
                }

                if (enc != null && (enc.Width != tw || enc.Height != th || (key && enc.NeedsRecreateForKey) || (enc.Bitrate != _bitrate && !enc.SetBitrate(_bitrate))))
                { enc.Dispose(); enc = null; }
                if (enc == null)
                {
                    try { enc = new H264Encoder(tw, th, _bitrate, _fps); _encoderName = "h264-mf"; }
                    catch (Exception e)
                    {
                        Log.Warn("H.264 indisponível, usando JPEG: " + e.Message);
                        _codec = "jpeg"; _encoderName = "jpeg";
                        SendState("codec_fallback");
                        continue;
                    }
                }
                if (key) { enc.ForceKeyFrame(); _wantKey = false; }
                enc.Encode(scaled, OnNal);
                fails = 0;
            }
            catch (CaptureLostException)
            {
                // Troca de desktop/resolução: recria e manda quadro-chave.
                Reset();
                _monitors = ScreenCapturer.Enumerate();
                Thread.Sleep(50);
            }
            catch (Exception e)
            {
                fails++;
                Log.Warn($"captura ({fails}): {e.Message}");
                Reset();
                if (fails == 3 && !forceGdi) { forceGdi = true; Log.Warn("passando a capturar por GDI"); }
                Thread.Sleep(Math.Min(2000, 200 * fails));
            }
        }
        Reset();
        scaler.Dispose();
    }

    /// <summary>P-frames dependem dos anteriores: se um for descartado, descarta tudo até a próxima chave.</summary>
    private void OnNal(byte[] nal, bool key)
    {
        if (key) _waitKey = false;
        else if (_waitKey) { _winDropped++; _wantKey = true; return; }
        if (!key && Interlocked.Read(ref _pending) > QueueFull)
        {
            _waitKey = true; _wantKey = true; _winDropped++;
            return;
        }
        var msg = new byte[nal.Length + 1];
        msg[0] = key ? T_KEY : T_DELTA;
        Buffer.BlockCopy(nal, 0, msg, 1, nal.Length);
        Count(msg.Length);
        Enqueue(msg, false);
    }

    // ───────────────────────── cursor ─────────────────────────

    /// <summary>
    /// Com o cursor no painel: a cada ~8 ms lê o cursor do Windows e manda a posição (normalizada no
    /// monitor transmitido) quando muda, e a forma (PNG) quando o cursor troca. O painel desenha na hora.
    /// </summary>
    private void CursorLoop()
    {
        try { Native.SetProcessDpiAwarenessContext(Native.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); } catch { }
        var desk = new InputDesktop();
        var deskCheck = Stopwatch.StartNew();
        var shapes = new Dictionary<IntPtr, CursorShape.Shape?>();
        var sent = new HashSet<IntPtr>();
        IntPtr lastShape = IntPtr.Zero; int lastX = int.MinValue, lastY = int.MinValue, lastMon = -1; bool lastVis = false;
        while (_active)
        {
            Thread.Sleep(8);
            try
            {
                if (deskCheck.ElapsedMilliseconds > 250) { deskCheck.Restart(); desk.Sync(); }
                if (!_clientCursor || _viewers <= 0 || _ws?.State != WebSocketState.Open) continue;
                if (_resendCursor) { _resendCursor = false; sent.Clear(); lastX = int.MinValue; lastShape = IntPtr.Zero; }

                var ci = new Native.CURSORINFO { cbSize = Marshal.SizeOf<Native.CURSORINFO>() };
                if (!Native.GetCursorInfo(ref ci)) continue;
                bool vis = (ci.flags & Native.CURSOR_SHOWING) != 0 && ci.hCursor != IntPtr.Zero;

                if (vis && ci.hCursor != lastShape)
                {
                    if (!shapes.TryGetValue(ci.hCursor, out var shape))
                    {
                        try { shape = CursorShape.Capture(ci.hCursor); } catch (Exception e) { Log.Warn("cursor: " + e.Message); }
                        if (shapes.Count > 64) shapes.Clear();
                        shapes[ci.hCursor] = shape;
                    }
                    if (shape != null && sent.Add(ci.hCursor))
                        SendJson(new JsonObject
                        {
                            ["t"] = "cursor_shape", ["id"] = ci.hCursor.ToInt64().ToString("x"),
                            ["png"] = Convert.ToBase64String(shape.Png), ["hx"] = shape.HotX, ["hy"] = shape.HotY,
                        });
                }

                var m = CurrentMonitor;
                if (ci.ptScreenPos.X == lastX && ci.ptScreenPos.Y == lastY && vis == lastVis && ci.hCursor == lastShape && m.Index == lastMon) continue;
                lastX = ci.ptScreenPos.X; lastY = ci.ptScreenPos.Y; lastVis = vis; lastShape = vis ? ci.hCursor : IntPtr.Zero; lastMon = m.Index;
                SendJson(new JsonObject
                {
                    ["t"] = "cursor", ["x"] = Math.Round((ci.ptScreenPos.X - m.Left) / (double)Math.Max(1, m.Width), 5),
                    ["y"] = Math.Round((ci.ptScreenPos.Y - m.Top) / (double)Math.Max(1, m.Height), 5),
                    ["v"] = vis, ["id"] = vis && shapes.GetValueOrDefault(ci.hCursor) != null ? ci.hCursor.ToInt64().ToString("x") : null,
                });
            }
            catch (Exception e) { Log.Warn("cursor: " + e.Message); Thread.Sleep(500); }
        }
    }

    private void Count(int bytes) { Interlocked.Add(ref _winBytes, bytes); Interlocked.Increment(ref _winFrames); }

    /// <summary>A cada 1 s: qualidade automática pela fila de envio e relatório "net" para o painel.</summary>
    private void Meter()
    {
        if (!_active) return;
        long q = Interlocked.Read(ref _pending);
        if (_auto && _codec == "h264" && _viewers > 0)
        {
            int cap = _kbpsCap * 1000;
            if (q > QueueHigh) { _bitrate = Math.Max(300_000, (int)(_bitrate * 0.7)); _stable = 0; }
            else if (q < QueueLow && ++_stable >= 4 && _bitrate < cap) { _bitrate = Math.Min(cap, (int)(_bitrate * 1.25)); _stable = 0; }
        }
        long bytes = Interlocked.Exchange(ref _winBytes, 0);
        int frames = Interlocked.Exchange(ref _winFrames, 0), dropped = Interlocked.Exchange(ref _winDropped, 0);
        if (_viewers > 0)
            SendJson(new JsonObject
            {
                ["t"] = "net", ["modo"] = _codec, ["kbps"] = bytes * 8 / 1000, ["fps"] = frames, ["fila"] = q / 1024,
                ["descartados"] = dropped, ["bitrate_kbps"] = _bitrate / 1000, ["auto"] = _auto,
            });
    }

    // ───────────────────────── miniatura ─────────────────────────

    /// <summary>JPEG do monitor principal (miniatura do painel). Bloqueante; roda em thread própria.</summary>
    public static byte[]? Snapshot(int maxSide)
    {
        byte[]? result = null;
        var t = new Thread(() =>
        {
            try
            {
                new InputDesktop().Sync();
                var mon = ScreenCapturer.Enumerate().FirstOrDefault();
                if (mon == null) return;
                foreach (var gdi in new[] { false, true })
                {
                    try
                    {
                        using var cap = new ScreenCapturer(mon, gdi);
                        for (int i = 0; i < 10 && cap.Grab(200) != CaptureResult.Changed; i++) { }
                        var f = cap.Compose();
                        var (w, h) = Scaler.Target(f.Width, f.Height, maxSide);
                        using var sc = new Scaler();
                        result = JpegEncoder.Encode(sc.Scale(f, w, h), 60);
                        return;
                    }
                    catch (Exception e) { Log.Warn($"miniatura ({(gdi ? "GDI" : "DXGI")}): {e.Message}"); }
                }
            }
            catch (Exception e) { Log.Warn("miniatura: " + e.Message); }
        }) { IsBackground = true };
        t.Start();
        t.Join(8000);
        return result;
    }
}
