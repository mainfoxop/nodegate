using System.Diagnostics;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.Win32;
using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>Comandos que o painel manda pelo gateway ({t:cmd,id,name,params}) → {t:resp,id,ok,data}.</summary>
internal sealed class Commands(AgentCore core, ISessionLink session)
{
    public async Task<JsonObject> Run(string name, JsonObject p)
    {
        // Quem pediu (a API preenche a partir da sessão do painel) e a senha digitada, se houver.
        var who = p["_viewer"]?.AsObject();
        string? vname = (string?)who?["name"], vemail = (string?)who?["email"], vpass = (string?)p["_auth"]?["password"];
        void Manage(string what) => AccessPolicy.AuthorizeManage(what, vname, vemail, vpass);
        AccessConfig Allowed()
        {
            var a = AccessConfig.Load();
            if (a.Blocked) throw new CommandDeniedException("blocked", "O acesso a este computador está bloqueado pelo usuário no app NodeGate.");
            return a;
        }

        void Programs()
        {
            if (!Allowed().Programs) throw Off("Gerenciar programas");
            Manage("programas");
        }

        switch (name)
        {
            case "remote_start":
            {
                var url = (string?)p["relayUrl"] ?? "";
                var host = Uri.TryCreate(url, UriKind.Absolute, out var u) ? u.Host : "";
                // Só relays liberados pelo servidor — nunca um host arbitrário.
                if (!core.AllowedRelayHosts.Contains(host)) throw new UnauthorizedAccessException("relay não autorizado: " + host);
                var sid = (string?)p["sid"] ?? "";
                var q = $"sid={Uri.EscapeDataString(sid)}&dev={Uri.EscapeDataString((string?)p["dev"] ?? "")}&exp={(long?)p["exp"] ?? 0}&sig={(string?)p["sig"] ?? ""}";
                var viewer = p["viewer"]?.AsObject();
                var auth = p["auth"]?.AsObject();
                string? sname = (string?)viewer?["name"], semail = (string?)viewer?["email"], otp = (string?)auth?["otp"];
                // Senha, bloqueio e tentativas são decididos aqui no serviço; a sessão do usuário só pergunta na tela.
                var d = AccessPolicy.Evaluate(sid, sname, semail, (string?)auth?["password"], otp);
                if (!d.Forward) { await core.ReportAuth(sid, d.Status); return new JsonObject { ["ok"] = true, ["auth"] = d.Status }; }
                session.Start(new Session.StartOptions($"{url}?{q}", sid, sname, semail, d.Granted, otp));
                return Ok();
            }
            case "remote_stop":
                session.Stop();
                AccessPolicy.Ended((string?)p["sid"] ?? AccessPolicy.CurrentSid, "encerrada no painel");
                return Ok();
            case "get_info": { var i = SystemInfo.Info(); i["telemetry"] = SystemInfo.Telemetry(); return i; }
            case "screenshot":
            {
                if (!Allowed().Thumbnail) throw Off("A miniatura da tela");
                var jpg = await session.Snapshot((int?)p["maxSide"] ?? 640) ?? throw new InvalidOperationException("não foi possível capturar a tela");
                await core.UploadThumbnail(jpg);
                return Ok();
            }
            case "reboot": Allowed(); Run("shutdown.exe", "/r /t 5 /f /c \"Reiniciado pelo NodeGate\""); return Ok();
            case "shutdown": Allowed(); Run("shutdown.exe", "/s /t 5 /f /c \"Desligado pelo NodeGate\""); return Ok();
            case "screen_on":
            case "screen_off":
                Allowed(); await session.Action(name, p); return Ok();
            case "set_volume": Allowed(); await session.Action(name, p); return Ok();
            case "message":
                Allowed();
                var text = (string?)p["text"] ?? "";
                if (text.Trim() == "") throw new ArgumentException("mensagem vazia");
                session.Message((string?)p["title"] ?? "NodeGate", text, (int?)p["seconds"] ?? 0);
                return Ok();
            case "list_apps": Programs(); return ListApps();
            case "open_app":
            {
                Programs();
                var pkg = (string?)p["package"] ?? throw new ArgumentException("informe o programa");
                session.RunAsUser(Path.Combine(Environment.SystemDirectory, "cmd.exe"), $"/c start \"\" \"{pkg.Replace("\"", "")}\"");
                return Ok();
            }
            case "stop_app":
            {
                Programs();
                var pkg = Path.GetFileNameWithoutExtension((string?)p["package"] ?? "");
                var procs = Process.GetProcessesByName(pkg);
                if (procs.Length == 0) throw new InvalidOperationException("processo não encontrado: " + pkg);
                foreach (var pr in procs) try { pr.Kill(true); } catch { }
                return Ok();
            }
            case "uninstall_app": Programs(); return Uninstall((string?)p["package"] ?? "");
            case "install_apk": throw new NotSupportedException("APK não se aplica ao Windows");
            case "list_files":
            {
                var a = Allowed();
                if (a.FilesMode == "off") throw Off("Ver arquivos");
                Manage("arquivos");
                return ListFiles((string?)p["path"], a);
            }
            case "delete_file":
            {
                var a = Allowed();
                if (a.FilesMode == "off" || !a.ModifyFiles) throw Off("Excluir arquivos");
                Manage("arquivos");
                var path = PathGuard.Check((string?)p["path"] ?? "", a, includeReceive: false);
                if (!File.Exists(path)) throw new ArgumentException(Directory.Exists(path) ? "Só arquivos podem ser excluídos (não pastas)." : "Arquivo não encontrado.");
                File.Delete(path);
                Log.Info($"arquivo excluído pelo painel ({vemail}): {path}");
                return Ok();
            }
            case "open_file":
            {
                var a = Allowed();
                if (!a.Programs) throw Off("Abrir e instalar programas");
                Manage("programas");
                var path = PathGuard.Check((string?)p["path"] ?? "", a, includeReceive: true);
                if (!File.Exists(path)) throw new ArgumentException("Arquivo não encontrado.");
                session.RunAsUser(Path.Combine(Environment.SystemDirectory, "cmd.exe"), $"/c start \"\" \"{path.Replace("\"", "")}\"");
                Log.Info($"arquivo aberto pelo painel ({vemail}): {path}");
                return Ok();
            }
            case "shell":
            {
                if (!Allowed().Terminal) throw Off("O terminal");
                Manage("terminal");
                return await Shell((string?)p["cmd"] ?? "", (int?)p["timeoutMs"] ?? 30000);
            }
            case "enable_control": return Ok();
            case "update_agent": await core.SelfUpdate((string?)p["url"] ?? ""); return Ok();
            default: throw new ArgumentException("comando desconhecido: " + name);
        }
    }

    private static JsonObject Ok() => new() { ["ok"] = true };

    private static CommandDeniedException Off(string what) =>
        new("permission", $"{what} está desligado neste computador. Quem estiver nele pode liberar no app NodeGate, em Permissões.");

    private static void Run(string exe, string args) =>
        Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true });

    // ───────────── Programas instalados (registro Uninstall) ─────────────

    private static IEnumerable<(string key, RegistryKey k)> UninstallKeys()
    {
        foreach (var view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
        {
            using var hk = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view);
            using var root = hk.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall");
            if (root == null) continue;
            foreach (var name in root.GetSubKeyNames())
            {
                var k = root.OpenSubKey(name);
                if (k != null) yield return (name, k);
            }
        }
    }

    private static JsonObject ListApps()
    {
        var arr = new JsonArray();
        var seen = new HashSet<string>();
        foreach (var (key, k) in UninstallKeys())
        {
            using (k)
            {
                var label = k.GetValue("DisplayName") as string;
                if (string.IsNullOrWhiteSpace(label) || (k.GetValue("SystemComponent") is int sc && sc == 1) || !seen.Add(label)) continue;
                arr.Add(new JsonObject
                {
                    ["package"] = key, ["label"] = label, ["version"] = k.GetValue("DisplayVersion") as string,
                    ["publisher"] = k.GetValue("Publisher") as string, ["system"] = false,
                    ["uninstallable"] = k.GetValue("QuietUninstallString") != null || (k.GetValue("UninstallString") as string ?? "").Contains("msiexec", StringComparison.OrdinalIgnoreCase),
                });
            }
        }
        return new JsonObject { ["apps"] = arr };
    }

    private static JsonObject Uninstall(string key)
    {
        foreach (var (name, k) in UninstallKeys())
        {
            using (k)
            {
                if (name != key) continue;
                var quiet = k.GetValue("QuietUninstallString") as string;
                var normal = k.GetValue("UninstallString") as string ?? "";
                string cmd;
                if (quiet != null) cmd = quiet;
                else if (normal.Contains("msiexec", StringComparison.OrdinalIgnoreCase)) cmd = $"msiexec.exe /x {name} /qn /norestart";
                else throw new NotSupportedException("este programa não tem desinstalação silenciosa");
                Run(Path.Combine(Environment.SystemDirectory, "cmd.exe"), $"/c \"{cmd}\"");
                return Ok();
            }
        }
        throw new ArgumentException("programa não encontrado");
    }

    // ───────────── Arquivos ─────────────

    private static JsonObject ListFiles(string? path, AccessConfig a)
    {
        var roots = new JsonArray();
        bool all = a.FilesMode == "all";
        if (all) foreach (var d in DriveInfo.GetDrives().Where(d => d.IsReady)) roots.Add(d.RootDirectory.FullName);
        else foreach (var f in a.Folders.Where(Directory.Exists)) roots.Add(f);
        if (roots.Count == 0) throw new CommandDeniedException("permission", "Nenhuma pasta foi liberada neste computador. Quem estiver nele pode escolher as pastas no app NodeGate, em Permissões.");
        var start = string.IsNullOrEmpty(path) ? (string)roots[0]! : path;
        var dir = new DirectoryInfo(PathGuard.Check(start, a, includeReceive: false));
        if (!dir.Exists) throw new DirectoryNotFoundException("pasta inválida");
        // Na raiz de uma pasta liberada não há "voltar": acima dela não é permitido.
        bool atRoot = !all && a.Folders.Any(f => f.Equals(dir.FullName.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase) || f.Equals(dir.FullName, StringComparison.OrdinalIgnoreCase));
        var items = new JsonArray();
        IEnumerable<FileSystemInfo> entries;
        try { entries = dir.EnumerateFileSystemInfos(); } catch (UnauthorizedAccessException) { throw new UnauthorizedAccessException("sem acesso a esta pasta"); }
        foreach (var e in entries.OrderByDescending(e => e is DirectoryInfo).ThenBy(e => e.Name, StringComparer.OrdinalIgnoreCase).Take(1000))
        {
            try
            {
                if ((e.Attributes & (FileAttributes.Hidden | FileAttributes.System)) == (FileAttributes.Hidden | FileAttributes.System)) continue;
                // Atalhos de pasta (junções) poderiam levar para fora das pastas liberadas.
                if (!all && e is DirectoryInfo && (e.Attributes & FileAttributes.ReparsePoint) != 0) continue;
                items.Add(new JsonObject
                {
                    ["n"] = e.Name, ["d"] = e is DirectoryInfo, ["s"] = e is FileInfo f ? f.Length : 0,
                    ["m"] = new DateTimeOffset(e.LastWriteTimeUtc).ToUnixTimeMilliseconds(),
                });
            }
            catch { }
        }
        return new JsonObject
        {
            ["path"] = dir.FullName, ["parent"] = atRoot ? null : dir.Parent?.FullName, ["items"] = items, ["roots"] = roots,
            ["perms"] = new JsonObject { ["modify"] = a.ModifyFiles, ["programs"] = a.Programs, ["mode"] = a.FilesMode },
        };
    }

    // ───────────── Terminal (PowerShell como SYSTEM) ─────────────

    private static async Task<JsonObject> Shell(string cmd, int timeoutMs)
    {
        if (string.IsNullOrWhiteSpace(cmd)) throw new ArgumentException("comando vazio");
        var script = "$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);$OutputEncoding=[Console]::OutputEncoding;\n" +
                     cmd + "\nexit $LASTEXITCODE";
        var psi = new ProcessStartInfo("powershell.exe",
            "-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand " + Convert.ToBase64String(Encoding.Unicode.GetBytes(script)))
        {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
            WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.Windows),
        };
        using var pr = Process.Start(psi)!;
        var outT = pr.StandardOutput.ReadToEndAsync();
        var errT = pr.StandardError.ReadToEndAsync();
        using var cts = new CancellationTokenSource(Math.Clamp(timeoutMs, 1000, 600_000));
        try { await pr.WaitForExitAsync(cts.Token); }
        catch (OperationCanceledException) { try { pr.Kill(true); } catch { } throw new TimeoutException("tempo esgotado"); }
        var o = await outT; var e = await errT;
        return new JsonObject
        {
            ["out"] = o.Length > 100_000 ? o[..100_000] : o,
            ["err"] = e.Length > 20_000 ? e[..20_000] : e,
            ["code"] = pr.ExitCode,
        };
    }
}

/// <summary>Garante que um caminho pedido pelo painel está dentro das pastas liberadas no app.</summary>
internal static class PathGuard
{
    public static string Check(string path, AccessConfig a, bool includeReceive)
    {
        if (string.IsNullOrWhiteSpace(path)) throw new ArgumentException("caminho vazio");
        string full;
        try { full = Path.GetFullPath(path); } catch { throw new ArgumentException("caminho inválido"); }
        if (full.StartsWith(@"\\", StringComparison.Ordinal)) throw Denied(); // rede/UNC/\\?\ nunca

        var roots = new List<string>();
        if (a.FilesMode == "all") return full;
        if (a.FilesMode == "folders") roots.AddRange(a.Folders);
        if (includeReceive && a.ReceiveFiles) roots.Add(a.ReceiveFolder ?? "");
        foreach (var root in roots.Where(r => r != ""))
        {
            var r = root.TrimEnd('\\');
            if (!full.Equals(r, StringComparison.OrdinalIgnoreCase) && !full.StartsWith(r + "\\", StringComparison.OrdinalIgnoreCase)) continue;
            // Nenhum trecho abaixo da pasta liberada pode ser junção/link (escaparia dela).
            for (var cur = full.TrimEnd('\\'); cur.Length > r.Length; cur = Path.GetDirectoryName(cur) ?? r)
            {
                try
                {
                    var attr = File.GetAttributes(cur);
                    if ((attr & FileAttributes.ReparsePoint) != 0) throw Denied();
                }
                catch (FileNotFoundException) { }
                catch (DirectoryNotFoundException) { }
            }
            return full;
        }
        throw Denied();
    }

    private static CommandDeniedException Denied() =>
        new("path_denied", "Esta pasta não foi liberada pelo usuário deste computador.");
}

/// <summary>Cliente HTTP do agente (vinculação, miniatura, atualização).</summary>
internal static class Http
{
    public static readonly HttpClient Client = new(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5) })
    {
        Timeout = TimeSpan.FromSeconds(60),
        DefaultRequestHeaders = { UserAgent = { new ProductInfoHeaderValue("NodeGateAgent", Paths.Version) } },
    };
}
