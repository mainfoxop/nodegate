using System.Collections.Concurrent;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Área de transferência nos dois sentidos (só texto): o que o técnico cola vai para o
/// computador; o que alguém copia no computador vai para o painel. Thread STA própria.
/// </summary>
internal sealed class ClipboardSync : IDisposable
{
    private readonly Action<string> _onCopied;
    private readonly BlockingCollection<string> _toSet = new(16);
    private readonly Thread _thread;
    private volatile bool _stop;
    private uint _seq;
    private string? _lastSent, _lastSet;

    public ClipboardSync(Action<string> onCopied)
    {
        _onCopied = onCopied;
        _thread = new Thread(Loop) { IsBackground = true, Name = "ng-clipboard" };
        _thread.SetApartmentState(ApartmentState.STA);
        _thread.Start();
    }

    public void Set(string text) => _toSet.TryAdd(text);

    private void Loop()
    {
        _seq = Native.GetClipboardSequenceNumber();
        while (!_stop)
        {
            try
            {
                if (_toSet.TryTake(out var t, 700))
                {
                    _lastSet = t;
                    Clipboard.SetText(t);
                    _seq = Native.GetClipboardSequenceNumber();
                    continue;
                }
                var seq = Native.GetClipboardSequenceNumber();
                if (seq == _seq) continue;
                _seq = seq;
                if (!Clipboard.ContainsText()) continue;
                var text = Clipboard.GetText();
                if (text.Length == 0 || text.Length > 60_000 || text == _lastSent || text == _lastSet) continue;
                _lastSent = text;
                _onCopied(text);
            }
            catch (Exception e) { Log.Warn("clipboard: " + e.Message); Thread.Sleep(1000); }
        }
    }

    public void Dispose() { _stop = true; }
}
