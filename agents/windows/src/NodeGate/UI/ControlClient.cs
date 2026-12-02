using System.IO.Pipes;
using System.Security.Principal;
using System.Text;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.UI;

/// <summary>Fala com o serviço pelo canal de controle (ver <see cref="Agent.ControlServer"/>).</summary>
internal static class ControlClient
{
    public sealed class ServiceUnavailableException(string m) : Exception(m);
    public sealed class DeniedException(string m, string code) : Exception(m) { public string Code { get; } = code; }

    /// <summary>Envia um pedido e devolve a resposta. Lança <see cref="DeniedException"/> se o serviço recusar.</summary>
    public static JsonObject Call(string op, JsonObject? args = null, int timeoutMs = 5000)
    {
        var req = args?.DeepClone().AsObject() ?? [];
        req["op"] = op;
        using var pipe = new NamedPipeClientStream(".", Paths.ControlPipe, PipeDirection.InOut, PipeOptions.Asynchronous, TokenImpersonationLevel.Identification);
        try { pipe.Connect(Math.Min(timeoutMs, 2500)); }
        catch (Exception e) when (e is TimeoutException or IOException) { throw new ServiceUnavailableException("O serviço NodeGate não está rodando."); }
        VerifyServer(pipe);

        var writer = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true };
        var reader = new StreamReader(pipe, new UTF8Encoding(false));
        writer.WriteLine(req.ToJsonString());
        var t = reader.ReadLineAsync();
        if (!t.Wait(timeoutMs)) throw new TimeoutException("O serviço NodeGate não respondeu.");
        var resp = JsonNode.Parse(t.Result ?? "{}")?.AsObject() ?? [];
        if ((bool?)resp["ok"] != true)
            throw new DeniedException((string?)resp["error"] ?? "Falhou.", (string?)resp["code"] ?? "");
        return resp;
    }

    /// <summary>
    /// Outro programa poderia criar um pipe com o mesmo nome e se passar pelo serviço (para
    /// capturar uma senha digitada no app). Só aceita o servidor rodando o NodeGate instalado.
    /// </summary>
    private static void VerifyServer(NamedPipeClientStream pipe)
    {
        if (Paths.DevMode) return;
        if (!Native.GetNamedPipeServerProcessId(pipe.SafePipeHandle, out var pid)) throw new ServiceUnavailableException("Canal do NodeGate inválido.");
        // O processo do serviço (SYSTEM) não deixa usuário comum ler o caminho do executável;
        // já o PID do serviço registrado no Windows qualquer um consulta. Mesmo PID = é o serviço.
        if (pid == Native.ServiceProcessId(Paths.ServiceName)) return;
        var image = Native.ProcessImage(pid); // app elevado consegue ler o caminho
        if (image != null && string.Equals(Path.GetFullPath(image), Path.GetFullPath(Paths.InstalledExe), StringComparison.OrdinalIgnoreCase)) return;
        Log.Warn($"canal de controle servido por processo estranho: pid={pid} {image}");
        throw new ServiceUnavailableException("Canal do NodeGate não confiável.");
    }
}
