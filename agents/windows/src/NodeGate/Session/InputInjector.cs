using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.Session;

/// <summary>
/// Mouse e teclado do técnico → SendInput. Coordenadas chegam normalizadas (0..1) sobre o
/// monitor que está sendo transmitido. Teclas chegam como KeyboardEvent.code do navegador
/// e viram scancodes (independem do layout do teclado do computador remoto).
/// Roda numa thread própria que acompanha o desktop de entrada (UAC/login).
/// </summary>
internal sealed class InputInjector : IDisposable
{
    private readonly Func<MonitorInfo> _monitor;
    private readonly Action _requestSas;
    private readonly System.Collections.Concurrent.BlockingCollection<JsonObject> _queue = new(256);
    private readonly Thread _thread;
    private readonly InputDesktop _desk = new();
    private readonly HashSet<ushort> _down = [];

    public InputInjector(Func<MonitorInfo> monitor, Action requestSas)
    {
        _monitor = monitor;
        _requestSas = requestSas;
        _thread = new Thread(Loop) { IsBackground = true, Name = "ng-input" };
        _thread.Start();
    }

    public void Post(JsonObject cmd) => _queue.TryAdd(cmd);

    private void Loop()
    {
        var batch = new List<JsonObject>();
        var deskCheck = System.Diagnostics.Stopwatch.StartNew();
        bool first = true;
        foreach (var c in _queue.GetConsumingEnumerable())
        {
            // Pega tudo que já chegou: movimentos seguidos viram só o último (se a injeção atrasar,
            // o cursor pula para a posição atual em vez de repetir o caminho inteiro com atraso).
            batch.Clear();
            batch.Add(c);
            while (batch.Count < 256 && _queue.TryTake(out var more)) batch.Add(more);
            try
            {
                if (first || deskCheck.ElapsedMilliseconds > 100) { first = false; deskCheck.Restart(); _desk.Sync(); }
            }
            catch (Exception e) { Log.Warn("entrada: " + e.Message); }
            for (int i = 0; i < batch.Count; i++)
            {
                if (i + 1 < batch.Count && IsMove(batch[i]) && IsMove(batch[i + 1])) continue;
                try { Handle(batch[i]); }
                catch (Exception e) { Log.Warn("entrada: " + e.Message); }
            }
        }
    }

    private static bool IsMove(JsonObject c) => (string?)c["a"] == "mmove";

    private void Handle(JsonObject c)
    {
        string a = (string?)c["a"] ?? "";
        double X() => (double?)c["x"] ?? 0.5;
        double Y() => (double?)c["y"] ?? 0.5;
        switch (a)
        {
            case "mmove": Move(X(), Y()); break;
            case "mdown": Move(X(), Y()); Button((int?)c["b"] ?? 0, true); break;
            case "mup": Move(X(), Y()); Button((int?)c["b"] ?? 0, false); break;
            case "tap": Move(X(), Y()); Button(0, true); Button(0, false); break;
            case "long": Move(X(), Y()); Button(2, true); Button(2, false); break;
            case "wheel":
                Move(X(), Y());
                int dy = (int?)c["dy"] ?? 0, dx = (int?)c["dx"] ?? 0;
                if (dy != 0) Mouse(Native.MOUSEEVENTF_WHEEL, -dy * 120);
                if (dx != 0) Mouse(Native.MOUSEEVENTF_HWHEEL, dx * 120);
                break;
            case "swipe":
                Move((double?)c["x1"] ?? 0, (double?)c["y1"] ?? 0); Button(0, true);
                Move((double?)c["x2"] ?? 0, (double?)c["y2"] ?? 0); Button(0, false);
                break;
            case "kdown": Key((string?)c["code"] ?? "", (string?)c["key"] ?? "", true); break;
            case "kup": Key((string?)c["code"] ?? "", (string?)c["key"] ?? "", false); break;
            case "combo": Combo(c["keys"]?.AsArray().Select(k => (string?)k ?? "").ToArray() ?? []); break;
            case "text": TypeText((string?)c["v"] ?? ""); break;
            case "char": TypeText((string?)c["c"] ?? ""); break;
            case "enter": Tap("Enter"); break;
            case "del": Tap("Backspace"); break;
            case "key": NavKey((string?)c["k"] ?? ""); break;
            case "back": Tap("Escape"); break;
            case "home": Combo(["Meta"]); break;
            case "recents": Combo(["Alt", "Tab"]); break;
        }
    }

    /// <summary>Solta tudo que ficou pressionado (sessão caiu no meio de um Ctrl/Shift).</summary>
    public void ReleaseAll()
    {
        foreach (var sc in _down.ToArray()) SendScan(sc, false);
        _down.Clear();
    }

    // ───────────── Mouse ─────────────

    private void Move(double nx, double ny)
    {
        var m = _monitor();
        int px = m.Left + (int)Math.Round(Math.Clamp(nx, 0, 1) * (m.Width - 1));
        int py = m.Top + (int)Math.Round(Math.Clamp(ny, 0, 1) * (m.Height - 1));
        int vx = Native.GetSystemMetrics(Native.SM_XVIRTUALSCREEN), vy = Native.GetSystemMetrics(Native.SM_YVIRTUALSCREEN);
        int vw = Math.Max(2, Native.GetSystemMetrics(Native.SM_CXVIRTUALSCREEN)), vh = Math.Max(2, Native.GetSystemMetrics(Native.SM_CYVIRTUALSCREEN));
        int ax = (int)Math.Round((px - vx) * 65535.0 / (vw - 1)), ay = (int)Math.Round((py - vy) * 65535.0 / (vh - 1));
        Send(new Native.INPUT
        {
            type = Native.INPUT_MOUSE,
            u = new Native.InputUnion { mi = new Native.MOUSEINPUT { dx = ax, dy = ay, dwFlags = Native.MOUSEEVENTF_MOVE | Native.MOUSEEVENTF_ABSOLUTE | Native.MOUSEEVENTF_VIRTUALDESK } },
        });
    }

    private void Button(int b, bool down)
    {
        uint f = b switch
        {
            1 => down ? Native.MOUSEEVENTF_MIDDLEDOWN : Native.MOUSEEVENTF_MIDDLEUP,
            2 => down ? Native.MOUSEEVENTF_RIGHTDOWN : Native.MOUSEEVENTF_RIGHTUP,
            _ => down ? Native.MOUSEEVENTF_LEFTDOWN : Native.MOUSEEVENTF_LEFTUP,
        };
        Mouse(f, 0);
    }

    private static void Mouse(uint flags, int data) => Send(new Native.INPUT
    {
        type = Native.INPUT_MOUSE,
        u = new Native.InputUnion { mi = new Native.MOUSEINPUT { dwFlags = flags, mouseData = data } },
    });

    // ───────────── Teclado ─────────────

    private void Key(string code, string key, bool down)
    {
        if (Scan.TryGetValue(code, out var sc)) { SendScan(sc, down); if (down) _down.Add(sc); else _down.Remove(sc); return; }
        // Tecla sem scancode conhecido (teclados de outros idiomas): digita o caractere.
        if (down && key.Length == 1) TypeText(key);
    }

    private void SendScan(ushort sc, bool down)
    {
        uint f = Native.KEYEVENTF_SCANCODE | (down ? 0 : Native.KEYEVENTF_KEYUP);
        if ((sc & 0xE000) == 0xE000) f |= Native.KEYEVENTF_EXTENDEDKEY;
        Send(new Native.INPUT
        {
            type = Native.INPUT_KEYBOARD,
            u = new Native.InputUnion { ki = new Native.KEYBDINPUT { wScan = (ushort)(sc & 0xFF), dwFlags = f } },
        });
    }

    private void Tap(string code)
    {
        if (!Scan.TryGetValue(code, out var sc)) return;
        SendScan(sc, true); SendScan(sc, false);
    }

    private void NavKey(string k)
    {
        switch (k)
        {
            case "up": Tap("ArrowUp"); break;
            case "down": Tap("ArrowDown"); break;
            case "left": Tap("ArrowLeft"); break;
            case "right": Tap("ArrowRight"); break;
            case "ok": Tap("Enter"); break;
            case "back": Tap("Escape"); break;
            case "home": Combo(["Meta"]); break;
            case "recents": Combo(["Alt", "Tab"]); break;
            case "vol_up": Vk(0xAF); break;
            case "vol_down": Vk(0xAE); break;
            case "mute": Vk(0xAD); break;
            case "play_pause": Vk(0xB3); break;
        }
    }

    private static void Vk(ushort vk)
    {
        foreach (var up in new[] { false, true })
            Send(new Native.INPUT
            {
                type = Native.INPUT_KEYBOARD,
                u = new Native.InputUnion { ki = new Native.KEYBDINPUT { wVk = vk, dwFlags = up ? Native.KEYEVENTF_KEYUP : 0 } },
            });
    }

    /// <summary>Atalhos do painel. Ctrl+Alt+Del e Win+L não passam por SendInput: têm caminho próprio.</summary>
    private void Combo(string[] keys)
    {
        var set = keys.Select(k => k.ToLowerInvariant()).ToHashSet();
        if (set.SetEquals(["control", "alt", "delete"])) { _requestSas(); return; }
        if (set.SetEquals(["meta", "l"])) { Native.LockWorkStation(); return; }
        var codes = keys.Select(ComboCode).Where(c => c != null && Scan.ContainsKey(c)).Select(c => Scan[c!]).ToList();
        foreach (var sc in codes) SendScan(sc, true);
        for (int i = codes.Count - 1; i >= 0; i--) SendScan(codes[i], false);
    }

    private static string? ComboCode(string k) => k.ToLowerInvariant() switch
    {
        "control" or "ctrl" => "ControlLeft",
        "alt" => "AltLeft",
        "shift" => "ShiftLeft",
        "meta" or "win" => "MetaLeft",
        "escape" or "esc" => "Escape",
        "tab" => "Tab",
        "delete" => "Delete",
        "enter" => "Enter",
        var s when s.Length == 1 && char.IsLetter(s[0]) => "Key" + char.ToUpperInvariant(s[0]),
        var s when s.Length == 1 && char.IsDigit(s[0]) => "Digit" + s,
        var s when s.StartsWith('f') && int.TryParse(s[1..], out _) => s.ToUpperInvariant(),
        _ => null,
    };

    /// <summary>Texto como Unicode (independe do layout do teclado remoto).</summary>
    private static void TypeText(string text)
    {
        foreach (var ch in text.Replace("\r\n", "\n"))
        {
            if (ch == '\n') { SendUnicodeVk(0x0D); continue; }
            foreach (var up in new[] { false, true })
                Send(new Native.INPUT
                {
                    type = Native.INPUT_KEYBOARD,
                    u = new Native.InputUnion { ki = new Native.KEYBDINPUT { wScan = ch, dwFlags = Native.KEYEVENTF_UNICODE | (up ? Native.KEYEVENTF_KEYUP : 0) } },
                });
        }
    }

    private static void SendUnicodeVk(ushort vk) => Vk(vk);

    private static void Send(Native.INPUT i) => Native.SendInput(1, [i], Marshal.SizeOf<Native.INPUT>());

    public void Dispose()
    {
        try { ReleaseAll(); } catch { }
        _queue.CompleteAdding();
    }

    /// <summary>KeyboardEvent.code → scancode Set 1 (0xE0xx = estendida).</summary>
    private static readonly Dictionary<string, ushort> Scan = new()
    {
        ["Escape"] = 0x01, ["Digit1"] = 0x02, ["Digit2"] = 0x03, ["Digit3"] = 0x04, ["Digit4"] = 0x05, ["Digit5"] = 0x06,
        ["Digit6"] = 0x07, ["Digit7"] = 0x08, ["Digit8"] = 0x09, ["Digit9"] = 0x0A, ["Digit0"] = 0x0B, ["Minus"] = 0x0C,
        ["Equal"] = 0x0D, ["Backspace"] = 0x0E, ["Tab"] = 0x0F, ["KeyQ"] = 0x10, ["KeyW"] = 0x11, ["KeyE"] = 0x12,
        ["KeyR"] = 0x13, ["KeyT"] = 0x14, ["KeyY"] = 0x15, ["KeyU"] = 0x16, ["KeyI"] = 0x17, ["KeyO"] = 0x18, ["KeyP"] = 0x19,
        ["BracketLeft"] = 0x1A, ["BracketRight"] = 0x1B, ["Enter"] = 0x1C, ["ControlLeft"] = 0x1D, ["KeyA"] = 0x1E,
        ["KeyS"] = 0x1F, ["KeyD"] = 0x20, ["KeyF"] = 0x21, ["KeyG"] = 0x22, ["KeyH"] = 0x23, ["KeyJ"] = 0x24, ["KeyK"] = 0x25,
        ["KeyL"] = 0x26, ["Semicolon"] = 0x27, ["Quote"] = 0x28, ["Backquote"] = 0x29, ["ShiftLeft"] = 0x2A,
        ["Backslash"] = 0x2B, ["KeyZ"] = 0x2C, ["KeyX"] = 0x2D, ["KeyC"] = 0x2E, ["KeyV"] = 0x2F, ["KeyB"] = 0x30,
        ["KeyN"] = 0x31, ["KeyM"] = 0x32, ["Comma"] = 0x33, ["Period"] = 0x34, ["Slash"] = 0x35, ["ShiftRight"] = 0x36,
        ["NumpadMultiply"] = 0x37, ["AltLeft"] = 0x38, ["Space"] = 0x39, ["CapsLock"] = 0x3A, ["F1"] = 0x3B, ["F2"] = 0x3C,
        ["F3"] = 0x3D, ["F4"] = 0x3E, ["F5"] = 0x3F, ["F6"] = 0x40, ["F7"] = 0x41, ["F8"] = 0x42, ["F9"] = 0x43, ["F10"] = 0x44,
        ["NumLock"] = 0xE045, ["ScrollLock"] = 0x46, ["Numpad7"] = 0x47, ["Numpad8"] = 0x48, ["Numpad9"] = 0x49,
        ["NumpadSubtract"] = 0x4A, ["Numpad4"] = 0x4B, ["Numpad5"] = 0x4C, ["Numpad6"] = 0x4D, ["NumpadAdd"] = 0x4E,
        ["Numpad1"] = 0x4F, ["Numpad2"] = 0x50, ["Numpad3"] = 0x51, ["Numpad0"] = 0x52, ["NumpadDecimal"] = 0x53,
        ["IntlBackslash"] = 0x56, ["F11"] = 0x57, ["F12"] = 0x58, ["IntlRo"] = 0x73, ["NumpadComma"] = 0x7E,
        ["NumpadEnter"] = 0xE01C, ["ControlRight"] = 0xE01D, ["NumpadDivide"] = 0xE035, ["PrintScreen"] = 0xE037,
        ["AltRight"] = 0xE038, ["Home"] = 0xE047, ["ArrowUp"] = 0xE048, ["PageUp"] = 0xE049, ["ArrowLeft"] = 0xE04B,
        ["ArrowRight"] = 0xE04D, ["End"] = 0xE04F, ["ArrowDown"] = 0xE050, ["PageDown"] = 0xE051, ["Insert"] = 0xE052,
        ["Delete"] = 0xE053, ["MetaLeft"] = 0xE05B, ["MetaRight"] = 0xE05C, ["ContextMenu"] = 0xE05D, ["Pause"] = 0x45,
    };
}
