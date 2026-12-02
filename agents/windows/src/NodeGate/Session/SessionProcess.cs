using System.IO.Pipes;
using System.Text;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Processo ajudante: o serviço (sessão 0, sem tela) o lança como SYSTEM dentro da sessão
/// do usuário. Ele captura a tela e injeta entrada — inclusive na tela de login e no UAC.
/// Conversa com o serviço por um pipe nomeado (JSON por linha); morre quando o pipe fecha.
/// </summary>
internal static class SessionProcess
{
    public static int Run(string pipeName)
    {
        if (string.IsNullOrEmpty(pipeName)) { Log.Error("--session sem pipe"); return 2; }
        try { Native.SetProcessDpiAwarenessContext(Native.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); } catch { }
        Native.ProcessIdToSessionId((uint)Environment.ProcessId, out var sid);
        Log.Info($"ajudante na sessão {sid}");

        using var pipe = new NamedPipeClientStream(".", pipeName, PipeDirection.InOut, PipeOptions.Asynchronous);
        pipe.Connect(10_000);
        var reader = new StreamReader(pipe, new UTF8Encoding(false));
        var writer = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true };
        var wlock = new object();
        void Send(JsonObject o) { lock (wlock) { try { writer.WriteLine(o.ToJsonString()); } catch { } } }

        SessionBanner? banner = null;
        var runner = new SessionRunner(
            requestSas: () => Send(new JsonObject { ["t"] = "sas" }),
            onEnded: reason => { banner?.Hide(); banner = null; Send(new JsonObject { ["t"] = "ended", ["reason"] = reason }); });
        Send(new JsonObject { ["t"] = "hello", ["session"] = sid });

        void StartGranted(StartOptions o)
        {
            runner.Start(o.Url);
            banner?.Hide();
            banner = new SessionBanner(o.ViewerName, o.ViewerEmail, () =>
            {
                Task.Run(() => runner.Stop("encerrada no aparelho"));
                Send(new JsonObject { ["t"] = "ended", ["reason"] = "device" });
            });
            banner.Show();
        }

        string? line;
        while ((line = reader.ReadLine()) != null)
        {
            JsonObject? m;
            try { m = JsonNode.Parse(line)?.AsObject(); } catch { continue; }
            if (m == null) continue;
            var id = (string?)m["id"];
            switch ((string?)m["t"])
            {
                case "start":
                {
                    var o = StartOptions.FromPipe(m);
                    AccessGate.Handle(o, (status, method) => Send(new JsonObject { ["t"] = "auth", ["sid"] = o.Sid, ["status"] = status, ["method"] = method }), () => StartGranted(o));
                    break;
                }
                case "stop": AccessGate.Cancel(); banner?.Hide(); banner = null; Task.Run(() => runner.Stop((string?)m["reason"] ?? "serviço")); break;
                case "snap":
                    Task.Run(() =>
                    {
                        var jpg = SessionRunner.Snapshot((int?)m["maxSide"] ?? 640);
                        Send(new JsonObject { ["t"] = "snap", ["id"] = id, ["jpeg"] = jpg == null ? null : Convert.ToBase64String(jpg) });
                    });
                    break;
                case "action":
                    Task.Run(() =>
                    {
                        try
                        {
                            DoAction((string?)m["name"] ?? "", m["params"]?.AsObject());
                            Send(new JsonObject { ["t"] = "result", ["id"] = id, ["ok"] = true });
                        }
                        catch (Exception e) { Send(new JsonObject { ["t"] = "result", ["id"] = id, ["ok"] = false, ["error"] = e.Message }); }
                    });
                    break;
                case "exit": AccessGate.Cancel(); banner?.Hide(); runner.Stop("ajudante saindo"); return 0;
            }
        }
        runner.Stop("serviço desconectou");
        return 0;
    }

    public static void DoAction(string name, JsonObject? p)
    {
        switch (name)
        {
            case "screen_off": SystemActions.ScreenOff(); break;
            case "screen_on": SystemActions.ScreenOn(); break;
            case "set_volume": SystemActions.SetVolume((int?)p?["percent"] ?? 50); break;
            default: throw new InvalidOperationException("ação desconhecida: " + name);
        }
    }
}
