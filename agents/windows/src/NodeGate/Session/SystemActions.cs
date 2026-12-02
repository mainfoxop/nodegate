using System.Runtime.InteropServices;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>Ações que precisam rodar dentro da sessão do usuário (tela, volume).</summary>
internal static class SystemActions
{
    public static void ScreenOff() =>
        Native.SendMessageTimeout(Native.HWND_BROADCAST, Native.WM_SYSCOMMAND, Native.SC_MONITORPOWER, new IntPtr(2), 2, 2000, out _);

    /// <summary>Acorda o monitor com um movimento mínimo do mouse.</summary>
    public static void ScreenOn()
    {
        var size = Marshal.SizeOf<Native.INPUT>();
        foreach (var d in new[] { 1, -1 })
            Native.SendInput(1, [new Native.INPUT { type = Native.INPUT_MOUSE, u = new Native.InputUnion { mi = new Native.MOUSEINPUT { dx = d, dwFlags = Native.MOUSEEVENTF_MOVE } } }], size);
    }

    // ── Volume (Core Audio: IMMDeviceEnumerator → IAudioEndpointVolume) ──
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] private class MMDeviceEnumerator { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDeviceEnumerator
    {
        int NotImpl1();
        [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    }

    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IAudioEndpointVolume
    {
        int RegisterControlChangeNotify(IntPtr n);
        int UnregisterControlChangeNotify(IntPtr n);
        int GetChannelCount(out uint c);
        int SetMasterVolumeLevel(float db, ref Guid ctx);
        int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
        int GetMasterVolumeLevel(out float db);
        int GetMasterVolumeLevelScalar(out float level);
        int SetChannelVolumeLevel(uint ch, float db, ref Guid ctx);
        int SetChannelVolumeLevelScalar(uint ch, float level, ref Guid ctx);
        int GetChannelVolumeLevel(uint ch, out float db);
        int GetChannelVolumeLevelScalar(uint ch, out float level);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    }

    public static void SetVolume(int percent)
    {
        var en = (IMMDeviceEnumerator)new MMDeviceEnumerator();
        Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0 /*render*/, 1 /*multimedia*/, out var dev));
        var iid = typeof(IAudioEndpointVolume).GUID;
        Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 1 /*INPROC*/, IntPtr.Zero, out var o));
        var vol = (IAudioEndpointVolume)o;
        var ctx = Guid.Empty;
        vol.SetMute(percent <= 0, ref ctx);
        vol.SetMasterVolumeLevelScalar(Math.Clamp(percent, 0, 100) / 100f, ref ctx);
        Log.Info($"volume → {percent}%");
    }
}
