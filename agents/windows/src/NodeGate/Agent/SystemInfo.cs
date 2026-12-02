using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text.Json.Nodes;
using Microsoft.Win32;
using NodeGate.Common;

namespace NodeGate.Agent;

/// <summary>Dados fixos (hello/vinculação) e telemetria periódica do computador.</summary>
internal static class SystemInfo
{
    /// <summary>Como este aparelho libera uma sessão (senha permanente e/ou confirmação na tela).</summary>
    public static JsonObject AccessInfo()
    {
        var a = AccessConfig.Load();
        return new JsonObject { ["password"] = a.RequiresPassword, ["consent"] = a.Consent, ["blocked"] = a.Blocked };
    }

    private static string Reg(string path, string name) =>
        Registry.GetValue(@"HKEY_LOCAL_MACHINE\" + path, name, null)?.ToString()?.Trim() ?? "";

    public static string OsVersion()
    {
        const string k = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
        var product = Reg(k, "ProductName");
        int.TryParse(Reg(k, "CurrentBuildNumber"), out var build);
        // O registro ainda diz "Windows 10" no Windows 11.
        if (build >= 22000) product = product.Replace("Windows 10", "Windows 11");
        var display = Reg(k, "DisplayVersion");
        return $"{product}{(display != "" ? " " + display : "")} (build {build}.{Reg(k, "UBR")})".Trim();
    }

    public static JsonObject Info(JsonObject? screen = null)
    {
        const string bios = @"HARDWARE\DESCRIPTION\System\BIOS";
        var o = new JsonObject
        {
            ["platform"] = "WINDOWS",
            ["manufacturer"] = Clean(Reg(bios, "SystemManufacturer")),
            ["model"] = Clean(Reg(bios, "SystemProductName")),
            ["osVersion"] = OsVersion(),
            ["agentVersion"] = Paths.Version,
            ["hostname"] = Environment.MachineName,
            ["root"] = true, // o terminal roda como SYSTEM
            ["a11y"] = true, // controle de mouse/teclado sempre disponível
            ["access"] = AccessInfo(),
            ["arch"] = Environment.Is64BitOperatingSystem ? "x64" : "x86",
            ["cpu"] = Reg(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString"),
            ["user"] = LoggedUser(),
        };
        if (screen != null) o["screen"] = screen;
        return o;
    }

    private static string Clean(string s) =>
        s is "" or "System manufacturer" or "System Product Name" or "To be filled by O.E.M." or "Default string" ? "" : s;

    private static string? LoggedUser()
    {
        try { return WtsUser(WinSession.Target()); }
        catch { return null; }
    }

    [System.Runtime.InteropServices.DllImport("wtsapi32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    private static extern bool WTSQuerySessionInformation(IntPtr server, uint session, int infoClass, out IntPtr buf, out int bytes);

    private static string? WtsUser(uint session)
    {
        if (!WTSQuerySessionInformation(IntPtr.Zero, session, 5 /*WTSUserName*/, out var p, out _)) return null;
        try { var s = System.Runtime.InteropServices.Marshal.PtrToStringUni(p); return string.IsNullOrEmpty(s) ? null : s; }
        finally { Native.WTSFreeMemory(p); }
    }

    // CPU% pela diferença de GetSystemTimes entre leituras.
    private static long _idle, _kernel, _user;

    private static double? CpuPct()
    {
        if (!Native.GetSystemTimes(out var idle, out var kernel, out var user)) return null;
        long di = idle - _idle, dk = kernel - _kernel, du = user - _user;
        bool first = _kernel == 0;
        _idle = idle; _kernel = kernel; _user = user;
        if (first || dk + du == 0) return null;
        return Math.Round(100.0 * (dk + du - di) / (dk + du), 1);
    }

    public static JsonObject Telemetry()
    {
        var t = new JsonObject();
        try
        {
            var m = new Native.MEMORYSTATUSEX { dwLength = (uint)System.Runtime.InteropServices.Marshal.SizeOf<Native.MEMORYSTATUSEX>() };
            if (Native.GlobalMemoryStatusEx(ref m)) { t["ramTotalMb"] = (long)(m.ullTotalPhys / 1048576); t["ramFreeMb"] = (long)(m.ullAvailPhys / 1048576); }
        }
        catch { }
        try
        {
            var d = new DriveInfo(Path.GetPathRoot(Environment.SystemDirectory) ?? "C:\\");
            t["storageTotalMb"] = d.TotalSize / 1048576; t["storageFreeMb"] = d.AvailableFreeSpace / 1048576;
        }
        catch { }
        if (CpuPct() is { } cpu) t["cpuPct"] = cpu;
        t["uptimeSec"] = Environment.TickCount64 / 1000;
        try
        {
            if (Native.GetSystemPowerStatus(out var ps) && ps.BatteryFlag != 128 && ps.BatteryFlag != 255 && ps.BatteryLifePercent <= 100)
                t["battery"] = new JsonObject { ["level"] = (int)ps.BatteryLifePercent, ["charging"] = ps.ACLineStatus == 1 };
        }
        catch { }
        try
        {
            var nic = NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback &&
                            n.GetIPProperties().GatewayAddresses.Count > 0)
                .OrderBy(n => n.NetworkInterfaceType == NetworkInterfaceType.Ethernet ? 0 : 1).FirstOrDefault();
            if (nic != null)
            {
                t["network"] = nic.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ? "wifi" : "cabo";
                var ip = nic.GetIPProperties().UnicastAddresses.FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork);
                if (ip != null) t["ipLocal"] = ip.Address.ToString();
            }
        }
        catch { }
        if (LoggedUser() is { } u) t["user"] = u;
        return t;
    }
}
