using System.Diagnostics;
using System.Text.Json.Nodes;
using NodeGate.Common;

namespace NodeGate.UI;

/// <summary>
/// Janela completa do NodeGate: senha variável, quem está acessando (encerrar/bloquear),
/// histórico de acessos, segurança (senha fixa/variável, confirmação, bloqueio) e dados
/// do computador (desvincular/desinstalar). Fechar esconde na bandeja.
/// </summary>
internal sealed class AppWindow : Form
{
    private const int SideW = 224, Pad = 32, ContentW = 940 - SideW - Pad * 2, Top0 = 100;

    private readonly TrayApp _app;
    private readonly Panel _content = new() { Dock = DockStyle.Fill, BackColor = Theme.Bg };
    private readonly Dictionary<string, (Label nav, Panel page)> _pages = [];
    private readonly Label _sideDot, _sideStatus;
    private readonly Banner _banner;
    private string _page = "";

    // Início
    private readonly Label _varText, _varHint, _curTitle, _curWho, _curEmail, _curSince, _acctOrg, _acctName;
    private readonly Button _varCopy, _varNew, _varOn, _curEnd, _curBlock, _pairBtn;
    private readonly Card _curCard;
    private readonly AvatarBox _avatar;

    // Acessos
    private readonly ListView _list;
    private string? _historyKey;

    // Segurança
    private readonly Label _blockText, _fixedText, _lockText;
    private readonly Button _blockBtn, _fixedBtn, _fixedRemove, _unlockBtn;
    private readonly LinkLabel _forgot;
    private readonly CheckBox _chkVariable, _chkRotate, _chkConsent;
    private bool _syncing;

    // Permissões
    private readonly RadioButton _rbFilesOff, _rbFilesFolders, _rbFilesAll;
    private readonly ListBox _folders;
    private readonly Button _folderAdd, _folderRemove;
    private readonly CheckBox _chkModify, _chkReceive, _chkPrograms, _chkTerminal, _chkThumb;
    private readonly Label _recvFolder;

    // Este computador
    private readonly Dictionary<string, Label> _info = [];

    public AppWindow(TrayApp app)
    {
        _app = app;
        Text = "NodeGate";
        try { Icon = Icon.ExtractAssociatedIcon(Paths.CurrentExe); } catch { }
        BackColor = Theme.Bg; ForeColor = Theme.Fg; Font = Theme.F(10f);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(940, 640);
        DoubleBuffered = true;

        // ───── barra lateral ─────
        var side = new Panel { Dock = DockStyle.Left, Width = SideW, BackColor = Theme.Side };
        side.Paint += (_, e) =>
        {
            Theme.PaintMark(e.Graphics, new Rectangle(24, 26, 40, 40));
            TextRenderer.DrawText(e.Graphics, "NodeGate", Theme.F(16f, true), new Point(72, 32), Theme.Fg);
            using var pen = new Pen(Theme.Line);
            e.Graphics.DrawLine(pen, side.Width - 1, 0, side.Width - 1, side.Height);
        };
        int ny = 100;
        foreach (var (key, label) in new[] { ("home", "Início"), ("history", "Acessos"), ("security", "Segurança"), ("perms", "Permissões"), ("device", "Este computador") })
        {
            var nav = new Label
            {
                Text = "    " + label, AutoSize = false, Size = new Size(SideW - 32, 40), Location = new Point(16, ny),
                ForeColor = Theme.Fg2, Font = Theme.F(10.5f), TextAlign = ContentAlignment.MiddleLeft, Cursor = Cursors.Hand, BackColor = Theme.Side,
            };
            nav.Click += (_, _) => Go(key);
            side.Controls.Add(nav);
            var page = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Bg, Visible = false, AutoScroll = true };
            _content.Controls.Add(page);
            _pages[key] = (nav, page);
            ny += 44;
        }
        _sideDot = Theme.Lbl("●", 10f, Theme.Fg3, 22, 570);
        _sideStatus = Theme.Lbl("Conectando…", 9f, Theme.Fg2, 42, 572, maxWidth: SideW - 52);
        side.Controls.AddRange([_sideDot, _sideStatus, Theme.Lbl("Versão " + Paths.Version, 8.5f, Theme.Fg3, 24, 604)]);

        Controls.Add(_content);
        Controls.Add(side);

        _banner = new Banner(Pad, 24, ContentW);

        // ───────────────────────── Início ─────────────────────────
        var home = _pages["home"].page;
        int y = 24;
        home.Controls.Add(Theme.Lbl("Início", 18f, Theme.Fg, Pad, y, true)); y += 40;
        home.Controls.Add(Theme.Lbl("Quem pode acessar este computador e quem está acessando agora.", 10f, Theme.Fg3, Pad, y));
        y = Top0;

        var varCard = new Card(Pad, y, ContentW, 150);
        varCard.Controls.Add(Theme.Caption("Senha variável", 22, 18));
        _varText = new Label { Text = "— — — —", AutoSize = true, ForeColor = Theme.Cyan, BackColor = Color.Transparent, Font = Theme.Mono(28f), Location = new Point(18, 40) };
        _varHint = Theme.Lbl("", 9f, Theme.Fg3, 22, 104, maxWidth: ContentW - 44);
        _varCopy = Theme.Btn("Copiar", Theme.Kind.Secondary, ContentW - 250, 46, 104);
        _varNew = Theme.Btn("Nova senha", Theme.Kind.Secondary, ContentW - 136, 46, 114);
        _varOn = Theme.Btn("Ligar senha variável", Theme.Kind.Primary, ContentW - 210, 46, 188);
        _varCopy.Click += (_, _) => _app.CopyVariable();
        _varNew.Click += async (_, _) => await _app.Do("variable_new", owner: this);
        _varOn.Click += async (_, _) => await _app.Do("variable_on", owner: this);
        varCard.Controls.AddRange([_varText, _varHint, _varCopy, _varNew, _varOn]);
        home.Controls.Add(varCard);
        y += 166;

        _curCard = new Card(Pad, y, ContentW, 150);
        _curCard.Controls.Add(Theme.Caption("Acesso agora", 22, 18));
        _avatar = new AvatarBox { Location = new Point(22, 48), Size = new Size(52, 52), Visible = false };
        _curTitle = Theme.Lbl("Ninguém está acessando este computador.", 11f, Theme.Fg, 22, 46, true, ContentW - 60);
        _curWho = Theme.Lbl("", 12f, Theme.Fg, 88, 46, true);
        _curEmail = Theme.Lbl("", 9.5f, Theme.Fg2, 88, 72);
        _curSince = Theme.Lbl("", 9f, Theme.Fg3, 22, 112, maxWidth: ContentW - 330);
        _curEnd = Theme.Btn("Encerrar acesso", Theme.Kind.Danger, ContentW - 320, 98, 150);
        _curBlock = Theme.Btn("Bloquear acessos", Theme.Kind.Secondary, ContentW - 160, 98, 140);
        _curEnd.Click += async (_, _) => await _app.Do("end_session", owner: this);
        _curBlock.Click += async (_, _) => await _app.ToggleBlock();
        _curCard.Controls.AddRange([_avatar, _curTitle, _curWho, _curEmail, _curSince, _curEnd, _curBlock]);
        home.Controls.Add(_curCard);
        y += 166;

        var acct = new Card(Pad, y, ContentW, 92);
        acct.Controls.Add(Theme.Caption("Conta NodeGate", 22, 18));
        _acctOrg = Theme.Lbl("", 11f, Theme.Fg, 22, 40, true);
        _acctName = Theme.Lbl("", 9.5f, Theme.Fg2, 22, 64);
        _pairBtn = Theme.Btn("Vincular este computador", Theme.Kind.Primary, ContentW - 230, 26, 208);
        _pairBtn.Click += (_, _) => _app.Pair();
        acct.Controls.AddRange([_acctOrg, _acctName, _pairBtn]);
        home.Controls.Add(acct);

        // ───────────────────────── Acessos ─────────────────────────
        var hist = _pages["history"].page;
        hist.Controls.Add(Theme.Lbl("Acessos", 18f, Theme.Fg, Pad, 24, true));
        hist.Controls.Add(Theme.Lbl("Todos os pedidos de acesso remoto a este computador: quem, quando, como entrou e o resultado.", 10f, Theme.Fg3, Pad, 64, maxWidth: ContentW));
        _list = new ListView
        {
            View = View.Details, FullRowSelect = true, HeaderStyle = ColumnHeaderStyle.Nonclickable, BorderStyle = BorderStyle.None,
            BackColor = Theme.Surface, ForeColor = Theme.Fg, Font = Theme.F(9.5f), Location = new Point(Pad, Top0), Size = new Size(ContentW, 430),
            OwnerDraw = true, MultiSelect = false,
        };
        foreach (var (h, w) in new[] { ("Quando", 92), ("Pessoa", 112), ("E-mail", 150), ("Resultado", 128), ("Como", 100), ("Duração", 60) })
            _list.Columns.Add(h, w);
        _list.DrawColumnHeader += (_, e) =>
        {
            using var bg = new SolidBrush(Theme.Raised);
            e.Graphics.FillRectangle(bg, e.Bounds);
            TextRenderer.DrawText(e.Graphics, e.Header?.Text, Theme.F(8.5f, true), Rectangle.Inflate(e.Bounds, -6, 0), Theme.Fg3, TextFormatFlags.VerticalCenter | TextFormatFlags.Left);
        };
        _list.DrawItem += (_, _) => { };
        _list.DrawSubItem += (_, e) =>
        {
            var sel = e.Item!.Selected;
            using var bg = new SolidBrush(sel ? Theme.Raised : Theme.Surface);
            e.Graphics.FillRectangle(bg, e.Bounds);
            var color = e.ColumnIndex == 3 ? (Color)(e.Item.Tag ?? Theme.Fg) : e.ColumnIndex == 0 || e.ColumnIndex >= 4 ? Theme.Fg2 : Theme.Fg;
            TextRenderer.DrawText(e.Graphics, e.SubItem!.Text, _list.Font, Rectangle.Inflate(e.Bounds, -6, 0), color,
                TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.SingleLine);
        };
        hist.Controls.Add(_list);
        var refresh = Theme.Btn("Atualizar", Theme.Kind.Secondary, Pad, 546, 120);
        var clear = Theme.Btn("Limpar histórico", Theme.Kind.Ghost, Pad + 132, 546, 150);
        refresh.Click += async (_, _) => { _historyKey = null; await LoadHistory(); };
        clear.Click += async (_, _) =>
        {
            if (MessageBox.Show(this, "Apagar todo o histórico de acessos deste computador?", "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
            if (await _app.Do("clear_history", owner: this)) { _historyKey = null; await LoadHistory(); }
        };
        hist.Controls.AddRange([refresh, clear]);

        // ───────────────────────── Segurança ─────────────────────────
        var sec = _pages["security"].page;
        sec.Controls.Add(Theme.Lbl("Segurança", 18f, Theme.Fg, Pad, 24, true));
        sec.Controls.Add(Theme.Lbl("Alterações que diminuem a proteção pedem a senha fixa ou um administrador do Windows.", 10f, Theme.Fg3, Pad, 64, maxWidth: ContentW));
        y = Top0;

        var cBlock = new Card(Pad, y, ContentW, 84);
        cBlock.Controls.Add(Theme.Caption("Bloqueio", 22, 16));
        _blockText = Theme.Lbl("", 9.5f, Theme.Fg2, 22, 38, maxWidth: ContentW - 270);
        _blockBtn = Theme.Btn("Bloquear todos os acessos", Theme.Kind.Danger, ContentW - 232, 23, 210);
        _blockBtn.Click += async (_, _) => await _app.ToggleBlock();
        cBlock.Controls.AddRange([_blockText, _blockBtn]);
        sec.Controls.Add(cBlock); y += 94;

        var cFixed = new Card(Pad, y, ContentW, 100);
        cFixed.Controls.Add(Theme.Caption("Senha fixa · acesso sem ninguém no computador", 22, 16));
        _fixedText = Theme.Lbl("", 9.5f, Theme.Fg2, 22, 38, maxWidth: ContentW - 320);
        _fixedBtn = Theme.Btn("Definir senha fixa", Theme.Kind.Primary, ContentW - 290, 23, 160);
        _fixedRemove = Theme.Btn("Remover", Theme.Kind.Ghost, ContentW - 118, 23, 96);
        _forgot = new LinkLabel { Text = "Esqueci a senha fixa", AutoSize = true, Location = new Point(ContentW - 290, 70), LinkColor = Theme.Fg3, ActiveLinkColor = Theme.Cyan, BackColor = Color.Transparent, Font = Theme.F(8.5f), LinkBehavior = LinkBehavior.HoverUnderline };
        _fixedBtn.Click += async (_, _) => { using var d = new FixedPasswordDialog(_app, _app.State.HasFixed); d.ShowDialog(this); await _app.Refresh(); };
        _fixedRemove.Click += async (_, _) =>
        {
            if (MessageBox.Show(this, "Remover a senha fixa? O acesso sem ninguém no computador deixa de funcionar com ela.", "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
                await _app.Do("fixed_remove", owner: this);
        };
        _forgot.LinkClicked += async (_, _) =>
        {
            if (MessageBox.Show(this, "Para remover a senha fixa esquecida é preciso confirmar como administrador do Windows. Depois você pode definir uma nova.", "NodeGate",
                    MessageBoxButtons.OKCancel, MessageBoxIcon.Information) == DialogResult.OK)
                await _app.RunElevated("fixed_remove");
        };
        cFixed.Controls.AddRange([_fixedText, _fixedBtn, _fixedRemove, _forgot]);
        sec.Controls.Add(cFixed); y += 110;

        var cVar = new Card(Pad, y, ContentW, 104);
        cVar.Controls.Add(Theme.Caption("Senha variável · para cada atendimento", 22, 16));
        _chkVariable = Theme.Check("Usar senha variável (aparece em Início; o técnico digita no painel)", 22, 38, ContentW - 220);
        _chkRotate = Theme.Check("Trocar a senha variável depois de cada acesso", 22, 66, ContentW - 220);
        var newVar = Theme.Btn("Gerar nova agora", Theme.Kind.Secondary, ContentW - 182, 33, 160);
        _chkVariable.CheckedChanged += async (_, _) => { if (!_syncing) await _app.Do(_chkVariable.Checked ? "variable_on" : "variable_off", owner: this); };
        _chkRotate.CheckedChanged += async (_, _) => { if (!_syncing) await _app.Do("rotate", new JsonObject { ["value"] = _chkRotate.Checked }, this); };
        newVar.Click += async (_, _) => await _app.Do("variable_new", owner: this);
        cVar.Controls.AddRange([_chkVariable, _chkRotate, newVar]);
        sec.Controls.Add(cVar); y += 114;

        var cConsent = new Card(Pad, y, ContentW, 88);
        cConsent.Controls.Add(Theme.Caption("Confirmação na tela", 22, 16));
        _chkConsent = Theme.Check("Sem senha, mostrar Aceitar/Recusar aqui antes de liberar o acesso", 22, 36, ContentW - 44);
        _chkConsent.CheckedChanged += async (_, _) => { if (!_syncing) await _app.Do(_chkConsent.Checked ? "consent_on" : "consent_off", owner: this); };
        cConsent.Controls.Add(_chkConsent);
        cConsent.Controls.Add(Theme.Lbl("O técnico também pode digitar o código de 6 dígitos mostrado no pedido.", 8.5f, Theme.Fg3, 42, 62));
        sec.Controls.Add(cConsent); y += 98;

        var cLock = new Card(Pad, y, ContentW, 84);
        cLock.Controls.Add(Theme.Caption("Proteção contra tentativas", 22, 16));
        _lockText = Theme.Lbl("Depois de 5 senhas erradas em 10 minutos, o acesso por senha trava por 10 minutos e a senha variável é trocada.", 9.5f, Theme.Fg2, 22, 38, maxWidth: ContentW - 190);
        _unlockBtn = Theme.Btn("Liberar agora", Theme.Kind.Secondary, ContentW - 152, 23, 130);
        _unlockBtn.Click += async (_, _) => await _app.Do("unlock", owner: this);
        cLock.Controls.AddRange([_lockText, _unlockBtn]);
        sec.Controls.Add(cLock); y += 94;
        sec.Controls.Add(new Panel { Location = new Point(0, y), Size = new Size(1, 16), BackColor = Theme.Bg }); // margem no fim da rolagem

        // ───────────────────────── Permissões ─────────────────────────
        var perm = _pages["perms"].page;
        perm.Controls.Add(Theme.Lbl("Permissões", 18f, Theme.Fg, Pad, 24, true));
        perm.Controls.Add(Theme.Lbl("O que o técnico pode fazer além de ver a tela. Mesmo liberado, só funciona com a senha de acesso ou durante um acesso autorizado.", 10f, Theme.Fg3, Pad, 58, maxWidth: ContentW));
        y = Top0 + 10;

        var cFiles = new Card(Pad, y, ContentW, 238);
        cFiles.Controls.Add(Theme.Caption("Arquivos do computador", 22, 16));
        _rbFilesOff = Radio("Não permitir", 22, 38, 150);
        _rbFilesFolders = Radio("Só as pastas escolhidas", 176, 38, 210);
        _rbFilesAll = Radio("Todo o computador", 392, 38, 200);
        foreach (var (rb, mode) in new[] { (_rbFilesOff, "off"), (_rbFilesFolders, "folders"), (_rbFilesAll, "all") })
            rb.CheckedChanged += async (_, _) => { if (!_syncing && rb.Checked) await SetPerms(new JsonObject { ["filesMode"] = mode }); };
        var holder = new Panel { BackColor = Theme.Input, Location = new Point(22, 72), Size = new Size(ContentW - 224, 112) };
        _folders = new ListBox { BorderStyle = BorderStyle.None, BackColor = Theme.Input, ForeColor = Theme.Fg, Font = Theme.F(9.5f), Location = new Point(8, 6), Size = new Size(ContentW - 240, 100), IntegralHeight = false };
        holder.Controls.Add(_folders);
        _folderAdd = Theme.Btn("Adicionar pasta…", Theme.Kind.Secondary, ContentW - 190, 72, 168);
        _folderRemove = Theme.Btn("Remover", Theme.Kind.Ghost, ContentW - 190, 118, 168);
        _folderAdd.Click += async (_, _) =>
        {
            using var dlg = new FolderBrowserDialog { Description = "Pasta que o técnico poderá ver", UseDescriptionForTitle = true, ShowNewFolderButton = false };
            if (dlg.ShowDialog(this) != DialogResult.OK) return;
            var list = CurrentFolders();
            if (!list.Contains(dlg.SelectedPath, StringComparer.OrdinalIgnoreCase)) list.Add(dlg.SelectedPath);
            await SetPerms(new JsonObject { ["filesMode"] = "folders", ["folders"] = new JsonArray(list.Select(f => (JsonNode)f).ToArray()) });
        };
        _folderRemove.Click += async (_, _) =>
        {
            if (_folders.SelectedItem is not string sel) return;
            var list = CurrentFolders().Where(f => !f.Equals(sel, StringComparison.OrdinalIgnoreCase)).ToList();
            await SetPerms(new JsonObject { ["folders"] = new JsonArray(list.Select(f => (JsonNode)f).ToArray()) });
        };
        _chkModify = Theme.Check("Permitir excluir arquivos nessas pastas", 22, 196, ContentW - 44);
        _chkModify.CheckedChanged += async (_, _) => { if (!_syncing) await SetPerms(new JsonObject { ["modifyFiles"] = _chkModify.Checked }); };
        cFiles.Controls.AddRange([_rbFilesOff, _rbFilesFolders, _rbFilesAll, holder, _folderAdd, _folderRemove, _chkModify]);
        perm.Controls.Add(cFiles); y += 248;

        var cRecv = new Card(Pad, y, ContentW, 104);
        cRecv.Controls.Add(Theme.Caption("Receber arquivos do técnico", 22, 16));
        _chkReceive = Theme.Check("Aceitar arquivos enviados durante o acesso", 22, 36, ContentW - 240);
        _recvFolder = Theme.Lbl("", 9f, Theme.Fg3, 42, 66, maxWidth: ContentW - 260);
        var recvChange = Theme.Btn("Alterar pasta…", Theme.Kind.Secondary, ContentW - 190, 22, 168, 32);
        var recvDefault = Theme.Btn("Usar Downloads", Theme.Kind.Ghost, ContentW - 190, 60, 168, 32);
        _chkReceive.CheckedChanged += async (_, _) => { if (!_syncing) await SetPerms(new JsonObject { ["receiveFiles"] = _chkReceive.Checked }); };
        recvChange.Click += async (_, _) =>
        {
            using var dlg = new FolderBrowserDialog { Description = "Onde salvar os arquivos enviados pelo técnico", UseDescriptionForTitle = true };
            if (dlg.ShowDialog(this) == DialogResult.OK) await SetPerms(new JsonObject { ["receiveFolder"] = dlg.SelectedPath, ["receiveFiles"] = true });
        };
        recvDefault.Click += async (_, _) => await SetPerms(new JsonObject { ["receiveFolder"] = null });
        cRecv.Controls.AddRange([_chkReceive, _recvFolder, recvChange, recvDefault]);
        perm.Controls.Add(cRecv); y += 114;

        var cProg = new Card(Pad, y, ContentW, 84);
        cProg.Controls.Add(Theme.Caption("Programas", 22, 16));
        _chkPrograms = Theme.Check("Permitir abrir, instalar, fechar e desinstalar programas", 22, 36, ContentW - 44);
        _chkPrograms.CheckedChanged += async (_, _) => { if (!_syncing) await SetPerms(new JsonObject { ["programs"] = _chkPrograms.Checked }); };
        cProg.Controls.Add(_chkPrograms);
        cProg.Controls.Add(Theme.Lbl("Inclui executar instaladores enviados ou guardados nas pastas liberadas.", 8.5f, Theme.Fg3, 42, 60));
        perm.Controls.Add(cProg); y += 94;

        var cTerm = new Card(Pad, y, ContentW, 84);
        cTerm.Controls.Add(Theme.Caption("Terminal", 22, 16));
        _chkTerminal = Theme.Check("Permitir o terminal (PowerShell)", 22, 36, ContentW - 44);
        _chkTerminal.CheckedChanged += async (_, _) =>
        {
            if (_syncing) return;
            if (_chkTerminal.Checked && MessageBox.Show(this, "O terminal dá controle total deste computador (como administrador do sistema). Libere só para quem você confia.\n\nLigar o terminal?",
                    "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) { await _app.Refresh(); return; }
            await SetPerms(new JsonObject { ["terminal"] = _chkTerminal.Checked });
        };
        cTerm.Controls.Add(_chkTerminal);
        cTerm.Controls.Add(Theme.Lbl("Controle total do computador. Ligue só para quem você confia.", 8.5f, Theme.Warn, 42, 60));
        perm.Controls.Add(cTerm); y += 94;

        var cThumb = new Card(Pad, y, ContentW, 84);
        cThumb.Controls.Add(Theme.Caption("Miniatura da tela", 22, 16));
        _chkThumb = Theme.Check("Mostrar no painel uma miniatura da tela (mesmo sem acesso aberto)", 22, 36, ContentW - 44);
        _chkThumb.CheckedChanged += async (_, _) => { if (!_syncing) await SetPerms(new JsonObject { ["thumbnail"] = _chkThumb.Checked }); };
        cThumb.Controls.Add(_chkThumb);
        cThumb.Controls.Add(Theme.Lbl("Desligue se a tela costuma ter informações sensíveis.", 8.5f, Theme.Fg3, 42, 60));
        perm.Controls.Add(cThumb); y += 94;
        perm.Controls.Add(new Panel { Location = new Point(0, y), Size = new Size(1, 16), BackColor = Theme.Bg });

        // ───────────────────────── Este computador ─────────────────────────
        var dev = _pages["device"].page;
        dev.Controls.Add(Theme.Lbl("Este computador", 18f, Theme.Fg, Pad, 24, true));
        dev.Controls.Add(Theme.Lbl("Informações do vínculo com o painel NodeGate.", 10f, Theme.Fg3, Pad, 64));
        var cInfo = new Card(Pad, Top0, ContentW, 330);
        int iy = 20;
        foreach (var (key, label) in new[] { ("name", "Nome no painel"), ("org", "Conta (empresa)"), ("status", "Conexão"), ("machine", "Nome do Windows"),
                     ("os", "Sistema"), ("version", "Versão do NodeGate"), ("deviceId", "ID do aparelho"), ("server", "Servidor") })
        {
            cInfo.Controls.Add(Theme.Lbl(label, 9.5f, Theme.Fg3, 22, iy));
            var v = Theme.Lbl("—", 9.5f, Theme.Fg, 200, iy, maxWidth: ContentW - 220);
            cInfo.Controls.Add(v);
            _info[key] = v;
            iy += 38;
        }
        dev.Controls.Add(cInfo);
        var openPanel = Theme.Btn("Abrir o painel NodeGate", Theme.Kind.Primary, Pad, 452, 210);
        var unpair = Theme.Btn("Desvincular", Theme.Kind.Secondary, Pad + 222, 452, 130);
        var uninstall = Theme.Btn("Desinstalar o NodeGate", Theme.Kind.Danger, Pad + 364, 452, 200);
        openPanel.Click += (_, _) => OpenUrl(((_app.State.Str("server") ?? Paths.DefaultServer).Replace("://app.", "://")).TrimEnd('/') + "/painel/aparelhos");
        unpair.Click += async (_, _) =>
        {
            if (MessageBox.Show(this, "Desvincular este computador? Ele sai do painel e ninguém mais acessa até ser vinculado de novo. Precisa de administrador.",
                    "NodeGate", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
                await _app.RunElevated("unpair");
        };
        uninstall.Click += (_, _) => _app.Uninstall();
        dev.Controls.AddRange([openPanel, unpair, uninstall]);
        dev.Controls.Add(Theme.Lbl("Desinstalar remove o serviço, o ícone e todos os dados do NodeGate deste computador.", 8.5f, Theme.Fg3, Pad, 502, maxWidth: ContentW));

        // Posição original de cada bloco, para o aviso do topo poder empurrá-los.
        foreach (var (_, page) in _pages.Values)
            foreach (Control c in page.Controls) c.Tag = c.Top;

        _app.StateChanged += OnState;
        FormClosed += (_, _) => _app.StateChanged -= OnState;
        VisibleChanged += (_, _) => { if (Visible) OnState(); };
        Go("home");
    }

    protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); Theme.DarkTitle(Handle); }

    // ───────────────────────── navegação ─────────────────────────

    public void Go(string key)
    {
        if (!_pages.ContainsKey(key)) return;
        _page = key;
        foreach (var (k, (nav, page)) in _pages)
        {
            bool on = k == key;
            page.Visible = on;
            nav.BackColor = on ? Theme.Raised : Theme.Side;
            nav.ForeColor = on ? Theme.Fg : Theme.Fg2;
            nav.Font = Theme.F(10.5f, on);
        }
        // O aviso acompanha a página aberta.
        _pages[key].page.AutoScrollPosition = Point.Empty;
        _banner.Parent = _pages[key].page;
        _banner.BringToFront();
        ActiveControl = null; // sem foco num controle lá embaixo, a página não rola sozinha
        Relayout();
        if (key == "history") _ = LoadHistory();
    }

    /// <summary>Com aviso visível, empurra o conteúdo da página para baixo.</summary>
    private void Relayout()
    {
        var page = _pages[_page].page;
        page.SuspendLayout();
        int scroll = page.AutoScrollPosition.Y; // negativo quando rolada: Top é relativo à rolagem
        _banner.Top = Top0 + scroll;
        int shift = _banner.Visible ? _banner.Height + 12 : 0;
        foreach (Control c in page.Controls)
            if (c != _banner && c.Tag is int orig && orig >= Top0) c.Top = orig + shift + scroll;
        page.ResumeLayout();
    }

    // ───────────────────────── estado ─────────────────────────

    private void OnState()
    {
        if (!Visible || IsDisposed) return;
        var s = _app.State;

        // barra lateral
        (_sideDot.ForeColor, _sideStatus.Text) = !s.ServiceUp ? (Theme.Err, "Serviço parado")
            : !s.Paired ? (Theme.Warn, "Não vinculado")
            : s.Blocked ? (Theme.Err, "Acessos bloqueados")
            : s.InSession ? (Theme.Warn, "Em acesso remoto")
            : s.Connected ? (Theme.Ok, "Conectado") : (Theme.Warn, "Sem conexão");

        // aviso do topo
        var locked = s.LockedUntil;
        if (!s.ServiceUp)
            _banner.Show("O serviço NodeGate não está rodando", "Sem ele, ninguém acessa e as configurações não podem ser lidas.", Theme.Err, Theme.ErrBg,
                "Iniciar serviço", async () => await _app.RunElevated("start_service"));
        else if (!s.Paired)
            _banner.Show("Computador não vinculado", "Vincule a uma conta NodeGate para que ele apareça no painel.", Theme.Warn, Theme.WarnBg, "Vincular", _app.Pair);
        else if (s.Blocked)
            _banner.Show("Acessos bloqueados", "Ninguém consegue acessar este computador, nem com senha.", Theme.Err, Theme.ErrBg,
                "Desbloquear", async () => await _app.Do("unblock", owner: this));
        else if (locked != null)
            _banner.Show("Acesso por senha travado", $"Muitas senhas erradas. Liberado automaticamente às {locked.Value.ToLocalTime():HH:mm}.", Theme.Warn, Theme.WarnBg,
                "Liberar agora", async () => await _app.Do("unlock", owner: this));
        else _banner.Visible = false;
        Relayout();

        // Início: senha variável
        bool varOn = s.VariableEnabled && s.Variable != null;
        _varText.Text = varOn ? Spaced(s.Variable!) : "Desligada";
        _varText.ForeColor = varOn ? (s.Blocked ? Theme.Fg3 : Theme.Cyan) : Theme.Fg3;
        _varText.Font = varOn ? Theme.Mono(28f) : Theme.F(20f, true);
        _varHint.Text = !s.ServiceUp ? "Indisponível com o serviço parado."
            : varOn ? $"O técnico digita esta senha no painel para acessar.{(s.Rotate ? " Ela muda depois de cada acesso." : "")}"
            : s.HasFixed ? "Só a senha fixa libera o acesso." : "Ligue para passar uma senha a cada atendimento.";
        _varCopy.Visible = _varNew.Visible = varOn;
        _varOn.Visible = s.ServiceUp && !varOn;

        // Início: acesso agora
        var cur = s.Current;
        bool active = s.InSession;
        bool waiting = cur != null && !active;
        _avatar.Visible = _curWho.Visible = _curEmail.Visible = active || waiting;
        _curTitle.Visible = !(active || waiting);
        _curEnd.Visible = active || waiting;
        _curCard.Border = active ? Theme.Warn : Theme.Line;
        _curCard.Invalidate();
        if (active || waiting)
        {
            _avatar.Initials = Initials(AgentState.Who(cur));
            _curWho.Text = AgentState.Who(cur);
            _curEmail.Text = (string?)cur!["email"] ?? "";
            var started = Parse((string?)cur["startedAt"]) ?? Parse((string?)cur["at"]);
            bool mgmt = (string?)cur["kind"] == "gerenciamento";
            _curSince.Text = active && mgmt
                ? $"Usando {(string?)cur["detail"] ?? "arquivos"} desde {started?.ToLocalTime():HH:mm} (sem ver a tela) · {Method((string?)cur["method"])}"
                : active
                ? $"Acessando desde {started?.ToLocalTime():HH:mm} ({Duration(started, null)}) · {Method((string?)cur["method"])}"
                : "Pedindo acesso — aguardando a confirmação na tela.";
            _curEnd.Text = active ? "Encerrar acesso" : "Recusar";
        }
        else
        {
            var last = s.Last;
            _curSince.Text = last == null ? "Nenhum acesso registrado ainda."
                : $"Último pedido: {AgentState.Who(last)}, {Parse((string?)last["at"])?.ToLocalTime():dd/MM HH:mm} — {Result((string?)last["result"]).text}";
        }
        _curBlock.Text = s.Blocked ? "Desbloquear" : "Bloquear acessos";
        _curBlock.Enabled = s.ServiceUp;

        // Início: conta
        _acctOrg.Text = s.Paired ? s.Str("org") ?? "—" : "Não vinculado";
        _acctName.Text = s.Paired ? $"Aparece no painel como \"{s.Str("name")}\"" : "Vincule com o código gerado em Aparelhos → Adicionar aparelho.";
        _pairBtn.Visible = s.ServiceUp && !s.Paired;

        // Segurança
        _syncing = true;
        try
        {
            _blockText.Text = s.Blocked ? "Bloqueado: nenhum acesso remoto entra, nem com senha fixa ou variável." : "Bloqueie para impedir qualquer acesso remoto até você desbloquear. Encerra o acesso em andamento.";
            _blockBtn.Text = s.Blocked ? "Desbloquear acessos" : "Bloquear todos os acessos";
            _blockBtn.BackColor = s.Blocked ? Theme.Raised : Theme.Err;
            _fixedText.Text = s.HasFixed ? "Definida. Quem tem acesso à conta no painel entra com ela, sem precisar de ninguém aqui." : "Não definida. Sem ela, o acesso depende da senha variável ou da sua confirmação.";
            _fixedBtn.Text = s.HasFixed ? "Alterar senha fixa" : "Definir senha fixa";
            _fixedRemove.Visible = _forgot.Visible = s.HasFixed;
            _chkVariable.Checked = s.VariableEnabled;
            _chkRotate.Checked = s.Rotate;
            _chkRotate.Enabled = s.VariableEnabled;
            _chkConsent.Checked = s.Consent;
            _unlockBtn.Visible = locked != null;
            _lockText.ForeColor = locked != null ? Theme.Warn : Theme.Fg2;
            foreach (var c in new Control[] { _blockBtn, _fixedBtn, _fixedRemove, _chkVariable, _chkRotate, _chkConsent }) c.Enabled = s.ServiceUp && (c != _chkRotate || s.VariableEnabled);
        }
        finally { _syncing = false; }

        // Permissões
        _syncing = true;
        try
        {
            var p = s.Perms;
            var mode = (string?)p["filesMode"] ?? "off";
            _rbFilesOff.Checked = mode == "off"; _rbFilesFolders.Checked = mode == "folders"; _rbFilesAll.Checked = mode == "all";
            var folders = (p["folders"] as JsonArray)?.Select(n => (string?)n ?? "").Where(f => f != "").ToArray() ?? [];
            if (!folders.SequenceEqual(_folders.Items.Cast<string>()))
            {
                _folders.BeginUpdate(); _folders.Items.Clear(); _folders.Items.AddRange(folders); _folders.EndUpdate();
            }
            _folders.Enabled = _folderAdd.Enabled = _folderRemove.Enabled = s.ServiceUp && mode != "all";
            _chkModify.Checked = (bool?)p["modifyFiles"] ?? false;
            _chkModify.Enabled = s.ServiceUp && mode != "off";
            _chkReceive.Checked = (bool?)p["receiveFiles"] ?? true;
            _recvFolder.Text = "Salvar em: " + ((string?)p["receiveFolder"] ?? "Downloads do usuário");
            _chkPrograms.Checked = (bool?)p["programs"] ?? false;
            _chkTerminal.Checked = (bool?)p["terminal"] ?? false;
            _chkThumb.Checked = (bool?)p["thumbnail"] ?? true;
            foreach (var c in new Control[] { _rbFilesOff, _rbFilesFolders, _rbFilesAll, _chkReceive, _chkPrograms, _chkTerminal, _chkThumb }) c.Enabled = s.ServiceUp;
        }
        finally { _syncing = false; }

        // Este computador
        _info["name"].Text = s.Str("name") ?? "—";
        _info["org"].Text = s.Str("org") ?? "—";
        _info["status"].Text = _sideStatus.Text + (s.ServiceUp && !s.Connected && s.Str("error") is { } err ? $" ({err})" : "");
        _info["machine"].Text = s.Str("machine") ?? Environment.MachineName;
        _info["os"].Text = s.Str("os") ?? Environment.OSVersion.VersionString;
        _info["version"].Text = s.Str("version") ?? Paths.Version;
        _info["deviceId"].Text = s.Str("deviceId") ?? "—";
        _info["server"].Text = s.Str("server") ?? "—";

        // Acessos: recarrega quando chega um pedido novo
        if (_page == "history") _ = LoadHistory();
    }

    private async Task LoadHistory()
    {
        var last = _app.State.Last;
        var key = last == null ? "" : $"{last["sid"]}|{last["result"]}|{last["endedAt"]}|{last["failures"]}";
        if (key == _historyKey) return;
        _historyKey = key;
        JsonArray items;
        try { items = (await Task.Run(() => ControlClient.Call("history", new JsonObject { ["limit"] = 200 })))["items"]?.AsArray() ?? []; }
        catch { return; }
        _list.BeginUpdate();
        _list.Items.Clear();
        foreach (var n in items)
        {
            var e = n!.AsObject();
            var at = Parse((string?)e["at"]);
            var (text, color) = Result((string?)e["result"]);
            if ((string?)e["kind"] == "gerenciamento" && (string?)e["result"] == "ok") text = $"Gerenciou ({(string?)e["detail"] ?? "arquivos"})";
            var fails = (int?)e["failures"] ?? 0;
            if (fails > 0) text += $" ({fails} erro{(fails > 1 ? "s" : "")})";
            var it = new ListViewItem([
                at?.ToLocalTime().ToString("dd/MM HH:mm") ?? "",
                AgentState.Who(e), (string?)e["email"] ?? "", text, Method((string?)e["method"]).Replace("senha ", ""),
                (string?)e["result"] == "ok" ? Duration(Parse((string?)e["startedAt"]), Parse((string?)e["endedAt"])) : "",
            ]) { Tag = color };
            _list.Items.Add(it);
        }
        if (items.Count == 0) _list.Items.Add(new ListViewItem(["", "Nenhum acesso registrado.", "", "", "", ""]) { Tag = Theme.Fg3 });
        _list.Columns[^1].Width = -2; // última coluna ocupa o resto (sem faixa clara no cabeçalho)
        _list.EndUpdate();
    }

    // ───────────────────────── util ─────────────────────────

    private Task<bool> SetPerms(JsonObject change) => _app.Do("perms", new JsonObject { ["perms"] = change }, this);

    private List<string> CurrentFolders() => _folders.Items.Cast<string>().ToList();

    private static RadioButton Radio(string text, int x, int y, int w) => new()
    {
        Text = text, ForeColor = Theme.Fg, BackColor = Color.Transparent, Font = Theme.F(9.5f), Location = new Point(x, y),
        AutoSize = false, Size = new Size(w, 26), Cursor = Cursors.Hand,
    };

    private static (string text, Color color) Result(string? r) => r switch
    {
        "ok" => ("Acessou", Theme.Ok),
        "prompt" => ("Aguardando confirmação", Theme.Warn),
        "password" => ("Pediu senha", Theme.Fg2),
        "denied" => ("Recusado", Theme.Err),
        "blocked" => ("Bloqueado", Theme.Err),
        "locked" => ("Travado (tentativas)", Theme.Err),
        _ => ("Pedido", Theme.Fg2),
    };

    private static string Method(string? m) => m switch { null or "" => "—", "livre" => "sem senha", _ => m };

    private static DateTime? Parse(string? s) => DateTime.TryParse(s, null, System.Globalization.DateTimeStyles.RoundtripKind, out var d) ? d : null;

    private static string Duration(DateTime? from, DateTime? to)
    {
        if (from == null) return "";
        var d = (to ?? DateTime.UtcNow) - from.Value;
        return d.TotalMinutes < 1 ? "<1 min" : d.TotalHours < 1 ? $"{(int)d.TotalMinutes} min" : $"{(int)d.TotalHours} h {d.Minutes:D2}";
    }

    private static string Spaced(string v) => v.Length == 8 ? $"{v[..4]} {v[4..]}" : v;

    private static string Initials(string name)
    {
        var parts = name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length == 0 ? "?" : parts.Length == 1 ? parts[0][..1].ToUpperInvariant() : (parts[0][..1] + parts[^1][..1]).ToUpperInvariant();
    }

    private static void OpenUrl(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    }

    /// <summary>Círculo com as iniciais de quem está acessando.</summary>
    private sealed class AvatarBox : Control
    {
        private string _initials = "";
        public string Initials { get => _initials; set { _initials = value; Invalidate(); } }

        public AvatarBox() { SetStyle(ControlStyles.SupportsTransparentBackColor | ControlStyles.OptimizedDoubleBuffer | ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint, true); BackColor = Color.Transparent; }

        protected override void OnPaint(PaintEventArgs e)
        {
            Theme.Draw(e.Graphics);
            var r = new Rectangle(0, 0, Width - 1, Height - 1);
            using var br = new System.Drawing.Drawing2D.LinearGradientBrush(r, Theme.Brand, Theme.Cyan, 45f);
            e.Graphics.FillEllipse(br, r);
            TextRenderer.DrawText(e.Graphics, _initials, Theme.F(13f, true), r, Color.White, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
        }
    }
}
