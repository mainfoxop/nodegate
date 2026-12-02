namespace NodeGate.Common;

/// <summary>Log em arquivo (ProgramData\NodeGate\logs\&lt;papel&gt;.log), girando em 2 MB.</summary>
internal static class Log
{
    private static readonly object Gate = new();
    private static string? _file;
    private static bool _console;
    private const long MaxBytes = 2 * 1024 * 1024;

    public static void Init(string role, bool toConsole = false)
    {
        _console = toConsole;
        try
        {
            // O app da bandeja roda como usuário comum: não escreve na pasta protegida.
            var dir = role == "tray"
                ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NodeGate", "logs")
                : Paths.LogDir;
            Directory.CreateDirectory(dir);
            _file = Path.Combine(dir, role + ".log");
        }
        catch { _file = null; }
        Info($"NodeGate {Paths.Version} · papel={role} · pid={Environment.ProcessId} · {Environment.OSVersion}");
    }

    public static void Info(string m) => Write("INF", m);
    public static void Warn(string m) => Write("WRN", m);
    public static void Error(string m, Exception? e = null) => Write("ERR", e == null ? m : $"{m}: {e.GetType().Name}: {e.Message}\n{e.StackTrace}");

    private static void Write(string lvl, string m)
    {
        var line = $"{DateTime.Now:yyyy-MM-dd HH:mm:ss.fff} {lvl} {m}";
        if (_console) Console.WriteLine(line);
        if (_file == null) return;
        lock (Gate)
        {
            try
            {
                var fi = new FileInfo(_file);
                if (fi.Exists && fi.Length > MaxBytes) File.Copy(_file, _file + ".1", true);
                if (fi.Exists && fi.Length > MaxBytes) File.WriteAllText(_file, "");
                File.AppendAllText(_file, line + Environment.NewLine);
            }
            catch { /* log nunca derruba o agente */ }
        }
    }
}
