using System.Drawing;
using System.Drawing.Imaging;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Forma do cursor do Windows → PNG com transparência, para o painel desenhar o cursor localmente
/// (sem esperar o vídeo). O cursor é desenhado sobre fundo preto e sobre fundo branco: a diferença
/// dá o alfa. Pixels que invertem o fundo (cursor de texto "I") viram preto com contorno branco.
/// </summary>
internal static class CursorShape
{
    private const int Max = 128;

    public sealed record Shape(byte[] Png, int HotX, int HotY, int Width, int Height);

    public static unsafe Shape? Capture(IntPtr hCursor)
    {
        if (hCursor == IntPtr.Zero || !Native.GetIconInfo(hCursor, out var ii)) return null;
        if (ii.hbmMask != IntPtr.Zero) Native.DeleteObject(ii.hbmMask);
        if (ii.hbmColor != IntPtr.Zero) Native.DeleteObject(ii.hbmColor);

        using var black = new Dib(Max, Max);
        using var white = new Dib(Max, Max);
        black.Span.Clear();
        white.Span.Fill(0xFF);
        if (!Native.DrawIconEx(black.Dc, 0, 0, hCursor, 0, 0, 0, IntPtr.Zero, Native.DI_NORMAL)) return null;
        Native.DrawIconEx(white.Dc, 0, 0, hCursor, 0, 0, 0, IntPtr.Zero, Native.DI_NORMAL);
        Native.GdiFlush();

        // 0 = transparente, 1 = normal, 2 = inverte o fundo
        var kind = new byte[Max * Max];
        var argb = new uint[Max * Max];
        byte* pb = (byte*)black.Bits, pw = (byte*)white.Bits;
        int maxX = 0, maxY = 0;
        for (int i = 0; i < Max * Max; i++)
        {
            int o = i * 4;
            int db = pw[o] - pb[o], dg = pw[o + 1] - pb[o + 1], dr = pw[o + 2] - pb[o + 2];
            int diff = (db + dg + dr) / 3;
            if (diff < -64) { kind[i] = 2; argb[i] = 0xFF000000; }
            else
            {
                int a = Math.Clamp(255 - diff, 0, 255);
                if (a < 8) continue;
                kind[i] = 1;
                uint b = (uint)Math.Min(255, pb[o] * 255 / a), g = (uint)Math.Min(255, pb[o + 1] * 255 / a), r = (uint)Math.Min(255, pb[o + 2] * 255 / a);
                argb[i] = ((uint)a << 24) | (r << 16) | (g << 8) | b;
            }
            maxX = Math.Max(maxX, i % Max); maxY = Math.Max(maxY, i / Max);
        }
        // Contorno branco em volta dos pixels invertidos (aparece em fundo escuro e claro).
        for (int y = 0; y < Max; y++)
            for (int x = 0; x < Max; x++)
            {
                if (kind[y * Max + x] != 0) continue;
                bool near = false;
                for (int dy = -1; dy <= 1 && !near; dy++)
                    for (int dx = -1; dx <= 1 && !near; dx++)
                    {
                        int nx = x + dx, ny = y + dy;
                        near = nx >= 0 && ny >= 0 && nx < Max && ny < Max && kind[ny * Max + nx] == 2;
                    }
                if (near) { argb[y * Max + x] = 0xFFFFFFFF; maxX = Math.Max(maxX, x); maxY = Math.Max(maxY, y); }
            }

        int w = Math.Max(maxX, ii.xHotspot) + 1, h = Math.Max(maxY, ii.yHotspot) + 1;
        w = Math.Min(w, Max); h = Math.Min(h, Max);
        using var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        try
        {
            fixed (uint* src = argb)
                for (int y = 0; y < h; y++)
                    Buffer.MemoryCopy(src + y * Max, (byte*)data.Scan0 + y * data.Stride, w * 4, w * 4);
        }
        finally { bmp.UnlockBits(data); }
        using var ms = new MemoryStream();
        bmp.Save(ms, ImageFormat.Png);
        return new Shape(ms.ToArray(), ii.xHotspot, ii.yHotspot, w, h);
    }
}
