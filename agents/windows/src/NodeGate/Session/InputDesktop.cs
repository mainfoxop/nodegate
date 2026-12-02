using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Segue o "desktop de entrada" do Windows. Quando aparece o UAC ou a tela de login, o
/// Windows troca para o desktop seguro (Winlogon); a thread que captura/injeta precisa
/// trocar junto — só um processo SYSTEM na sessão consegue abrir esse desktop.
/// Chamar por thread (SetThreadDesktop vale para a thread atual).
/// </summary>
internal sealed class InputDesktop
{
    private string _current = "";

    public string Current => _current;

    /// <summary>Troca a thread atual para o desktop de entrada. true = mudou desde a última chamada.</summary>
    public bool Sync()
    {
        var desk = Native.OpenInputDesktop(0, false, Native.DESKTOP_ALL);
        if (desk == IntPtr.Zero) return false; // sem permissão (modo console) ou transição
        var name = Native.DesktopName(desk);
        if (name == _current) { Native.CloseDesktop(desk); return false; }
        if (!Native.SetThreadDesktop(desk))
        {
            Native.CloseDesktop(desk);
            return false;
        }
        // O handle anterior não é fechado: a thread pode ainda referenciá-lo e eles são poucos.
        if (_current != "") Log.Info($"desktop de entrada: {_current} → {name}");
        _current = name;
        return true;
    }
}
