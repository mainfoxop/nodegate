using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>NodeGate.exe --diag-capture: testa DXGI e GDI em cada monitor (brilho médio, formato, tempo).</summary>
internal static class Diagnostics
{
    public static int Capture()
    {
        try { Native.SetProcessDpiAwarenessContext(Native.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); } catch { }
        foreach (var m in ScreenCapturer.Enumerate())
        {
            Log.Info($"monitor {m.Index}: {m.DeviceName} {m.Width}x{m.Height} @({m.Left},{m.Top}) primário={m.Primary} adaptador={m.Adapter}/{m.Output}");
            foreach (var gdi in new[] { false, true })
            {
                try
                {
                    var sw = System.Diagnostics.Stopwatch.StartNew();
                    using var cap = new ScreenCapturer(m, gdi);
                    int frames = 0;
                    for (int i = 0; i < 15; i++) if (cap.Grab(100) == CaptureResult.Changed) frames++;
                    Log.Info($"  {(cap.UsingGdi ? "GDI " : "DXGI")} formato={cap.FormatName} quadros={frames} brilho={cap.MeanLuma():F1} ({sw.ElapsedMilliseconds} ms)");
                }
                catch (Exception e) { Log.Warn($"  {(gdi ? "GDI" : "DXGI")} falhou: {e.Message}"); }
            }
        }
        DiagCursors();
        DiagEncode();
        return 0;
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern IntPtr LoadCursor(IntPtr inst, IntPtr id);

    /// <summary>Formas dos cursores padrão em PNG (logs\cursor-*.png), como o painel as recebe.</summary>
    private static void DiagCursors()
    {
        foreach (var (name, id) in new[] { ("seta", 32512), ("texto", 32513), ("espera", 32514), ("mao", 32649), ("redim", 32644) })
        {
            try
            {
                var shape = CursorShape.Capture(LoadCursor(IntPtr.Zero, id));
                if (shape == null) { Log.Warn($"cursor {name}: sem forma"); continue; }
                File.WriteAllBytes(Path.Combine(Paths.LogDir, $"cursor-{name}.png"), shape.Png);
                Log.Info($"cursor {name}: {shape.Width}x{shape.Height} ponta=({shape.HotX},{shape.HotY}) {shape.Png.Length} bytes");
            }
            catch (Exception e) { Log.Warn($"cursor {name}: {e.Message}"); }
        }
    }

    /// <summary>Tempo por quadro de escala + H.264 (o que limita a fluidez do vídeo).</summary>
    private static void DiagEncode()
    {
        try
        {
            var m = ScreenCapturer.Enumerate().First();
            using var cap = new ScreenCapturer(m);
            for (int i = 0; i < 5; i++) cap.Grab(100);
            using var scaler = new Scaler();
            foreach (var side in new[] { 1280, 1600, 1920 })
            {
                var (w, h) = Scaler.Target(m.Width, m.Height, side);
                using var enc = new H264Encoder(w, h, 2_500_000, 30);
                long tScale = 0, tEnc = 0; int bytes = 0;
                var sw = new System.Diagnostics.Stopwatch();
                for (int i = 0; i < 30; i++)
                {
                    sw.Restart(); var f = scaler.Scale(cap.Compose(), w, h); tScale += sw.ElapsedTicks;
                    sw.Restart(); enc.Encode(f, (nal, _) => bytes += nal.Length); tEnc += sw.ElapsedTicks;
                }
                double ms(long t) => t * 1000.0 / System.Diagnostics.Stopwatch.Frequency / 30;
                Log.Info($"H.264 {w}x{h}: escala {ms(tScale):F1} ms + codificação {ms(tEnc):F1} ms por quadro · {bytes / 30 / 1024} KB/quadro");
            }
        }
        catch (Exception e) { Log.Warn("diag H.264: " + e.Message); }
    }
}
