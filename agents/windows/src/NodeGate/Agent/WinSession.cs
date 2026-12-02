using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>Sessões do Windows: qual está na frente e como lançar processos nela.</summary>
internal static class WinSession
{
    /// <summary>
    /// Sessão que o técnico deve ver: a do console (monitor físico) quando ativa; senão uma
    /// sessão RDP ativa; senão o console mesmo (tela de login).
    /// </summary>
    public static uint Target()
    {
        uint console = Native.WTSGetActiveConsoleSessionId();
        uint? rdp = null;
        if (Native.WTSEnumerateSessions(IntPtr.Zero, 0, 1, out var p, out int n))
        {
            try
            {
                int sz = Marshal.SizeOf<Native.WTS_SESSION_INFO>();
                for (int i = 0; i < n; i++)
                {
                    var s = Marshal.PtrToStructure<Native.WTS_SESSION_INFO>(p + i * sz);
                    if (s.SessionId == 0 || s.State != Native.WTS_CONNECTSTATE_CLASS.Active) continue;
                    if (s.SessionId == console) return console;
                    rdp ??= s.SessionId;
                }
            }
            finally { Native.WTSFreeMemory(p); }
        }
        return rdp ?? console;
    }

    /// <summary>
    /// Lança <paramref name="args"/> como SYSTEM dentro da sessão <paramref name="session"/>
    /// (token do próprio serviço com o SessionId trocado — precisa de SeTcbPrivilege).
    /// </summary>
    public static int StartSystemInSession(uint session, string exe, string args)
    {
        if (!Native.OpenProcessToken(Native.GetCurrentProcess(), Native.TOKEN_ALL_ACCESS, out var self)) throw new Win32Exception();
        try
        {
            if (!Native.DuplicateTokenEx(self, Native.TOKEN_ALL_ACCESS, IntPtr.Zero, Native.SecurityImpersonation, Native.TokenPrimary, out var tok))
                throw new Win32Exception();
            try
            {
                uint s = session;
                if (!Native.SetTokenInformation(tok, Native.TokenSessionId, ref s, 4)) throw new Win32Exception();
                return Launch(tok, exe, args, IntPtr.Zero);
            }
            finally { Native.CloseHandle(tok); }
        }
        finally { Native.CloseHandle(self); }
    }

    /// <summary>Lança um programa como o USUÁRIO logado na sessão (abrir app pelo painel).</summary>
    public static int StartAsUser(uint session, string exe, string args)
    {
        if (!Native.WTSQueryUserToken(session, out var tok)) throw new InvalidOperationException("nenhum usuário logado nesta sessão");
        try
        {
            Native.CreateEnvironmentBlock(out var env, tok, false);
            try { return Launch(tok, exe, args, env, hidden: false); }
            finally { if (env != IntPtr.Zero) Native.DestroyEnvironmentBlock(env); }
        }
        finally { Native.CloseHandle(tok); }
    }

    private static int Launch(IntPtr token, string exe, string args, IntPtr env, bool hidden = true)
    {
        var si = new Native.STARTUPINFO { cb = Marshal.SizeOf<Native.STARTUPINFO>(), lpDesktop = "winsta0\\default" };
        var cmd = new StringBuilder($"\"{exe}\" {args}");
        uint flags = Native.NORMAL_PRIORITY_CLASS | (env != IntPtr.Zero ? Native.CREATE_UNICODE_ENVIRONMENT : 0) | (hidden ? Native.CREATE_NO_WINDOW : 0);
        if (!Native.CreateProcessAsUser(token, null, cmd, IntPtr.Zero, IntPtr.Zero, false, flags, env, Path.GetDirectoryName(exe), ref si, out var pi))
            throw new Win32Exception();
        Native.CloseHandle(pi.hThread);
        Native.CloseHandle(pi.hProcess);
        return (int)pi.dwProcessId;
    }

    /// <summary>Nome do mutex que o app da bandeja segura em cada sessão (Global\ para o serviço enxergar).</summary>
    public static string TrayMutex(uint session) => $@"Global\NodeGate.Tray.S{session}";

    /// <summary>Abre o app da bandeja na sessão ativa se houver usuário logado e ele ainda não estiver aberto.</summary>
    public static void EnsureTray()
    {
        try
        {
            if (Paths.DevMode || !File.Exists(Paths.InstalledExe)) return;
            uint s = Target();
            if (s == Native.INVALID_SESSION) return;
            if (System.Threading.Mutex.TryOpenExisting(TrayMutex(s), out var m)) { m.Dispose(); return; }
            StartAsUser(s, Paths.InstalledExe, "--tray");
            Log.Info($"app da bandeja aberto na sessão {s}");
        }
        catch (Exception e) { Log.Info("app da bandeja não aberto: " + e.Message); }
    }

    /// <summary>Caixa de mensagem na sessão do usuário, sem depender do ajudante.</summary>
    public static void Message(uint session, string title, string text, int seconds)
    {
        Native.WTSSendMessage(IntPtr.Zero, session, title, title.Length * 2, text, text.Length * 2,
            0x40 /*MB_ICONINFORMATION*/ | 0x40000 /*MB_TOPMOST*/ | 0x10000 /*MB_SETFOREGROUND*/, (uint)Math.Max(0, seconds), out _, false);
    }
}
