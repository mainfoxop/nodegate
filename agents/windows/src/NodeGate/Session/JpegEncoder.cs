using System.Drawing;
using System.Drawing.Imaging;

namespace NodeGate.Session;

/// <summary>Reserva para navegador sem WebCodecs, e miniaturas do painel.</summary>
internal static class JpegEncoder
{
    private static readonly ImageCodecInfo Codec = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);

    public static byte[] Encode(Dib frame, int quality)
    {
        using var bmp = new Bitmap(frame.Width, frame.Height, frame.Stride, PixelFormat.Format32bppRgb, frame.Bits);
        using var ms = new MemoryStream(128 * 1024);
        using var ep = new EncoderParameters(1);
        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)Math.Clamp(quality, 10, 95));
        bmp.Save(ms, Codec, ep);
        return ms.ToArray();
    }
}
