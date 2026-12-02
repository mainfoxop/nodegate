using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>
/// Canal local do serviço para o app da bandeja (pipe nomeado, uma linha JSON por pedido).
/// Só usuários deste computador (a rede é negada). Ações que <b>aumentam</b> a proteção
/// (bloquear, encerrar acesso, nova senha variável) qualquer usuário local faz; as que
/// <b>diminuem</b> (desbloquear, tirar senha, desvincular…) exigem administrador do Windows
/// ou a senha fixa atual.
/// </summary>
internal sealed class ControlServer(Func<AgentCore?> core) : IDisposable
{
    private readonly CancellationTokenSource _cts = new();

    public void Start() => _ = Task.Run(() => Loop(_cts.Token));

    public void Dispose() => _cts.Cancel();

    private async Task Loop(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            NamedPipeServerStream pipe;
            try { pipe = Create(); }
            catch (Exception e) { Log.Warn("canal de controle: " + e.Message); await Task.Delay(5000, ct).ContinueWith(_ => { }); continue; }
            try { await pipe.WaitForConnectionAsync(ct); }
            catch { pipe.Dispose(); if (ct.IsCancellationRequested) break; await Task.Delay(500).ContinueWith(_ => { }); continue; }
            _ = Task.Run(() => Serve(pipe));
        }
    }

    private static NamedPipeServerStream Create()
    {
        var sec = new PipeSecurity();
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null), PipeAccessRights.FullControl, AccessControlType.Deny));
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), PipeAccessRights.FullControl, AccessControlType.Allow));
        // Quem cria precisa poder abrir as próximas instâncias (no serviço é o próprio SYSTEM; no modo console, o usuário).
        using (var me = WindowsIdentity.GetCurrent())
            if (me.User != null) sec.AddAccessRule(new PipeAccessRule(me.User, PipeAccessRights.FullControl, AccessControlType.Allow));
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null), PipeAccessRights.FullControl, AccessControlType.Allow));
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.AuthenticatedUserSid, null), PipeAccessRights.ReadWrite | PipeAccessRights.Synchronize, AccessControlType.Allow));
        return NamedPipeServerStreamAcl.Create(Paths.ControlPipe, PipeDirection.InOut, NamedPipeServerStream.MaxAllowedServerInstances,
            PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 0, sec);
    }

    private void Serve(NamedPipeServerStream pipe)
    {
        using (pipe)
        {
            try
            {
                var reader = new StreamReader(pipe, new UTF8Encoding(false));
                var writer = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true };
                var readTask = reader.ReadLineAsync();
                if (!readTask.Wait(10_000)) return;
                var line = readTask.Result;
                if (line == null || line.Length > 16_384) return;

                bool admin = false;
                try
                {
                    pipe.RunAsClient(() =>
                    {
                        using var id = WindowsIdentity.GetCurrent();
                        admin = id.IsSystem || new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
                    });
                }
                catch { admin = false; }

                JsonObject resp;
                try
                {
                    var req = JsonNode.Parse(line)?.AsObject() ?? [];
                    resp = Handle((string?)req["op"] ?? "", req, admin);
                }
                catch (DeniedException e) { resp = new JsonObject { ["ok"] = false, ["error"] = e.Message, ["code"] = e.Code }; }
                catch (Exception e) { resp = new JsonObject { ["ok"] = false, ["error"] = e.Message }; }
                writer.WriteLine(resp.ToJsonString());
            }
            catch (Exception e) { Log.Warn("pedido no canal de controle: " + e.Message); }
        }
    }

    private sealed class DeniedException(string message, string code) : Exception(message) { public string Code { get; } = code; }

    private JsonObject Handle(string op, JsonObject r, bool admin)
    {
        var a = AccessConfig.Load();
        var c = core();

        // Diminui a proteção: administrador (UAC) ou a senha fixa atual.
        void Protected()
        {
            if (admin) return;
            var current = (string?)r["current"];
            if (a.HasFixed && !string.IsNullOrEmpty(current))
            {
                if (a.CheckFixed(current)) return;
                Thread.Sleep(1500); // freia tentativa e erro local
                throw new DeniedException("Senha fixa incorreta.", "bad_password");
            }
            throw new DeniedException("Esta alteração precisa de permissão de administrador.", "admin_required");
        }
        JsonObject Saved() { a.Save(); c?.AccessChanged(); return Ok(); }

        switch (op)
        {
            case "status": return Status(a, c, admin);
            case "history": return new JsonObject { ["ok"] = true, ["items"] = AccessHistory.ToJson(Math.Clamp((int?)r["limit"] ?? 100, 1, 200)) };

            // ───── aumentam a proteção: liberadas ─────
            case "end_session":
                c?.EndCurrent("encerrada no computador");
                return Ok();
            case "block":
                a.Blocked = true; a.Save();
                c?.EndCurrent("bloqueado no computador");
                c?.AccessChanged();
                Log.Info("acessos bloqueados no app");
                return Ok();
            case "variable_new":
                a.VariableEnabled = true; a.NewVariable();
                return Saved();
            case "variable_on":
                a.VariableEnabled = true; if (a.Variable == null) a.NewVariable();
                return Saved();
            case "consent_on": a.Consent = true; return Saved();
            case "rotate":
                a.VariableRotate = (bool?)r["value"] ?? true;
                return Saved();
            case "fixed_set":
            {
                var pw = (string?)r["password"] ?? "";
                if (pw.Length < 6) throw new ArgumentException("A senha fixa precisa de pelo menos 6 caracteres.");
                if (a.HasFixed) Protected(); // trocar a existente exige a atual (ou admin)
                a.SetFixed(pw);
                AccessPolicy.Revoke();
                AccessPolicy.EndGrants("senha fixa trocada");
                Log.Info("senha fixa definida no app");
                return Saved();
            }

            // ───── diminuem a proteção: admin ou senha fixa ─────
            case "unblock":
                Protected(); a.Blocked = false; AccessPolicy.Unlock();
                Log.Info("acessos desbloqueados no app");
                return Saved();
            case "fixed_remove": Protected(); a.SetFixed(null); return Saved();
            case "perms":
            {
                // Cópia para decidir antes de gravar: abrir mais o computador exige admin/senha fixa.
                var trial = AccessConfig.Load();
                var p = r["perms"]?.AsObject() ?? throw new ArgumentException("permissões ausentes");
                if (trial.ApplyPerms(p)) Protected();
                a.ApplyPerms(p);
                Log.Info("permissões alteradas no app: " + a.PermsJson().ToJsonString());
                return Saved();
            }
            case "variable_off": Protected(); a.VariableEnabled = false; return Saved();
            case "consent_off": Protected(); a.Consent = false; return Saved();
            case "unlock": Protected(); AccessPolicy.Unlock(); return Ok();
            case "clear_history": Protected(); AccessHistory.Clear(); return Ok();
            case "unpair":
                if (!admin) throw new DeniedException("Desvincular precisa de permissão de administrador.", "admin_required");
                Log.Info("desvinculado pelo app");
                c?.EndCurrent("computador desvinculado");
                AgentConfig.Delete(); // o serviço percebe e para de conectar
                return Ok();
            default: throw new ArgumentException("operação desconhecida: " + op);
        }
    }

    private static JsonObject Ok() => new() { ["ok"] = true };

    private static JsonObject Status(AccessConfig a, AgentCore? c, bool admin)
    {
        var cfg = AgentConfig.Load();
        var cur = (AccessPolicy.CurrentSid ?? AccessPolicy.ActiveGrantSid) is { } sid ? AccessHistory.Find(sid) : null;
        return new JsonObject
        {
            ["ok"] = true,
            ["admin"] = admin,
            ["version"] = Paths.Version,
            ["paired"] = cfg.Paired,
            ["name"] = cfg.Name,
            ["org"] = cfg.Org,
            ["deviceId"] = cfg.DeviceId,
            ["server"] = cfg.Server,
            ["connected"] = c?.Connected ?? false,
            ["error"] = c?.LastError,
            ["machine"] = Environment.MachineName,
            ["os"] = SystemInfo.OsVersion(),
            ["access"] = new JsonObject
            {
                ["fixed"] = a.HasFixed,
                ["variableEnabled"] = a.VariableEnabled,
                ["variable"] = a.VariableEnabled ? a.Variable : null,
                ["rotate"] = a.VariableRotate,
                ["consent"] = a.Consent,
                ["blocked"] = a.Blocked,
                ["lockedUntil"] = AccessPolicy.LockedUntil?.ToString("o"),
            },
            ["perms"] = a.PermsJson(),
            ["current"] = cur != null && cur.EndedAt == null ? cur.ToJson() : null,
            ["last"] = AccessHistory.ToJson(1).FirstOrDefault()?.DeepClone(),
        };
    }
}
