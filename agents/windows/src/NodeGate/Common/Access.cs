using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;

namespace NodeGate.Common;

/// <summary>
/// Controle de acesso deste computador (access.json, na pasta protegida). Fica fora do
/// config.json de propósito: o serviço recarrega o vínculo quando config.json muda, e trocar
/// a senha variável a cada acesso não pode derrubar a conexão com o painel.
/// </summary>
internal sealed class AccessConfig
{
    /// <summary>Senha fixa (acesso não assistido), PBKDF2-SHA256. Só o hash fica gravado.</summary>
    public string? FixedHash { get; set; }
    public string? FixedSalt { get; set; }

    /// <summary>Senha variável: gerada aqui, mostrada no app, trocada após cada acesso.</summary>
    public bool VariableEnabled { get; set; } = true;
    public bool VariableRotate { get; set; } = true;
    public string? VariableEnc { get; set; }

    /// <summary>Sem senha válida, mostra Aceitar/Recusar na tela antes de liberar.</summary>
    public bool Consent { get; set; }

    /// <summary>Bloqueio total: nenhum acesso remoto entra, nem com senha.</summary>
    public bool Blocked { get; set; }

    // ───────── Permissões do que o técnico pode fazer além de ver a tela ─────────
    /// <summary>Arquivos: "off" (nada), "folders" (só <see cref="Folders"/>) ou "all" (todos os discos).</summary>
    public string FilesMode { get; set; } = "off";
    public List<string> Folders { get; set; } = [];
    /// <summary>Excluir arquivos dentro das pastas liberadas.</summary>
    public bool ModifyFiles { get; set; }
    /// <summary>Receber arquivos enviados pelo painel durante o acesso.</summary>
    public bool ReceiveFiles { get; set; } = true;
    /// <summary>Pasta onde os arquivos recebidos são gravados (null = Downloads do usuário).</summary>
    public string? ReceiveFolder { get; set; }
    /// <summary>Abrir, instalar, fechar e desinstalar programas.</summary>
    public bool Programs { get; set; }
    /// <summary>Terminal (PowerShell como SYSTEM = controle total).</summary>
    public bool Terminal { get; set; }
    /// <summary>Miniatura da tela no painel (captura sem abrir sessão).</summary>
    public bool Thumbnail { get; set; } = true;

    public JsonObject PermsJson() => new()
    {
        ["filesMode"] = FilesMode, ["folders"] = new JsonArray(Folders.Select(f => (JsonNode)f).ToArray()),
        ["modifyFiles"] = ModifyFiles, ["receiveFiles"] = ReceiveFiles, ["receiveFolder"] = ReceiveFolder,
        ["programs"] = Programs, ["terminal"] = Terminal, ["thumbnail"] = Thumbnail,
    };

    private static int FilesLevel(string m) => m switch { "all" => 2, "folders" => 1, _ => 0 };

    /// <summary>
    /// Aplica as permissões pedidas pelo app. Devolve true se alguma delas <b>abre</b> mais o
    /// computador (aí quem pede precisa ser administrador ou saber a senha fixa).
    /// </summary>
    public bool ApplyPerms(JsonObject p)
    {
        bool opens = false;
        if ((string?)p["filesMode"] is { } fm && fm is "off" or "folders" or "all")
        {
            opens |= FilesLevel(fm) > FilesLevel(FilesMode);
            FilesMode = fm;
        }
        if (p["folders"] is JsonArray arr)
        {
            var list = arr.Select(n => (string?)n).Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => NormalizeDir(s!)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            opens |= list.Any(f => !Folders.Contains(f, StringComparer.OrdinalIgnoreCase));
            Folders = list;
        }
        bool Flag(string key, bool cur) { if ((bool?)p[key] is { } v) { opens |= v && !cur; return v; } return cur; }
        ModifyFiles = Flag("modifyFiles", ModifyFiles);
        ReceiveFiles = Flag("receiveFiles", ReceiveFiles);
        Programs = Flag("programs", Programs);
        Terminal = Flag("terminal", Terminal);
        Thumbnail = Flag("thumbnail", Thumbnail);
        if (p.ContainsKey("receiveFolder"))
        {
            var rf = (string?)p["receiveFolder"];
            rf = string.IsNullOrWhiteSpace(rf) ? null : NormalizeDir(rf);
            if (rf != null) CheckReceiveFolder(rf);
            opens |= !string.Equals(rf, ReceiveFolder, StringComparison.OrdinalIgnoreCase) && rf != null;
            ReceiveFolder = rf;
        }
        return opens;
    }

    public static string NormalizeDir(string d)
    {
        var full = Path.GetFullPath(d.Trim());
        return full.Length > 3 ? full.TrimEnd('\\', '/') : full; // "C:\" fica como está
    }

    /// <summary>O serviço grava como SYSTEM: nunca em pastas do sistema.</summary>
    private static void CheckReceiveFolder(string dir)
    {
        string[] forbidden = [Environment.GetFolderPath(Environment.SpecialFolder.Windows), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData)];
        foreach (var f in forbidden.Where(f => f != ""))
            if (dir.Equals(f, StringComparison.OrdinalIgnoreCase) || dir.StartsWith(f.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase))
                throw new ArgumentException("Escolha uma pasta de usuário (não do sistema) para receber arquivos.");
        if (Path.GetPathRoot(dir)?.TrimEnd('\\').Equals(dir.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase) == true)
            throw new ArgumentException("Escolha uma pasta, não a raiz do disco.");
    }

    [JsonIgnore] public bool HasFixed => !string.IsNullOrEmpty(FixedHash) && !string.IsNullOrEmpty(FixedSalt);
    [JsonIgnore] public bool RequiresPassword => HasFixed || VariableEnabled;

    [JsonIgnore]
    public string? Variable
    {
        get
        {
            if (VariableEnc == null) return null;
            try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(VariableEnc), Entropy, Scope)); }
            catch { return null; }
        }
        set => VariableEnc = value == null ? null : Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(value), Entropy, Scope));
    }

    public void SetFixed(string? plain)
    {
        if (string.IsNullOrEmpty(plain)) { FixedHash = null; FixedSalt = null; return; }
        var salt = RandomNumberGenerator.GetBytes(16);
        FixedSalt = Convert.ToBase64String(salt);
        FixedHash = Convert.ToBase64String(Derive(plain, salt));
    }

    public bool CheckFixed(string? plain)
    {
        if (!HasFixed || string.IsNullOrEmpty(plain)) return false;
        try { return CryptographicOperations.FixedTimeEquals(Derive(plain, Convert.FromBase64String(FixedSalt!)), Convert.FromBase64String(FixedHash!)); }
        catch { return false; }
    }

    public bool CheckVariable(string? plain)
    {
        var v = Variable;
        if (!VariableEnabled || v == null || string.IsNullOrEmpty(plain)) return false;
        var a = Encoding.UTF8.GetBytes(Normalize(plain));
        var b = Encoding.UTF8.GetBytes(Normalize(v));
        return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
    }

    /// <summary>Gera uma senha variável nova (8 caracteres, sem letras/dígitos que se confundem).</summary>
    public string NewVariable()
    {
        const string alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
        var s = new string(Enumerable.Range(0, 8).Select(_ => alphabet[RandomNumberGenerator.GetInt32(alphabet.Length)]).ToArray());
        Variable = s;
        return s;
    }

    private static string Normalize(string s) => new string(s.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant();

    private static byte[] Derive(string plain, byte[] salt) =>
        Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(plain), salt, 100_000, HashAlgorithmName.SHA256, 32);

    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("NodeGate.Access.v1");
    private static DataProtectionScope Scope => Paths.DevMode ? DataProtectionScope.CurrentUser : DataProtectionScope.LocalMachine;
    private static readonly JsonSerializerOptions Opts = new() { WriteIndented = true };
    private static readonly object FileLock = new();

    public static AccessConfig Load()
    {
        lock (FileLock)
        {
            try
            {
                if (File.Exists(Paths.AccessFile))
                    return JsonSerializer.Deserialize<AccessConfig>(File.ReadAllText(Paths.AccessFile)) ?? new AccessConfig();
                return Migrate();
            }
            catch (Exception e) { Log.Warn("access.json inválido: " + e.Message); }
            return new AccessConfig { VariableEnabled = false };
        }
    }

    public void Save()
    {
        lock (FileLock)
        {
            Paths.EnsureDataDir();
            var tmp = Paths.AccessFile + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(this, Opts));
            File.Move(tmp, Paths.AccessFile, true);
        }
    }

    /// <summary>
    /// Até a 1.0.6 a senha e o consentimento ficavam no config.json. Aparelhos que já tinham
    /// configuração mantêm o comportamento; instalações novas começam com a senha variável.
    /// </summary>
    private static AccessConfig Migrate()
    {
        var a = new AccessConfig();
        try
        {
            if (File.Exists(Paths.ConfigFile) && JsonNode.Parse(File.ReadAllText(Paths.ConfigFile)) is JsonObject old)
            {
                a.FixedHash = (string?)old["AccessPassHash"];
                a.FixedSalt = (string?)old["AccessPassSalt"];
                a.Consent = (bool?)old["AccessConsent"] ?? false;
                // Quem já usava o aparelho sem senha nenhuma continua sem (não quebra o acesso de ninguém).
                a.VariableEnabled = old["DeviceId"] == null;
            }
        }
        catch (Exception e) { Log.Warn("migração do controle de acesso: " + e.Message); }
        if (a.VariableEnabled) a.NewVariable();
        try { a.Save(); } catch (Exception e) { Log.Warn("gravar access.json: " + e.Message); }
        return a;
    }
}

/// <summary>Um acesso remoto (pedido, autorizado, recusado…), para o histórico do app.</summary>
internal sealed class AccessEntry
{
    public string Sid { get; set; } = "";
    public string? Name { get; set; }
    public string? Email { get; set; }
    public DateTime At { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    /// <summary>pending · ok · prompt · password · denied · blocked · locked</summary>
    public string Result { get; set; } = "pending";
    /// <summary>Como entrou: fixa · variável · confirmação · código · livre.</summary>
    public string? Method { get; set; }
    public string? EndReason { get; set; }
    public int Failures { get; set; }
    /// <summary>"tela" (acesso à tela) ou "gerenciamento" (arquivos/programas/terminal sem tela).</summary>
    public string? Kind { get; set; }
    /// <summary>O que foi usado no gerenciamento: arquivos, terminal, programas…</summary>
    public string? Detail { get; set; }

    public JsonObject ToJson() => new()
    {
        ["sid"] = Sid, ["name"] = Name, ["email"] = Email, ["at"] = At.ToString("o"),
        ["startedAt"] = StartedAt?.ToString("o"), ["endedAt"] = EndedAt?.ToString("o"),
        ["result"] = Result, ["method"] = Method, ["endReason"] = EndReason, ["failures"] = Failures,
        ["kind"] = Kind, ["detail"] = Detail,
    };

    public static AccessEntry FromJson(JsonObject o) => new()
    {
        Sid = (string?)o["sid"] ?? "", Name = (string?)o["name"], Email = (string?)o["email"],
        At = DateTime.TryParse((string?)o["at"], null, System.Globalization.DateTimeStyles.RoundtripKind, out var a) ? a : DateTime.MinValue,
        StartedAt = DateTime.TryParse((string?)o["startedAt"], null, System.Globalization.DateTimeStyles.RoundtripKind, out var s) ? s : null,
        EndedAt = DateTime.TryParse((string?)o["endedAt"], null, System.Globalization.DateTimeStyles.RoundtripKind, out var e) ? e : null,
        Result = (string?)o["result"] ?? "", Method = (string?)o["method"], EndReason = (string?)o["endReason"], Failures = (int?)o["failures"] ?? 0,
    };
}

/// <summary>Histórico de acessos (history.json, últimos 200).</summary>
internal static class AccessHistory
{
    private const int Max = 200;
    private static readonly object Gate = new();
    private static List<AccessEntry>? _items;
    private static readonly JsonSerializerOptions Opts = new() { WriteIndented = false };

    private static List<AccessEntry> Items
    {
        get
        {
            if (_items != null) return _items;
            try { _items = File.Exists(Paths.HistoryFile) ? JsonSerializer.Deserialize<List<AccessEntry>>(File.ReadAllText(Paths.HistoryFile)) : null; }
            catch (Exception e) { Log.Warn("history.json: " + e.Message); }
            return _items ??= [];
        }
    }

    /// <summary>Cria ou atualiza o registro da sessão <paramref name="sid"/> e grava.</summary>
    /// <param name="fresh">Pedido novo: se o registro desse sid já terminou (o painel reaproveita o sid), abre outro.</param>
    public static AccessEntry Upsert(string sid, Action<AccessEntry> change, bool fresh = false)
    {
        lock (Gate)
        {
            var e = Items.FirstOrDefault(x => x.Sid == sid);
            if (e == null || (fresh && e.EndedAt != null))
            {
                e = new AccessEntry { Sid = sid, At = DateTime.UtcNow };
                Items.Insert(0, e);
                if (Items.Count > Max) Items.RemoveRange(Max, Items.Count - Max);
            }
            change(e);
            Save();
            return e;
        }
    }

    public static AccessEntry? Find(string sid) { lock (Gate) return Items.FirstOrDefault(x => x.Sid == sid); }

    public static JsonArray ToJson(int limit)
    {
        lock (Gate) return new JsonArray(Items.Take(limit).Select(x => (JsonNode)x.ToJson()).ToArray());
    }

    public static void Clear() { lock (Gate) { Items.Clear(); Save(); } }

    /// <summary>O serviço (re)começou: nenhuma sessão anterior continua aberta.</summary>
    public static void CloseOpen()
    {
        lock (Gate)
        {
            var open = Items.Where(x => x.EndedAt == null).ToList();
            if (open.Count == 0) return;
            foreach (var e in open)
            {
                e.EndedAt = DateTime.UtcNow; e.EndReason = "serviço reiniciado";
                if (e.Result is "prompt" or "pending") e.Result = "denied";
            }
            Save();
        }
    }

    private static void Save()
    {
        try
        {
            Paths.EnsureDataDir();
            File.WriteAllText(Paths.HistoryFile, JsonSerializer.Serialize(Items, Opts));
        }
        catch (Exception e) { Log.Warn("gravar histórico: " + e.Message); }
    }
}
