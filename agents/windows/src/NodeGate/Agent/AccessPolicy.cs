using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>
/// Decide, no serviço, se um pedido de acesso remoto entra: bloqueio, senha fixa, senha
/// variável, limite de tentativas erradas e (se configurado) confirmação na tela. Também
/// registra cada pedido no histórico e troca a senha variável depois de usada.
/// </summary>
internal static class AccessPolicy
{
    public sealed record Decision(string Status, bool Forward, bool Granted);

    private const int MaxFailures = 5;
    private static readonly TimeSpan FailureWindow = TimeSpan.FromMinutes(10), LockFor = TimeSpan.FromMinutes(10);

    private static readonly object Gate = new();
    private static readonly List<DateTime> Failures = [];
    private static DateTime _lockedUntil;
    private static string? _grantedSid;

    /// <summary>Sessão em andamento (ou aguardando confirmação) neste computador.</summary>
    public static string? CurrentSid { get; private set; }

    public static DateTime? LockedUntil { get { lock (Gate) return _lockedUntil > DateTime.UtcNow ? _lockedUntil : null; } }

    public static Decision Evaluate(string sid, string? name, string? email, string? password, string? otp)
    {
        lock (Gate)
        {
            var a = AccessConfig.Load();
            AccessHistory.Upsert(sid, e => { e.Name = name ?? e.Name; e.Email = email ?? e.Email; }, fresh: sid != _grantedSid);

            if (a.Blocked) return Set(sid, "blocked", "blocked", forward: false);

            // Reconexão da sessão já autorizada (o gateway pode oscilar): não pede de novo.
            if (sid == _grantedSid) { CurrentSid = sid; return new Decision("ok", true, true); }

            string? method = null;
            if (!string.IsNullOrEmpty(password))
            {
                if (LockedUntil != null) return Set(sid, "locked", "locked", forward: false);
                if (a.CheckFixed(password)) method = "senha fixa";
                else if (a.CheckVariable(password)) method = "senha variável";
                else
                {
                    var locked = RegisterFailure(a);
                    AccessHistory.Upsert(sid, e => e.Failures++);
                    Log.Warn($"senha de acesso incorreta (sessão {sid}, {name} {email})");
                    if (locked) return Set(sid, "locked", "locked", forward: false);
                }
            }
            else if (!string.IsNullOrEmpty(otp) && a.Consent)
            {
                // Código único mostrado na tela: quem confere é a sessão do usuário.
                CurrentSid = sid;
                return new Decision("prompt", true, false);
            }

            if (method == null && !a.RequiresPassword && !a.Consent) method = "livre";
            if (method != null)
            {
                _grantedSid = sid;
                CurrentSid = sid;
                AccessHistory.Upsert(sid, e => { e.Result = "ok"; e.Method = method; e.StartedAt ??= DateTime.UtcNow; e.EndedAt = null; });
                Log.Info($"acesso liberado ({method}) para {name} {email}");
                return new Decision("ok", true, true);
            }

            if (a.Consent) { CurrentSid = sid; AccessHistory.Upsert(sid, e => e.Result = "prompt"); return new Decision("prompt", true, false); }
            return Set(sid, "password", "password", forward: false);
        }
    }

    private static Decision Set(string sid, string result, string status, bool forward)
    {
        AccessHistory.Upsert(sid, e => { e.Result = result; if (!forward) e.EndedAt ??= DateTime.UtcNow; });
        return new Decision(status, forward, false);
    }

    /// <summary>Conta a falha; na quinta em 10 min trava as senhas por 10 min e troca a variável.</summary>
    private static bool RegisterFailure(AccessConfig a)
    {
        var now = DateTime.UtcNow;
        Failures.RemoveAll(t => now - t > FailureWindow);
        Failures.Add(now);
        if (Failures.Count < MaxFailures) return false;
        Failures.Clear();
        _lockedUntil = now + LockFor;
        Log.Warn($"{MaxFailures} senhas erradas: acesso por senha travado até {_lockedUntil:HH:mm:ss} UTC");
        if (a.VariableEnabled) { a.NewVariable(); a.Save(); }
        return true;
    }

    /// <summary>Desfecho da confirmação na tela (ok/denied), vindo da sessão do usuário.</summary>
    public static void OnScreenAuth(string sid, string status, string? method)
    {
        lock (Gate)
        {
            if (status == "ok")
            {
                _grantedSid = sid;
                CurrentSid = sid;
                AccessHistory.Upsert(sid, e => { e.Result = "ok"; if (method != null || e.Method == null) e.Method = method ?? e.Method ?? "confirmação"; e.StartedAt ??= DateTime.UtcNow; e.EndedAt = null; });
            }
            else if (status == "denied")
            {
                if (CurrentSid == sid) CurrentSid = null;
                AccessHistory.Upsert(sid, e => { e.Result = "denied"; e.EndedAt ??= DateTime.UtcNow; });
            }
        }
    }

    /// <summary>Sessão terminou (painel, tela do aparelho, app, bloqueio). Troca a senha variável se foi usada.</summary>
    public static void Ended(string? sid, string reason)
    {
        if (string.IsNullOrEmpty(sid)) return;
        lock (Gate)
        {
            if (CurrentSid == sid) CurrentSid = null;
            if (_grantedSid == sid) _grantedSid = null;
            var e = AccessHistory.Find(sid);
            if (e == null || e.EndedAt != null) return;
            AccessHistory.Upsert(sid, x => { x.EndedAt = DateTime.UtcNow; x.EndReason = reason; if (x.Result == "prompt" || x.Result == "pending") x.Result = "denied"; });
            if (e.Result == "ok")
            {
                var a = AccessConfig.Load();
                if (a.VariableEnabled && a.VariableRotate) { a.NewVariable(); a.Save(); Log.Info("senha variável trocada após o acesso"); }
            }
        }
    }

    /// <summary>Esquece a autorização da sessão atual (bloqueio / senha trocada): a próxima reconexão pede de novo.</summary>
    public static void Revoke() { lock (Gate) _grantedSid = null; }

    public static void Unlock() { lock (Gate) { _lockedUntil = default; Failures.Clear(); } }

    // ───────────────────────── gerenciamento sem tela ─────────────────────────
    // Arquivos, programas e terminal também precisam de autorização: valem durante um acesso à
    // tela já liberado, ou com a senha de acesso digitada no painel — que libera aquela pessoa por
    // 15 minutos sem uso (fica no histórico e aparece no app como acesso em andamento).

    private sealed class Grant { public required string Sid; public required string Method; public DateTime Expires; }
    private static readonly Dictionary<string, Grant> Grants = new(StringComparer.OrdinalIgnoreCase);
    private static readonly TimeSpan GrantIdle = TimeSpan.FromMinutes(15);

    /// <summary>Libera (ou recusa com <see cref="CommandDeniedException"/>) um comando de gerenciamento.</summary>
    public static void AuthorizeManage(string what, string? name, string? email, string? password)
    {
        lock (Gate)
        {
            ExpireGrants();
            var a = AccessConfig.Load();
            if (a.Blocked) throw new CommandDeniedException("blocked", "O acesso a este computador está bloqueado pelo usuário no app NodeGate.");

            // Acesso à tela autorizado em andamento: vale também para arquivos/programas/terminal.
            if (_grantedSid != null && CurrentSid == _grantedSid)
            {
                AccessHistory.Upsert(_grantedSid, e => e.Detail = AddDetail(e.Detail, what));
                return;
            }

            var key = email ?? name ?? "";
            if (Grants.TryGetValue(key, out var g))
            {
                g.Expires = DateTime.UtcNow + GrantIdle;
                AccessHistory.Upsert(g.Sid, e => e.Detail = AddDetail(e.Detail, what));
                return;
            }

            string? method = null;
            if (!string.IsNullOrEmpty(password))
            {
                if (LockedUntil != null) throw new CommandDeniedException("locked", "Muitas senhas erradas: o acesso por senha está travado por alguns minutos neste computador.");
                if (a.CheckFixed(password)) method = "senha fixa";
                else if (a.CheckVariable(password)) method = "senha variável";
                else
                {
                    var locked = RegisterFailure(a);
                    var sid = NewSid();
                    AccessHistory.Upsert(sid, e => { e.Name = name; e.Email = email; e.Kind = "gerenciamento"; e.Detail = what; e.Result = locked ? "locked" : "password"; e.Failures = 1; e.EndedAt = DateTime.UtcNow; });
                    Log.Warn($"senha incorreta para {what} ({name} {email})");
                    if (locked) throw new CommandDeniedException("locked", "Muitas senhas erradas: o acesso por senha está travado por alguns minutos neste computador.");
                    throw new CommandDeniedException("bad_password", "Senha incorreta.");
                }
            }
            else if (!a.RequiresPassword && !a.Consent) method = "livre";

            if (method == null)
            {
                if (!a.RequiresPassword)
                    throw new CommandDeniedException("session_required", "Este computador libera só com confirmação na tela: abra o acesso à tela e peça para a pessoa aceitar.");
                throw new CommandDeniedException("auth_required", "Digite a senha de acesso deste computador (a fixa, ou a variável mostrada no app NodeGate).");
            }

            var nsid = NewSid();
            Grants[key] = new Grant { Sid = nsid, Method = method, Expires = DateTime.UtcNow + GrantIdle };
            AccessHistory.Upsert(nsid, e =>
            {
                e.Name = name; e.Email = email; e.Kind = "gerenciamento"; e.Detail = what;
                e.Result = "ok"; e.Method = method; e.StartedAt = DateTime.UtcNow;
            });
            Log.Info($"gerenciamento liberado ({method}) para {name} {email}: {what}");
        }
    }

    /// <summary>Gerenciamento em andamento mais recente (para o app mostrar "acessando agora").</summary>
    public static string? ActiveGrantSid
    {
        get
        {
            lock (Gate)
            {
                ExpireGrants();
                return Grants.Values.OrderByDescending(g => g.Expires).FirstOrDefault()?.Sid;
            }
        }
    }

    /// <summary>Encerra todos os gerenciamentos (Encerrar/Bloquear no app, senha trocada).</summary>
    public static void EndGrants(string reason)
    {
        lock (Gate)
        {
            foreach (var g in Grants.Values) Finish(g, reason);
            Grants.Clear();
        }
    }

    private static void ExpireGrants()
    {
        var now = DateTime.UtcNow;
        foreach (var (k, g) in Grants.Where(x => x.Value.Expires <= now).ToList())
        {
            Finish(g, "15 min sem uso");
            Grants.Remove(k);
        }
    }

    private static void Finish(Grant g, string reason)
    {
        AccessHistory.Upsert(g.Sid, e => { e.EndedAt ??= DateTime.UtcNow; e.EndReason ??= reason; });
        if (g.Method == "senha variável")
        {
            var a = AccessConfig.Load();
            if (a.VariableEnabled && a.VariableRotate) { a.NewVariable(); a.Save(); Log.Info("senha variável trocada após o gerenciamento"); }
        }
    }

    private static string NewSid() => "ger-" + Guid.NewGuid().ToString("N")[..16];

    private static string AddDetail(string? cur, string what)
    {
        var set = (cur ?? "").Split(", ", StringSplitOptions.RemoveEmptyEntries).ToList();
        if (!set.Contains(what)) set.Add(what);
        return string.Join(", ", set);
    }
}

/// <summary>Comando recusado pelo computador; <see cref="Code"/> vai ao painel para ele reagir (pedir senha etc.).</summary>
internal sealed class CommandDeniedException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
