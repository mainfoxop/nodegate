using System.Drawing.Drawing2D;

namespace NodeGate.UI;

/// <summary>Cores e componentes do app (mesma identidade do painel web).</summary>
internal static class Theme
{
    public static readonly Color Bg = ColorTranslator.FromHtml("#050A1A"), Side = ColorTranslator.FromHtml("#070E22"),
        Surface = ColorTranslator.FromHtml("#0B1430"), Raised = ColorTranslator.FromHtml("#101B3D"), Input = ColorTranslator.FromHtml("#070E24"),
        Line = ColorTranslator.FromHtml("#1C2A55"), Line2 = ColorTranslator.FromHtml("#26386D"),
        Fg = ColorTranslator.FromHtml("#E8EDFB"), Fg2 = ColorTranslator.FromHtml("#A9B4D6"), Fg3 = ColorTranslator.FromHtml("#6F7CA6"),
        Brand = ColorTranslator.FromHtml("#0A5CFF"), BrandHover = ColorTranslator.FromHtml("#2F7DFF"), Cyan = ColorTranslator.FromHtml("#00C8FF"),
        Ok = ColorTranslator.FromHtml("#22D39A"), Warn = ColorTranslator.FromHtml("#FFB547"), Err = ColorTranslator.FromHtml("#FF5470"),
        ErrBg = ColorTranslator.FromHtml("#2A0F1D"), WarnBg = ColorTranslator.FromHtml("#2A200C");

    public static Font F(float size, bool bold = false) => new("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular);
    public static Font Mono(float size) => new("Consolas", size, FontStyle.Bold);

    public static GraphicsPath Rounded(Rectangle r, int radius)
    {
        int d = radius * 2;
        var p = new GraphicsPath();
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    public enum Kind { Primary, Secondary, Danger, Ghost }

    public static Button Btn(string text, Kind kind, int x, int y, int w = 0, int h = 38)
    {
        var (back, fore, hover) = kind switch
        {
            Kind.Primary => (Brand, Color.White, BrandHover),
            Kind.Danger => (Err, Color.White, ColorTranslator.FromHtml("#FF7088")),
            Kind.Ghost => (Surface, Fg2, Raised),
            _ => (Raised, Fg, Line2),
        };
        var b = new Button
        {
            Text = text, FlatStyle = FlatStyle.Flat, BackColor = back, ForeColor = fore, Cursor = Cursors.Hand,
            Font = F(9.5f, true), Location = new Point(x, y), Height = h, UseVisualStyleBackColor = false,
        };
        b.Width = w > 0 ? w : TextRenderer.MeasureText(text, b.Font).Width + 36;
        b.FlatAppearance.BorderSize = kind == Kind.Ghost ? 1 : 0;
        b.FlatAppearance.BorderColor = Line2;
        b.FlatAppearance.MouseOverBackColor = hover;
        b.FlatAppearance.MouseDownBackColor = hover;
        return b;
    }

    public static Label Lbl(string text, float size, Color color, int x, int y, bool bold = false, int maxWidth = 0)
    {
        var l = new Label
        {
            Text = text, ForeColor = color, BackColor = Color.Transparent, AutoSize = true, Font = F(size, bold), Location = new Point(x, y),
        };
        if (maxWidth > 0) l.MaximumSize = new Size(maxWidth, 0);
        return l;
    }

    public static Label Caption(string text, int x, int y) => Lbl(text.ToUpperInvariant(), 8f, Fg3, x, y, true);

    public static CheckBox Check(string text, int x, int y, int width)
    {
        return new CheckBox
        {
            Text = text, ForeColor = Fg, BackColor = Color.Transparent, Font = F(9.5f), Location = new Point(x, y),
            AutoSize = false, Size = new Size(width, 26), FlatStyle = FlatStyle.Standard, Cursor = Cursors.Hand,
        };
    }

    /// <summary>Barra de título escura (Windows 10 20H1+ / 11).</summary>
    public static void DarkTitle(IntPtr hwnd)
    {
        try { int on = 1; DwmSetWindowAttribute(hwnd, 20, ref on, 4); } catch { }
    }

    [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    public static void Draw(Graphics g) { g.SmoothingMode = SmoothingMode.AntiAlias; g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit; }

    /// <summary>Marca do NodeGate (quadrado em degradê com "N").</summary>
    public static void PaintMark(Graphics g, Rectangle r)
    {
        Draw(g);
        using (var path = Rounded(r, r.Width / 4))
        using (var br = new LinearGradientBrush(r, Brand, Cyan, 45f))
            g.FillPath(br, path);
        using var f = new Font("Segoe UI", r.Height * 0.42f, FontStyle.Bold, GraphicsUnit.Pixel);
        TextRenderer.DrawText(g, "N", f, r, Color.White, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
    }
}

/// <summary>Cartão com borda arredondada.</summary>
internal class Card : Panel
{
    public Color Border { get; set; } = Theme.Line;

    public Card(int x, int y, int w, int h)
    {
        SetBounds(x, y, w, h);
        BackColor = Theme.Surface;
        DoubleBuffered = true;
        ResizeRedraw = true;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        Theme.Draw(e.Graphics);
        var r = ClientRectangle; r.Width -= 1; r.Height -= 1;
        using var p = Theme.Rounded(r, 12);
        using var pen = new Pen(Border);
        e.Graphics.DrawPath(pen, p);
    }

    protected override void OnParentBackColorChanged(EventArgs e) { base.OnParentBackColorChanged(e); Invalidate(); }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        // Cantos com a cor do fundo da página, miolo com a cor do cartão.
        e.Graphics.Clear(Parent?.BackColor ?? Theme.Bg);
        Theme.Draw(e.Graphics);
        var r = ClientRectangle; r.Width -= 1; r.Height -= 1;
        using var p = Theme.Rounded(r, 12);
        using var br = new SolidBrush(BackColor);
        e.Graphics.FillPath(br, p);
    }
}

/// <summary>Faixa de aviso no topo da página (bloqueado, travado, serviço parado…).</summary>
internal sealed class Banner : Card
{
    private readonly Label _title, _text;
    private readonly Button _action;
    private Action? _onAction;

    public Banner(int x, int y, int w) : base(x, y, w, 64)
    {
        _title = Theme.Lbl("", 10f, Theme.Fg, 18, 12, bold: true);
        _text = Theme.Lbl("", 9f, Theme.Fg2, 18, 34, maxWidth: w - 200);
        _action = Theme.Btn("", Theme.Kind.Secondary, w - 170, 13, 152, 38);
        _action.Click += (_, _) => _onAction?.Invoke();
        Controls.AddRange([_title, _text, _action]);
        Visible = false;
    }

    public void Show(string title, string text, Color tone, Color back, string? action = null, Action? onAction = null)
    {
        _title.Text = title; _title.ForeColor = tone;
        _text.Text = text;
        BackColor = back; Border = tone;
        _action.Visible = action != null; _action.Text = action ?? ""; _onAction = onAction;
        Visible = true;
        Invalidate();
    }
}
