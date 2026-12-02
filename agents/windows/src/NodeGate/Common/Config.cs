using System.Reflection;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace NodeGate.Common;

internal static class Paths
{
    /// <summary>Modo desenvolvimento (--console): dados na pasta do usuário, sem serviço.</summary>
    public static bool DevMode;

    public static string Version => Assembly.GetExecutingAssembly().GetName().Version?.ToString(3) ?? "1.0.0";
    public const string DefaultServer = "https://app.nodegate.com.br";
    public const string ServiceName = "NodeGate";

    public static string DataDir => DevMode
        ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NodeGate-dev")
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "NodeGate");
    public static string LogDir => Path.Combine(DataDir, "logs");
    public static string ConfigFile => Path.Combine(DataDir, "config.json");
    public static string StatusFile => Path.Combine(DataDir, "status.json");
    public static string AccessFile => Path.Combine(DataDir, "access.json");
    public static string HistoryFile => Path.Combine(DataDir, "history.json");
    /// <summary>Canal local entre o app da bandeja (usuário) e o serviço (SYSTEM).</summary>
    public static string ControlPipe => DevMode ? "NodeGate.control.dev" : "NodeGate.control";
    public static string InstallDir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "NodeGate");
    public static string InstalledExe => Path.Combine(InstallDir, "NodeGate.exe");
    public static string CurrentExe => Environment.ProcessPath ?? Path.Combine(AppContext.BaseDirectory, "NodeGate.exe");

    /// <summary>Pasta de dados acessível só a SYSTEM e Administradores (o token do aparelho mora aqui).</summary>
    public static void EnsureDataDir()
    {
        var di = Directory.CreateDirectory(DataDir);
        if (DevMode) return;
        try
        {
            var sec = new DirectorySecurity();
            sec.SetAccessRuleProtection(true, false);
            const InheritanceFlags inh = InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit;
            sec.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), FileSystemRights.FullControl, inh, PropagationFlags.None, AccessControlType.Allow));
            sec.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null), FileSystemRights.FullControl, inh, PropagationFlags.None, AccessControlType.Allow));
            di.SetAccessControl(sec);
        }
        catch (Exception e) { Log.Warn("ACL da pasta de dados: " + e.Message); }
    }
}

/// <summary>Vínculo do aparelho. O token vai cifrado com DPAPI (escopo da máquina).</summary>
internal sealed class AgentConfig
{
    public string Server { get; set; } = Paths.DefaultServer;
    public string? DeviceId { get; set; }
    public string? TokenEnc { get; set; }
    public string? Name { get; set; }
    public string? Org { get; set; }
    public string? WsUrl { get; set; }

    [JsonIgnore] public bool Paired => !string.IsNullOrEmpty(TokenEnc) && !string.IsNullOrEmpty(DeviceId);

    [JsonIgnore]
    public string? Token
    {
        get
        {
            if (TokenEnc == null) return null;
            try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(TokenEnc), Entropy, Scope)); }
            catch (Exception e) { Log.Warn("token ilegível: " + e.Message); return null; }
        }
        set => TokenEnc = value == null ? null : Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(value), Entropy, Scope));
    }

    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("NodeGate.Agent.v1");
    private static DataProtectionScope Scope => Paths.DevMode ? DataProtectionScope.CurrentUser : DataProtectionScope.LocalMachine;
    private static readonly JsonSerializerOptions Opts = new() { WriteIndented = true };

    public static AgentConfig Load()
    {
        try
        {
            if (File.Exists(Paths.ConfigFile))
                return JsonSerializer.Deserialize<AgentConfig>(File.ReadAllText(Paths.ConfigFile)) ?? new AgentConfig();
        }
        catch (Exception e) { Log.Warn("config inválida: " + e.Message); }
        return new AgentConfig();
    }

    public void Save()
    {
        Paths.EnsureDataDir();
        var tmp = Paths.ConfigFile + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(this, Opts));
        File.Move(tmp, Paths.ConfigFile, true);
    }

    public static void Delete() { try { File.Delete(Paths.ConfigFile); } catch { } }
}

/// <summary>Estado que o serviço publica para a tela de status (sem canal de controle).</summary>
internal sealed class AgentStatus
{
    public bool Connected { get; set; }
    public string? Error { get; set; }
    public DateTime Updated { get; set; }
    public bool SessionActive { get; set; }

    public static AgentStatus? Read()
    {
        try { return File.Exists(Paths.StatusFile) ? JsonSerializer.Deserialize<AgentStatus>(File.ReadAllText(Paths.StatusFile)) : null; }
        catch { return null; }
    }

    public void Write()
    {
        try
        {
            Updated = DateTime.UtcNow;
            File.WriteAllText(Paths.StatusFile, JsonSerializer.Serialize(this));
        }
        catch { }
    }
}
