using System.Buffers.Binary;
using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using NodeGate.Agent;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Recebe arquivos enviados pelo painel durante a sessão:
///   file_begin {id,name,size} → pedaços binários [0x10][id BE][dados] → file_end {id}.
/// Grava na pasta escolhida no app (padrão: "Downloads" do usuário logado, ou a pasta pública na tela de login) como .part
/// e renomeia ao terminar. Confirma o progresso com file_ack para o painel não encher a fila.
/// </summary>
internal sealed class FileReceiver : IDisposable
{
    public const byte T_FILE = 0x10;
    private const long MaxSize = 4L * 1024 * 1024 * 1024;
    private const long AckEvery = 256 * 1024;

    private sealed class Transfer
    {
        public required string Name, Final, Part;
        public required FileStream Stream;
        public long Size, Got, LastAck;
    }

    private readonly Action<JsonObject> _send;
    private readonly object _gate = new();
    private readonly Dictionary<uint, Transfer> _open = [];
    private readonly Dictionary<uint, string> _done = [];

    public FileReceiver(Action<JsonObject> send) => _send = send;

    public void OnControl(JsonObject o)
    {
        uint id = (uint?)o["id"] ?? 0;
        switch ((string?)o["t"])
        {
            case "file_begin": Begin(id, (string?)o["name"] ?? "", (long?)o["size"] ?? -1); break;
            case "file_end": End(id); break;
            case "file_cancel": Abort(id, null); break;
            case "file_reveal": Reveal(id); break;
        }
    }

    public void OnChunk(ReadOnlySpan<byte> data)
    {
        if (data.Length < 5 || data[0] != T_FILE) return;
        uint id = BinaryPrimitives.ReadUInt32BigEndian(data[1..5]);
        lock (_gate)
        {
            if (!_open.TryGetValue(id, out var t)) return;
            var body = data[5..];
            if (t.Got + body.Length > t.Size) { Fail(id, t, "o arquivo veio maior que o anunciado"); return; }
            try { t.Stream.Write(body); }
            catch (Exception e) { Fail(id, t, Friendly(e)); return; }
            t.Got += body.Length;
            if (t.Got - t.LastAck >= AckEvery) { t.LastAck = t.Got; _send(new JsonObject { ["t"] = "file_ack", ["id"] = id, ["got"] = t.Got }); }
        }
    }

    private void Begin(uint id, string rawName, long size)
    {
        lock (_gate)
        {
            if (_open.TryGetValue(id, out var old)) Fail(id, old, null);
            if (size < 0 || size > MaxSize) { Error(id, "tamanho inválido (máximo 4 GB)"); return; }
            var acc = AccessConfig.Load();
            if (acc.Blocked || !acc.ReceiveFiles) { Error(id, "este computador não aceita arquivos (desligado no app NodeGate, em Permissões)"); return; }
            try
            {
                var dir = acc.ReceiveFolder ?? TargetFolder();
                Directory.CreateDirectory(dir);
                var name = SafeName(rawName);
                var final = Unique(dir, name);
                var part = final + ".nodegate.part";
                var fs = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None, 256 * 1024);
                if (size > 0) fs.SetLength(size); // reserva o espaço: disco cheio falha já no começo
                fs.Position = 0;
                _open[id] = new Transfer { Name = Path.GetFileName(final), Final = final, Part = part, Stream = fs, Size = size };
                Log.Info($"recebendo arquivo {Path.GetFileName(final)} ({size} bytes) → {dir}");
                _send(new JsonObject { ["t"] = "file_ack", ["id"] = id, ["got"] = 0 });
            }
            catch (Exception e) { Error(id, Friendly(e)); }
        }
    }

    private void End(uint id)
    {
        lock (_gate)
        {
            if (!_open.TryGetValue(id, out var t)) return;
            if (t.Got != t.Size) { Fail(id, t, $"arquivo incompleto ({t.Got} de {t.Size} bytes)"); return; }
            try
            {
                t.Stream.Dispose();
                var final = File.Exists(t.Final) ? Unique(Path.GetDirectoryName(t.Final)!, t.Name) : t.Final;
                File.Move(t.Part, final);
                _open.Remove(id);
                _done[id] = final;
                Log.Info($"arquivo recebido: {final}");
                _send(new JsonObject { ["t"] = "file_done", ["id"] = id, ["name"] = Path.GetFileName(final), ["path"] = final });
            }
            catch (Exception e) { Fail(id, t, Friendly(e)); }
        }
    }

    private void Abort(uint id, string? why)
    {
        lock (_gate) if (_open.TryGetValue(id, out var t)) Fail(id, t, why);
    }

    /// <summary>Fecha e apaga o .part; avisa o painel se houver motivo.</summary>
    private void Fail(uint id, Transfer t, string? why)
    {
        _open.Remove(id);
        try { t.Stream.Dispose(); } catch { }
        try { File.Delete(t.Part); } catch { }
        if (why != null) { Log.Warn($"arquivo {t.Name}: {why}"); Error(id, why); }
    }

    private void Error(uint id, string why) => _send(new JsonObject { ["t"] = "file_error", ["id"] = id, ["error"] = why });

    private void Reveal(uint id)
    {
        string? path;
        lock (_gate) _done.TryGetValue(id, out path);
        if (path == null || !File.Exists(path)) return;
        try
        {
            Native.ProcessIdToSessionId((uint)Environment.ProcessId, out var session);
            var explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
            WinSession.StartAsUser(session, explorer, $"/select,\"{path}\"");
        }
        catch (Exception e) { Log.Warn("mostrar arquivo: " + e.Message); }
    }

    /// <summary>Downloads do usuário da sessão (o ajudante roda como SYSTEM, então pergunta pelo token dele).</summary>
    private static string TargetFolder()
    {
        Native.ProcessIdToSessionId((uint)Environment.ProcessId, out var session);
        if (Native.WTSQueryUserToken(session, out var tok))
        {
            try
            {
                if (Native.SHGetKnownFolderPath(Native.FOLDERID_Downloads, 0, tok, out var p) == 0)
                {
                    try { var s = Marshal.PtrToStringUni(p); if (!string.IsNullOrEmpty(s)) return s; }
                    finally { Native.CoTaskMemFree(p); }
                }
            }
            finally { Native.CloseHandle(tok); }
        }
        // Modo console (não é SYSTEM): o próprio usuário.
        if (!System.Security.Principal.WindowsIdentity.GetCurrent().IsSystem && Native.SHGetKnownFolderPath(Native.FOLDERID_Downloads, 0, IntPtr.Zero, out var own) == 0)
        {
            try { var s = Marshal.PtrToStringUni(own); if (!string.IsNullOrEmpty(s)) return s; }
            finally { Native.CoTaskMemFree(own); }
        }
        // Ninguém logado (tela de login): pasta pública, visível para qualquer usuário depois.
        var pub = Environment.GetEnvironmentVariable("PUBLIC") ?? @"C:\Users\Public";
        return Path.Combine(pub, "Downloads");
    }

    private static string SafeName(string raw)
    {
        var name = Path.GetFileName(raw.Replace('\\', '/').Split('/').Last()).Trim().TrimEnd('.', ' ');
        foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
        if (name.Length > 180) name = name[..150] + Path.GetExtension(name)[..Math.Min(30, Path.GetExtension(name).Length)];
        // Nomes reservados do Windows (CON, NUL, COM1…)
        var stem = Path.GetFileNameWithoutExtension(name).ToUpperInvariant();
        if (stem is "CON" or "PRN" or "AUX" or "NUL" || (stem.Length == 4 && (stem.StartsWith("COM") || stem.StartsWith("LPT")) && char.IsDigit(stem[3])))
            name = "_" + name;
        return string.IsNullOrWhiteSpace(name) ? "arquivo" : name;
    }

    private static string Unique(string dir, string name)
    {
        var path = Path.Combine(dir, name);
        var stem = Path.GetFileNameWithoutExtension(name);
        var ext = Path.GetExtension(name);
        for (int i = 1; File.Exists(path) || File.Exists(path + ".nodegate.part"); i++) path = Path.Combine(dir, $"{stem} ({i}){ext}");
        return path;
    }

    private static string Friendly(Exception e) => e switch
    {
        IOException io when (io.HResult & 0xFFFF) is 112 or 39 => "disco cheio no computador",
        UnauthorizedAccessException => "sem permissão para gravar na pasta de destino",
        _ => e.Message,
    };

    /// <summary>Canal com o relay caiu: o painel não tem como continuar o envio, então descarta o que estava aberto.</summary>
    public void AbortAll()
    {
        lock (_gate) foreach (var (id, t) in _open.ToList()) Fail(id, t, null);
    }

    public void Dispose()
    {
        lock (_gate) _done.Clear();
        AbortAll();
    }
}
