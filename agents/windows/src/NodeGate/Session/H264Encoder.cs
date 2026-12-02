using System.Runtime.InteropServices;
using NodeGate.Common;
using Vortice.MediaFoundation;

namespace NodeGate.Session;

/// <summary>
/// H.264 Baseline pelo codificador do Windows (Media Foundation, MFT síncrono).
/// Entrada NV12 (convertida aqui a partir do BGRA da captura); saída Annex B.
/// Cada quadro-chave sai com SPS/PPS na frente — o visualizador lê o codec do SPS.
/// </summary>
internal sealed unsafe class H264Encoder : IDisposable
{
    // GUIDs (mfapi.h / codecapi.h)
    private static readonly Guid MFMediaType_Video = new("73646976-0000-0010-8000-00AA00389B71");
    private static readonly Guid MFVideoFormat_H264 = new("34363248-0000-0010-8000-00AA00389B71");
    private static readonly Guid MFVideoFormat_NV12 = new("3231564E-0000-0010-8000-00AA00389B71");
    private static readonly Guid MF_MT_MAJOR_TYPE = new("48eba18e-f8c9-4687-bf11-0a74c9f96a8f");
    private static readonly Guid MF_MT_SUBTYPE = new("f7e34c9a-42e8-4714-b74b-cb29d72c35e5");
    private static readonly Guid MF_MT_AVG_BITRATE = new("20332624-fb0d-4d9e-bd0d-cbf6786c102e");
    private static readonly Guid MF_MT_FRAME_SIZE = new("1652c33d-d6b2-4012-b834-72030849a37d");
    private static readonly Guid MF_MT_FRAME_RATE = new("c459a2e8-3d2c-4e44-b132-fee5156c7bb0");
    private static readonly Guid MF_MT_INTERLACE_MODE = new("e2724bb8-e676-4806-b4b2-a8d6efb44ccd");
    private static readonly Guid MF_MT_PIXEL_ASPECT_RATIO = new("c6376a1e-8d0a-4027-be45-6d9a0ad39bb6");
    private static readonly Guid MF_MT_MPEG2_PROFILE = new("ad76a80b-2d5c-4e0b-b375-64e520137036");
    private static readonly Guid MF_LOW_LATENCY = new("9c27891a-ed7a-40e1-88e8-b22727a024ee");
    private static readonly Guid CLSID_MSH264EncoderMFT = new("6ca50344-051a-4ded-9779-a43305165e35");
    private static readonly Guid IID_IMFTransform = new("bf94c121-5b05-4e6f-8000-ba598961414d");
    private static readonly Guid IID_ICodecAPI = new("901db4c7-31ce-41a2-85dc-8fa0bf41b8da");
    private static readonly Guid CODECAPI_AVEncCommonRateControlMode = new("1c0608e9-370c-4710-8a58-cb6181c42423");
    private static readonly Guid CODECAPI_AVEncCommonMeanBitRate = new("f7222374-2144-4815-b550-a37f8e12ee52");
    private static readonly Guid CODECAPI_AVEncMPVGOPSize = new("95f31b26-95a4-41aa-9303-246a7fc6eef1");
    private static readonly Guid CODECAPI_AVEncVideoForceKeyFrame = new("398c1b98-8353-475a-9ef2-8f265d260345");
    private static readonly Guid CODECAPI_AVLowLatencyMode = new("9c27891a-ed7a-40e1-88e8-b22727a024ee");
    private static readonly Guid CODECAPI_AVEncCommonQualityVsSpeed = new("98332df8-03cd-476b-89fa-3f9e442dec9f");

    private const int VT_UI4 = 19, VT_BOOL = 11;

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    private struct VARIANT
    {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public uint ulVal;
        [FieldOffset(8)] public short boolVal;
    }

    [DllImport("mfplat.dll")] private static extern int MFStartup(uint version, uint flags);
    [DllImport("ole32.dll")] private static extern int CoCreateInstance(in Guid clsid, IntPtr outer, uint ctx, in Guid iid, out IntPtr ppv);

    private static bool _mfStarted;

    public readonly int Width, Height;
    public int Bitrate { get; private set; }
    private readonly int _fps;
    private IMFTransform? _mft;
    private IntPtr _codecApi;
    private int _outBufSize;
    private long _frameIndex;
    private bool _forceKeyFallback;
    private byte[] _nv12 = [];

    public H264Encoder(int width, int height, int bitrate, int fps)
    {
        Width = width; Height = height; Bitrate = bitrate; _fps = Math.Clamp(fps, 5, 60);
        if (!_mfStarted) { Marshal.ThrowExceptionForHR(MFStartup(0x00020070, 0)); _mfStarted = true; }

        Marshal.ThrowExceptionForHR(CoCreateInstance(CLSID_MSH264EncoderMFT, IntPtr.Zero, 1, IID_IMFTransform, out var p));
        _mft = new IMFTransform(p);
        if (Marshal.QueryInterface(p, in IID_ICodecAPI, out _codecApi) != 0) _codecApi = IntPtr.Zero;

        // Antes dos tipos: baixa latência (sem fila de quadros), CBR, GOP longo (chave sob demanda).
        try { using var attrs = _mft.Attributes; attrs.Set(MF_LOW_LATENCY, 1u); } catch { }
        SetCodec(CODECAPI_AVLowLatencyMode, true);
        SetCodec(CODECAPI_AVEncCommonRateControlMode, 0u); // CBR
        SetCodec(CODECAPI_AVEncCommonQualityVsSpeed, 30u); // mais rápido
        SetCodec(CODECAPI_AVEncMPVGOPSize, (uint)(_fps * 10));

        using (var outType = MediaFactory.MFCreateMediaType())
        {
            outType.Set(MF_MT_MAJOR_TYPE, MFMediaType_Video);
            outType.Set(MF_MT_SUBTYPE, MFVideoFormat_H264);
            outType.Set(MF_MT_AVG_BITRATE, (uint)bitrate);
            outType.Set(MF_MT_FRAME_SIZE, Pack((uint)width, (uint)height));
            outType.Set(MF_MT_FRAME_RATE, Pack((uint)_fps, 1));
            outType.Set(MF_MT_PIXEL_ASPECT_RATIO, Pack(1, 1));
            outType.Set(MF_MT_INTERLACE_MODE, 2u); // progressivo
            outType.Set(MF_MT_MPEG2_PROFILE, 66u); // Baseline: decodificável em qualquer navegador
            _mft.SetOutputType(0, outType, 0);
        }
        using (var inType = MediaFactory.MFCreateMediaType())
        {
            inType.Set(MF_MT_MAJOR_TYPE, MFMediaType_Video);
            inType.Set(MF_MT_SUBTYPE, MFVideoFormat_NV12);
            inType.Set(MF_MT_FRAME_SIZE, Pack((uint)width, (uint)height));
            inType.Set(MF_MT_FRAME_RATE, Pack((uint)_fps, 1));
            inType.Set(MF_MT_PIXEL_ASPECT_RATIO, Pack(1, 1));
            inType.Set(MF_MT_INTERLACE_MODE, 2u);
            _mft.SetInputType(0, inType, 0);
        }
        SetCodec(CODECAPI_AVEncCommonMeanBitRate, (uint)bitrate);
        _outBufSize = Math.Max(_mft.GetOutputStreamInfo(0).Size, width * height * 2);
        _mft.ProcessMessage(TMessageType.MessageNotifyBeginStreaming, UIntPtr.Zero);
        _mft.ProcessMessage(TMessageType.MessageNotifyStartOfStream, UIntPtr.Zero);
        Log.Info($"H.264 {width}x{height} {bitrate / 1000} kbps {_fps} fps (codecapi={(_codecApi != IntPtr.Zero)})");
    }

    /// <summary>
    /// A 1ª criação do codificador carrega o Media Foundation (vários segundos com antivírus).
    /// Feita em segundo plano no início da sessão, o 1º quadro sai sem essa espera.
    /// </summary>
    public static void Warmup() => Task.Run(() =>
    {
        try { using var e = new H264Encoder(256, 144, 300_000, 30); }
        catch (Exception ex) { Log.Warn("pré-aquecimento H.264: " + ex.Message); }
    });

    private static ulong Pack(uint hi, uint lo) => ((ulong)hi << 32) | lo;

    private bool SetCodec(Guid key, uint value) => SetCodec(key, new VARIANT { vt = VT_UI4, ulVal = value });
    private bool SetCodec(Guid key, bool value) => SetCodec(key, new VARIANT { vt = VT_BOOL, boolVal = (short)(value ? -1 : 0) });

    private bool SetCodec(Guid key, VARIANT v)
    {
        if (_codecApi == IntPtr.Zero) return false;
        var vtbl = *(IntPtr**)_codecApi;
        // ICodecAPI::SetValue é o 10º método (IUnknown 3 + IsSupported, IsModifiable, GetParameterRange,
        // GetParameterValues, GetDefaultValue, GetValue, SetValue).
        var setValue = (delegate* unmanaged[Stdcall]<IntPtr, Guid*, VARIANT*, int>)vtbl[9];
        int hr = setValue(_codecApi, &key, &v);
        return hr == 0;
    }

    /// <summary>Próximo quadro sai como IDR (técnico entrou / perdeu pacote).</summary>
    public void ForceKeyFrame()
    {
        if (!SetCodec(CODECAPI_AVEncVideoForceKeyFrame, 1u)) _forceKeyFallback = true;
    }

    /// <summary>Muda a taxa ao vivo. false = este codificador não aceita: recriar.</summary>
    public bool SetBitrate(int bps)
    {
        if (bps == Bitrate) return true;
        if (!SetCodec(CODECAPI_AVEncCommonMeanBitRate, (uint)bps)) return false;
        Bitrate = bps;
        return true;
    }

    /// <summary>true quando o próximo Encode não consegue forçar chave e o chamador deve recriar.</summary>
    public bool NeedsRecreateForKey => _forceKeyFallback;

    /// <summary>Codifica um quadro BGRA (já no tamanho do codificador). Chama onNal(dados AnnexB, éChave).</summary>
    public void Encode(Dib frame, Action<byte[], bool> onNal)
    {
        if (frame.Width != Width || frame.Height != Height) throw new ArgumentException("tamanho do quadro");
        int ySize = Width * Height, size = ySize + ySize / 2;
        if (_nv12.Length != size) _nv12 = new byte[size];
        BgraToNv12((byte*)frame.Bits, frame.Stride, _nv12, Width, Height);

        using var buf = MediaFactory.MFCreateMemoryBuffer(size);
        buf.Lock(out var ptr, out _, out _);
        Marshal.Copy(_nv12, 0, ptr, size);
        buf.Unlock();
        buf.CurrentLength = size;
        using var sample = MediaFactory.MFCreateSample();
        sample.AddBuffer(buf);
        long dur = 10_000_000L / _fps;
        sample.SampleTime = _frameIndex * dur;
        sample.SampleDuration = dur;
        _frameIndex++;
        _mft!.ProcessInput(0, sample, 0);
        Drain(onNal);
    }

    private void Drain(Action<byte[], bool> onNal)
    {
        while (true)
        {
            using var outBuf = MediaFactory.MFCreateMemoryBuffer(_outBufSize);
            using var outSample = MediaFactory.MFCreateSample();
            outSample.AddBuffer(outBuf);
            var db = new OutputDataBuffer { StreamID = 0, Sample = outSample };
            var r = _mft!.ProcessOutput(ProcessOutputFlags.None, 1, ref db, out _);
            db.Events?.Dispose();
            if (r.Code == unchecked((int)0xC00D6D72)) return; // MF_E_TRANSFORM_NEED_MORE_INPUT
            if (r.Code == unchecked((int)0xC00D6D61)) // MF_E_TRANSFORM_STREAM_CHANGE: renegocia a saída
            {
                using var t = _mft.GetOutputAvailableType(0, 0);
                _mft.SetOutputType(0, t, 0);
                continue;
            }
            r.CheckError();
            outBuf.Lock(out var p, out _, out var len);
            var data = new byte[len];
            Marshal.Copy(p, data, 0, len);
            outBuf.Unlock();
            if (len > 0) onNal(data, IsKey(data));
        }
    }

    /// <summary>Há um NAL IDR (tipo 5) no pacote?</summary>
    private static bool IsKey(byte[] d)
    {
        for (int i = 0; i + 3 < d.Length; i++)
            if (d[i] == 0 && d[i + 1] == 0 && d[i + 2] == 1 && (d[i + 3] & 0x1f) == 5) return true;
        return false;
    }

    /// <summary>BGRA → NV12 (BT.601, faixa limitada), linhas em paralelo.</summary>
    private static void BgraToNv12(byte* src, int stride, byte[] dst, int w, int h)
    {
        fixed (byte* d = dst)
        {
            byte* yPlane = d, uvPlane = d + w * h;
            var yp = (IntPtr)yPlane; var uvp = (IntPtr)uvPlane; var sp = (IntPtr)src;
            Parallel.For(0, h / 2, row =>
            {
                byte* s0 = (byte*)sp + (long)(row * 2) * stride, s1 = s0 + stride;
                byte* y0 = (byte*)yp + (long)(row * 2) * w, y1 = y0 + w;
                byte* uv = (byte*)uvp + (long)row * w;
                for (int x = 0; x < w; x += 2)
                {
                    int b00 = s0[0], g00 = s0[1], r00 = s0[2], b01 = s0[4], g01 = s0[5], r01 = s0[6];
                    int b10 = s1[0], g10 = s1[1], r10 = s1[2], b11 = s1[4], g11 = s1[5], r11 = s1[6];
                    y0[0] = (byte)(((66 * r00 + 129 * g00 + 25 * b00 + 128) >> 8) + 16);
                    y0[1] = (byte)(((66 * r01 + 129 * g01 + 25 * b01 + 128) >> 8) + 16);
                    y1[0] = (byte)(((66 * r10 + 129 * g10 + 25 * b10 + 128) >> 8) + 16);
                    y1[1] = (byte)(((66 * r11 + 129 * g11 + 25 * b11 + 128) >> 8) + 16);
                    int r = (r00 + r01 + r10 + r11) >> 2, g = (g00 + g01 + g10 + g11) >> 2, b = (b00 + b01 + b10 + b11) >> 2;
                    uv[0] = (byte)(((-38 * r - 74 * g + 112 * b + 128) >> 8) + 128);
                    uv[1] = (byte)(((112 * r - 94 * g - 18 * b + 128) >> 8) + 128);
                    s0 += 8; s1 += 8; y0 += 2; y1 += 2; uv += 2;
                }
            });
        }
    }

    public void Dispose()
    {
        try { _mft?.ProcessMessage(TMessageType.MessageNotifyEndOfStream, UIntPtr.Zero); } catch { }
        _mft?.Dispose(); _mft = null;
        if (_codecApi != IntPtr.Zero) { Marshal.Release(_codecApi); _codecApi = IntPtr.Zero; }
    }
}
