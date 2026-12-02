using System.Runtime.InteropServices;
using NodeGate.Common;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;

namespace NodeGate.Session;

internal sealed record MonitorInfo(int Index, string DeviceName, int Left, int Top, int Width, int Height, bool Primary, int Adapter, int Output);

/// <summary>Superfície GDI (DIB 32 bpp, de cima para baixo) com DC próprio.</summary>
internal sealed class Dib : IDisposable
{
    public readonly int Width, Height, Stride;
    public readonly IntPtr Bits, Dc;
    private readonly IntPtr _bmp, _old;

    public Dib(int w, int h)
    {
        Width = w; Height = h; Stride = w * 4;
        var bi = new Native.BITMAPINFOHEADER { biSize = Marshal.SizeOf<Native.BITMAPINFOHEADER>(), biWidth = w, biHeight = -h, biPlanes = 1, biBitCount = 32 };
        Dc = Native.CreateCompatibleDC(IntPtr.Zero);
        _bmp = Native.CreateDIBSection(Dc, ref bi, 0, out Bits, IntPtr.Zero, 0);
        if (_bmp == IntPtr.Zero) throw new InvalidOperationException("CreateDIBSection falhou");
        _old = Native.SelectObject(Dc, _bmp);
    }

    public unsafe Span<byte> Span => new((void*)Bits, Stride * Height);

    public void Dispose()
    {
        Native.SelectObject(Dc, _old);
        Native.DeleteObject(_bmp);
        Native.DeleteDC(Dc);
    }
}

/// <summary>
/// Captura de UM monitor. DXGI Desktop Duplication (rápido, só quando a tela muda) com
/// reserva em GDI BitBlt (VM sem GPU, sessão RDP, drivers antigos). O cursor não vem na
/// duplicação: é desenhado por cima com DrawIconEx.
/// </summary>
internal sealed class ScreenCapturer : IDisposable
{
    public readonly MonitorInfo Monitor;
    public bool UsingGdi { get; private set; }
    /// <summary>false = o painel desenha o cursor (mexer o mouse não gera quadro de vídeo).</summary>
    public bool DrawCursor = true;

    private readonly Dib _clean;   // tela sem cursor
    private readonly Dib _out;     // tela + cursor
    private byte[]? _prevGdi;

    private ID3D11Device? _device;
    private ID3D11DeviceContext? _ctx;
    private IDXGIOutputDuplication? _dup;
    private ID3D11Texture2D? _staging;

    private Native.POINT _lastCursor;
    private IntPtr _lastCursorShape;
    private bool _lastCursorVisible;
    private bool _hasFrame;

    public ScreenCapturer(MonitorInfo m, bool forceGdi = false)
    {
        Monitor = m;
        _clean = new Dib(m.Width, m.Height);
        _out = new Dib(m.Width, m.Height);
        // A duplicação anterior do mesmo monitor às vezes demora a ser liberada: tenta de novo antes do GDI.
        if (forceGdi || !(InitDxgi() || RetryDxgi())) UsingGdi = true;
        Log.Info($"captura monitor {m.Index} {m.Width}x{m.Height} via {(UsingGdi ? "GDI" : "DXGI")}");
    }

    private bool RetryDxgi()
    {
        Thread.Sleep(200);
        return InitDxgi();
    }

    private bool InitDxgi()
    {
        try
        {
            using var factory = DXGI.CreateDXGIFactory1<IDXGIFactory1>();
            factory.EnumAdapters1((uint)Monitor.Adapter, out var adapter).CheckError();
            using (adapter)
            {
                D3D11.D3D11CreateDevice(adapter, DriverType.Unknown, DeviceCreationFlags.BgraSupport,
                    [FeatureLevel.Level_11_1, FeatureLevel.Level_11_0, FeatureLevel.Level_10_1, FeatureLevel.Level_10_0],
                    out _device, out _ctx).CheckError();
                adapter.EnumOutputs((uint)Monitor.Output, out var output).CheckError();
                using (output)
                using (var o1 = output.QueryInterface<IDXGIOutput1>())
                    _dup = o1.DuplicateOutput(_device);
            }
            var d = _dup.Description.ModeDescription;
            if (d.Width != Monitor.Width || d.Height != Monitor.Height)
            {
                Log.Warn($"DXGI {d.Width}x{d.Height} ≠ monitor {Monitor.Width}x{Monitor.Height} (rotação/escala) — usando GDI");
                DisposeDxgi();
                return false;
            }
            _staging = _device!.CreateTexture2D(new Texture2DDescription
            {
                Width = d.Width, Height = d.Height, MipLevels = 1, ArraySize = 1, Format = Format.B8G8R8A8_UNorm,
                SampleDescription = new SampleDescription(1, 0), Usage = ResourceUsage.Staging,
                CPUAccessFlags = CpuAccessFlags.Read, BindFlags = BindFlags.None,
            });
            return true;
        }
        catch (Exception e)
        {
            Log.Warn("DXGI indisponível: " + e.Message);
            DisposeDxgi();
            return false;
        }
    }

    private void DisposeDxgi()
    {
        _staging?.Dispose(); _staging = null;
        _dup?.Dispose(); _dup = null;
        _ctx?.Dispose(); _ctx = null;
        _device?.Dispose(); _device = null;
    }

    /// <summary>
    /// Espera até <paramref name="timeoutMs"/> por um quadro novo.
    /// Retorna: Changed (tela ou cursor mudou), Lost (precisa recriar o capturador).
    /// </summary>
    public CaptureResult Grab(int timeoutMs)
    {
        bool screen;
        if (UsingGdi)
        {
            screen = GrabGdi();
            if (!screen) Thread.Sleep(Math.Max(1, timeoutMs));
        }
        else
        {
            screen = GrabDxgi(timeoutMs, out var lost);
            if (lost) throw new CaptureLostException();
            // A duplicação só entrega quadro quando algo é desenhado: com a tela parada, o 1º
            // quadro pode vir vazio (preto). A imagem inicial vem do GDI.
            if (!_hasFrame && !screen) screen = GrabGdi();
        }
        bool cursor = CursorChanged() && DrawCursor;
        if (screen) _hasFrame = true;
        return _hasFrame && (screen || cursor) ? CaptureResult.Changed : CaptureResult.None;
    }

    private unsafe bool GrabDxgi(int timeoutMs, out bool lost)
    {
        lost = false;
        var r = _dup!.AcquireNextFrame((uint)timeoutMs, out var info, out var res);
        if (r == Vortice.DXGI.ResultCode.WaitTimeout) return false;
        if (r.Failure)
        {
            // ACCESS_LOST: troca de desktop (UAC/login), mudança de resolução, app em tela cheia.
            lost = true;
            return false;
        }
        try
        {
            if (info.LastPresentTime == 0) return false; // só o cursor mexeu (ou 1º quadro vazio)
            using var tex = res.QueryInterface<ID3D11Texture2D>();
            _ctx!.CopyResource(_staging!, tex);
            var map = _ctx.Map(_staging!, 0, MapMode.Read, Vortice.Direct3D11.MapFlags.None);
            try
            {
                int rowBytes = Monitor.Width * 4;
                byte* src = (byte*)map.DataPointer;
                byte* dst = (byte*)_clean.Bits;
                for (int y = 0; y < Monitor.Height; y++)
                    Buffer.MemoryCopy(src + (long)y * map.RowPitch, dst + (long)y * _clean.Stride, rowBytes, rowBytes);
            }
            finally { _ctx.Unmap(_staging!, 0); }
            return true;
        }
        finally
        {
            res.Dispose();
            _dup.ReleaseFrame();
        }
    }

    private bool GrabGdi()
    {
        var screen = Native.GetDC(IntPtr.Zero);
        if (screen == IntPtr.Zero) return false;
        try
        {
            Native.BitBlt(_clean.Dc, 0, 0, Monitor.Width, Monitor.Height, screen, Monitor.Left, Monitor.Top, Native.SRCCOPY | Native.CAPTUREBLT);
        }
        finally { Native.ReleaseDC(IntPtr.Zero, screen); }
        // GDI não diz se mudou: compara com o quadro anterior para não reenviar tela parada.
        var now = _clean.Span;
        if (_prevGdi != null && now.SequenceEqual(_prevGdi)) return false;
        _prevGdi ??= new byte[now.Length];
        now.CopyTo(_prevGdi);
        return true;
    }

    private bool CursorChanged()
    {
        var ci = new Native.CURSORINFO { cbSize = Marshal.SizeOf<Native.CURSORINFO>() };
        if (!Native.GetCursorInfo(ref ci)) return false;
        bool visible = (ci.flags & Native.CURSOR_SHOWING) != 0;
        bool changed = visible != _lastCursorVisible || ci.hCursor != _lastCursorShape ||
                       ci.ptScreenPos.X != _lastCursor.X || ci.ptScreenPos.Y != _lastCursor.Y;
        _lastCursor = ci.ptScreenPos; _lastCursorShape = ci.hCursor; _lastCursorVisible = visible;
        return changed;
    }

    /// <summary>Tela + cursor, pronta para codificar.</summary>
    public Dib Compose()
    {
        if (!DrawCursor) return _clean; // cursor fica no painel: sem cópia extra do quadro
        _clean.Span.CopyTo(_out.Span);
        if (DrawCursor && _lastCursorVisible && _lastCursorShape != IntPtr.Zero)
        {
            int x = _lastCursor.X - Monitor.Left, y = _lastCursor.Y - Monitor.Top;
            if (x >= -64 && y >= -64 && x < Monitor.Width + 64 && y < Monitor.Height + 64 &&
                Native.GetIconInfo(_lastCursorShape, out var ii))
            {
                Native.DrawIconEx(_out.Dc, x - ii.xHotspot, y - ii.yHotspot, _lastCursorShape, 0, 0, 0, IntPtr.Zero, Native.DI_NORMAL);
                if (ii.hbmMask != IntPtr.Zero) Native.DeleteObject(ii.hbmMask);
                if (ii.hbmColor != IntPtr.Zero) Native.DeleteObject(ii.hbmColor);
            }
        }
        return _out;
    }

    /// <summary>Brilho médio da tela capturada (0–255), para diagnóstico.</summary>
    public unsafe double MeanLuma()
    {
        byte* p = (byte*)_clean.Bits; long sum = 0; int n = 0;
        for (int y = 0; y < Monitor.Height; y += 8)
            for (int x = 0; x < Monitor.Width; x += 8) { byte* q = p + (long)y * _clean.Stride + x * 4; sum += (q[0] + q[1] * 2 + q[2]) / 4; n++; }
        return n == 0 ? 0 : (double)sum / n;
    }

    public string FormatName => _staging?.Description.Format.ToString() ?? "GDI";

    public void Dispose()
    {
        DisposeDxgi();
        _clean.Dispose();
        _out.Dispose();
    }

    // ───────────── Monitores ─────────────

    public static List<MonitorInfo> Enumerate()
    {
        var list = new List<MonitorInfo>();
        try
        {
            using var factory = DXGI.CreateDXGIFactory1<IDXGIFactory1>();
            for (uint a = 0; factory.EnumAdapters1(a, out var adapter).Success; a++)
            {
                using (adapter)
                {
                    for (uint o = 0; adapter.EnumOutputs(o, out var output).Success; o++)
                    {
                        using (output)
                        {
                            var d = output.Description;
                            if (!d.AttachedToDesktop) continue;
                            var r = d.DesktopCoordinates;
                            list.Add(new MonitorInfo(0, d.DeviceName, r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top,
                                r.Left == 0 && r.Top == 0, (int)a, (int)o));
                        }
                    }
                }
            }
        }
        catch (Exception e) { Log.Warn("enumerar DXGI: " + e.Message); }
        if (list.Count == 0)
        {
            // Sem DXGI (sessão RDP antiga, VM): monitores pelo GDI.
            foreach (var s in Screen.AllScreens)
                list.Add(new MonitorInfo(0, s.DeviceName, s.Bounds.Left, s.Bounds.Top, s.Bounds.Width, s.Bounds.Height, s.Primary, -1, -1));
        }
        // Primário primeiro, depois da esquerda para a direita.
        return list.OrderByDescending(m => m.Primary).ThenBy(m => m.Left).ThenBy(m => m.Top)
            .Select((m, i) => m with { Index = i }).ToList();
    }
}

internal enum CaptureResult { None, Changed }

internal sealed class CaptureLostException : Exception { }

/// <summary>
/// Reduz a imagem para o tamanho de envio: metades por média 2×2 enquanto couber e depois
/// bilinear, em paralelo. ~5× mais rápido que StretchBlt HALFTONE e o texto continua legível.
/// </summary>
internal sealed unsafe class Scaler : IDisposable
{
    private Dib? _dst;
    private readonly List<Dib> _halves = [];
    private int[] _x0 = [], _fx = [];

    public static (int w, int h) Target(int w, int h, int maxSide)
    {
        double s = Math.Min(1.0, maxSide / (double)Math.Max(w, h));
        int tw = (int)(w * s) & ~1, th = (int)(h * s) & ~1;
        return (Math.Max(2, tw), Math.Max(2, th));
    }

    public Dib Scale(Dib src, int tw, int th)
    {
        if (tw == src.Width && th == src.Height) return src;
        var cur = src;
        for (int level = 0; cur.Width / 2 >= tw && cur.Height / 2 >= th; level++)
        {
            int hw = cur.Width / 2, hh = cur.Height / 2;
            if (_halves.Count <= level) _halves.Add(new Dib(hw, hh));
            else if (_halves[level].Width != hw || _halves[level].Height != hh) { _halves[level].Dispose(); _halves[level] = new Dib(hw, hh); }
            Halve(cur, _halves[level]);
            cur = _halves[level];
        }
        if (cur.Width == tw && cur.Height == th) return cur;
        if (_dst == null || _dst.Width != tw || _dst.Height != th) { _dst?.Dispose(); _dst = new Dib(tw, th); }
        Bilinear(cur, _dst);
        return _dst;
    }

    private static void Halve(Dib s, Dib d)
    {
        var sp = s.Bits; var dp = d.Bits; int ss = s.Stride, ds = d.Stride, w = d.Width;
        Parallel.For(0, d.Height, y =>
        {
            byte* a = (byte*)sp + (long)y * 2 * ss, b = a + ss, o = (byte*)dp + (long)y * ds;
            for (int x = 0; x < w; x++, a += 8, b += 8, o += 4)
            {
                o[0] = (byte)((a[0] + a[4] + b[0] + b[4] + 2) >> 2);
                o[1] = (byte)((a[1] + a[5] + b[1] + b[5] + 2) >> 2);
                o[2] = (byte)((a[2] + a[6] + b[2] + b[6] + 2) >> 2);
                o[3] = 255;
            }
        });
    }

    private void Bilinear(Dib s, Dib d)
    {
        int sw = s.Width, sh = s.Height, dw = d.Width, dh = d.Height;
        if (_x0.Length != dw) { _x0 = new int[dw]; _fx = new int[dw]; }
        for (int x = 0; x < dw; x++)
        {
            double fx = Math.Clamp((x + 0.5) * sw / dw - 0.5, 0, sw - 1.001);
            _x0[x] = (int)fx; _fx[x] = (int)((fx - (int)fx) * 256);
        }
        var x0s = _x0; var fxs = _fx;
        var sp = s.Bits; var dp = d.Bits; int ss = s.Stride, ds = d.Stride;
        Parallel.For(0, dh, y =>
        {
            double fy = Math.Clamp((y + 0.5) * sh / dh - 0.5, 0, sh - 1.001);
            int y0 = (int)fy, wy = (int)((fy - y0) * 256), iy = 256 - wy;
            byte* r0 = (byte*)sp + (long)y0 * ss, r1 = r0 + ss, o = (byte*)dp + (long)y * ds;
            for (int x = 0; x < dw; x++, o += 4)
            {
                int wx = fxs[x], ix = 256 - wx;
                byte* p = r0 + x0s[x] * 4, q = r1 + x0s[x] * 4;
                for (int c = 0; c < 3; c++)
                {
                    int top = p[c] * ix + p[c + 4] * wx, bot = q[c] * ix + q[c + 4] * wx;
                    o[c] = (byte)((top * iy + bot * wy + 32768) >> 16);
                }
                o[3] = 255;
            }
        });
    }

    public void Dispose()
    {
        _dst?.Dispose();
        foreach (var h in _halves) h.Dispose();
        _halves.Clear();
    }
}
