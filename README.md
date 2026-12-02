<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/NodeGate-logo-claro.png">
    <img src="logo/NodeGate-logo.png" alt="NodeGate" width="360">
  </picture>
</p>

<h1 align="center">NodeGate</h1>

<p align="center">
  <b>Acesso remoto e gestão de aparelhos pelo navegador — no seu próprio servidor.</b><br>
  Alternativa brasileira e auto-hospedável ao TeamViewer, AnyDesk e Splashtop, feita também para TV boxes, totens e sinalização digital.
</p>

<p align="center">
  <a href="https://github.com/mainfoxop/nodegate/actions/workflows/ci.yml"><img src="https://github.com/mainfoxop/nodegate/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/mainfoxop/nodegate/releases/latest"><img src="https://img.shields.io/github/v/release/mainfoxop/nodegate?label=vers%C3%A3o" alt="Versão"></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/badge/licen%C3%A7a-PolyForm%20Noncommercial-blue" alt="Licença"></a>
  <img src="https://img.shields.io/badge/plataformas-Windows%20%7C%20Android%20%7C%20Android%20TV-0a5cff" alt="Plataformas">
  <img src="https://img.shields.io/badge/idioma-portugu%C3%AAs-green" alt="Português">
</p>

<p align="center">
  <a href="#-instalação-rápida-docker">Instalar</a> ·
  <a href="#-telas">Telas</a> ·
  <a href="#-recursos">Recursos</a> ·
  <a href="docs/self-hosting.md">Guia completo</a> ·
  <a href="#-app-android-licença-por-aparelho">App Android</a> ·
  <a href="https://nodegate.com.br">Nuvem NodeGate</a> ·
  <a href="COMMERCIAL.md">Uso comercial</a>
</p>

<p align="center">
  <img src="docs/screenshots/visao-geral.jpg" alt="Visão geral do painel NodeGate com aparelhos ao vivo, saúde da frota e atividade recente" width="900">
</p>

> *English:* NodeGate is a self-hosted remote access and device management platform (web panel, relay and agents for Windows and Android/Android TV) — an alternative to TeamViewer, AnyDesk and Splashtop that also manages digital-signage screens, kiosks and TV boxes. The UI is in Brazilian Portuguese.

---

## Por que o NodeGate

Quem dá suporte remoto costuma usar **TeamViewer**, **AnyDesk**, **Splashtop**, **Chrome Remote Desktop** ou **ConnectWise ScreenConnect**. Quem prefere hospedar o próprio serviço olha para o **RustDesk** ou o **MeshCentral**. E quem cuida de telas de loja, totens e TV boxes acaba juntando um programa de acesso remoto com uma ferramenta de MDM como o **AirDroid Business**.

O NodeGate junta as duas coisas num só lugar, rodando **no seu servidor**:

- 🖥️ **Acesso remoto pelo navegador** — nada para instalar do lado de quem dá o suporte; funciona no computador e no celular.
- 📺 **Feito para frotas de telas** — mural com todas as telas ao vivo, telemetria (memória, CPU, temperatura, rede, app em primeiro plano) e comandos para Android TV, TV boxes e totens.
- 🔒 **Os dados ficam com você** — painel, relay e banco no seu servidor; nenhuma sessão passa por terceiros.
- 🧾 **Controle e auditoria de verdade** — senha ou confirmação na tela do aparelho, papéis por equipe e grupo, 2FA e registro de cada acesso.
- 🇧🇷 **Em português, do Brasil** — interface, documentação e suporte.

> TeamViewer, AnyDesk, Splashtop, Chrome Remote Desktop, ConnectWise ScreenConnect, RustDesk, MeshCentral e AirDroid são marcas de seus respectivos donos. O NodeGate não tem vínculo com nenhuma delas; os nomes aparecem só para situar o projeto.

## 📸 Telas

<p align="center">
  <img src="docs/screenshots/remoto-windows.jpg" alt="Sessão remota no navegador controlando um computador Windows, com atalhos, envio de arquivos e dados da conexão" width="900"><br>
  <sub><b>Acesso remoto a um PC Windows</b> — mouse, teclado, atalhos (Ctrl+Alt+Del, Win+R…), envio de arquivos, área de transferência e vários monitores.</sub>
</p>

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/remoto-tv.jpg" alt="Sessão remota numa Android TV com controle direcional"><br><sub><b>Android TV / TV box</b> — controle remoto na tela, voltar, início, volume e envio de texto.</sub></td>
    <td width="50%" valign="top"><img src="docs/screenshots/mural.jpg" alt="Mural com as telas de todos os aparelhos ao vivo"><br><sub><b>Mural de telas</b> — todas as telas da frota de uma vez, por grupo, atualizando sozinhas.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/aparelhos.jpg" alt="Lista de aparelhos com grupos, filtros e miniaturas"><br><sub><b>Aparelhos</b> — grupos, etiquetas, busca por nome/modelo/IP e ações em massa.</sub></td>
    <td valign="top"><img src="docs/screenshots/detalhe.jpg" alt="Detalhes de um aparelho com telemetria e ações"><br><sub><b>Detalhes do aparelho</b> — telemetria, rede, arquivos, terminal, histórico e configurações.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/sessoes.jpg" alt="Histórico de sessões remotas"><br><sub><b>Sessões</b> — quem acessou o quê, quando, por quanto tempo e de qual IP.</sub></td>
    <td valign="top"><img src="docs/screenshots/auditoria.jpg" alt="Registro de auditoria"><br><sub><b>Auditoria</b> — logins, acessos, comandos, mudanças na equipe e nos aparelhos.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/screenshots/equipe.jpg" alt="Equipe com papéis e grupos permitidos"><br><sub><b>Equipe</b> — papéis (dono, administrador, técnico, visualização), grupos permitidos e convites.</sub></td>
    <td align="center" valign="top"><img src="docs/screenshots/celular.jpg" alt="Painel NodeGate no celular" width="230"><br><sub><b>No celular</b> — painel instalável (PWA) com gestos e teclado na tela remota.</sub></td>
  </tr>
</table>

<sub>As telas usam dados fictícios de demonstração (“Grupo Horizonte”).</sub>

## ✨ Recursos

**Acesso remoto**
- Vídeo em **H.264 (WebCodecs)** com troca automática para JPEG em redes ruins; perfis de qualidade (leve, média, alta, máxima e automática).
- Windows: mouse e teclado completos, atalhos do sistema, **vários monitores**, cursor desenhado no painel, **envio de arquivos** (arraste e solte) e área de transferência.
- Android e Android TV: toque, gestos, teclado, botões de navegação, volume e energia.
- Atravessa NAT pelo **relay próprio** (WebSocket): nenhuma porta aberta nos aparelhos.
- Mais de uma pessoa na mesma sessão e, se você quiser, um aviso visível no aparelho enquanto alguém está conectado.

**Gestão da frota**
- **Mural de telas** ao vivo, por grupo, com atualização automática.
- **Telemetria**: memória, armazenamento, CPU, temperatura, bateria, rede, sinal do Wi-Fi, IP local e público, app em primeiro plano, tempo ligado.
- **Comandos**: reiniciar, mensagem na tela, terminal, arquivos (nas pastas liberadas pelo dono do PC) e apps no Android (listar e abrir).
- **Grupos e etiquetas**, busca e **ações em massa** (mover, etiquetar, enviar comando para vários aparelhos).
- Vinculação por **código** ou **QR code**.

**Segurança e controle**
- No próprio aparelho: **senha permanente**, **código único** ou **confirmação na tela** (Aceitar/Recusar) antes de cada acesso.
- **2FA (TOTP)**, papéis por equipe e **grupos permitidos por membro**.
- **Auditoria** de tudo e histórico de sessões com IP e duração.
- Tickets do relay assinados (HMAC) e de curta duração; o aparelho só aceita relays autorizados pelo servidor.

**Operação**
- Instalação com **Docker Compose** (PostgreSQL, API, relay e painel).
- Painel **instalável no celular** (PWA), paleta de comandos (Ctrl+K) e tema escuro.
- Painel de **super admin** para quem hospeda várias empresas (empresas, usuários, sessões, aviso global).
- Planos e cobrança opcionais com **Stripe** — deixe em branco e não há cobrança.

## 🧩 Plataformas

| Onde | Como | Código |
|---|---|---|
| **Navegador** (Chrome, Edge, Firefox, Safari — computador ou celular) | painel e sessão remota, sem instalar nada | aberto (`apps/web`) |
| **Windows 10/11** | agente como serviço + ícone na bandeja | aberto (`agents/windows`) |
| **Android / Android TV / TV box** | app NodeGate | licença por aparelho ([veja abaixo](#-app-android-licença-por-aparelho)) |
| **Servidor** | Linux com Docker | aberto (`apps/api`, `apps/relay`) |

## 🏗️ Como funciona

```mermaid
flowchart LR
  subgraph nav["Navegador"]
    P["Painel web (Next.js)"]
    V["Sessão remota (WebCodecs)"]
  end
  subgraph srv["Seu servidor"]
    API["API e gateway (Fastify, PostgreSQL)"]
    R["Relay (WebSocket)"]
  end
  A["Agente: Windows, Android, TV"]
  P -->|HTTPS| API
  A -->|"conexão permanente: presença, telemetria, comandos"| API
  V <-->|vídeo e controle| R
  A <-->|vídeo e controle| R
  API -.->|ticket assinado| V
  API -.->|ticket assinado| A
```

O agente mantém uma conexão de saída com a API (presença, telemetria e comandos). Quando alguém abre uma sessão, a API entrega tickets assinados ao navegador e ao aparelho, e os dois se encontram no relay. Como as duas pontas só fazem conexões de saída, não é preciso abrir portas nem configurar o roteador dos aparelhos.

## Estrutura

| Pasta | O quê |
|---|---|
| `apps/api` | API (Fastify + Prisma/PostgreSQL), gateway WebSocket dos agentes |
| `apps/relay` | Relay das sessões remotas (aparelho ⇄ navegador) |
| `apps/web` | Painel web e site (Next.js) |
| `packages/protocol` | Tipos e mensagens compartilhados |
| `agents/windows` | Agente Windows (.NET 8, serviço + bandeja) |
| `infra` | Docker Compose, nginx e script de deploy |
| `docs` | Guia de instalação e capturas de tela |

## 🚀 Instalação rápida (Docker)

Requisitos: um servidor Linux com Docker, dois subdomínios apontando para ele (ex.: `remoto.suaempresa.com` e `relay.suaempresa.com`) e certificado HTTPS (Let's Encrypt).

```bash
git clone https://github.com/mainfoxop/nodegate.git && cd nodegate/infra
cp env.production.example .env        # preencha senhas e endereços (veja os comentários)
docker compose up -d --build          # banco, API, relay e painel
```

Depois configure o nginx com `infra/nginx/nodegate.conf` como modelo e acesse `https://remoto.suaempresa.com/cadastro` para criar a primeira conta.
O passo a passo completo, com TLS, backups e atualização, está em **[docs/self-hosting.md](docs/self-hosting.md)**.

### Adicionar aparelhos

- **Windows:** baixe o instalador na **[página de versões](https://github.com/mainfoxop/nodegate/releases/latest)** (ou compile `agents/windows`) e vincule com
  `NodeGate.exe --server https://remoto.suaempresa.com --code XXXX-XXXX` (o código aparece em *Aparelhos → Adicionar aparelho*).
- **Android / Android TV:** veja a seção seguinte.

### Desenvolvimento

```bash
pnpm install
cp apps/api/.env.example apps/api/.env      # aponte DATABASE_URL para um PostgreSQL local
cp apps/relay/.env.example apps/relay/.env  # use o mesmo RELAY_SECRET nos dois arquivos
pnpm --filter @nodegate/api exec prisma migrate deploy
pnpm dev                                    # API :4000, relay :8795, painel :3000
```

## 📱 App Android: licença por aparelho

O código do app Android **não** faz parte deste repositório. Para usá-lo com o seu servidor:

1. Compre uma **licença vitalícia por aparelho** em **[nodegate.com.br/painel/licencas](https://app.nodegate.com.br/painel/licencas)** (pagamento único).
2. Baixe o APK na mesma página e instale no aparelho.
3. No app, informe o endereço do seu servidor, a **chave da licença** e o código de vinculação (ou escaneie o QR code do painel).

Cada chave ativa **um** aparelho. Para passar para outro, desvincule o antigo (no app ou na página de licenças).
A licença inclui 12 meses de atualizações; depois disso o app continua funcionando para sempre na versão instalada, e você pode renovar as atualizações se quiser as versões novas.

O servidor confere a licença sozinho (assinatura digital), sem enviar dados do seu servidor para a NodeGate. Só o próprio app fala com a NodeGate para ativar e revalidar a licença.

## ☁️ Prefere não manter servidor?

A **[Nuvem NodeGate](https://nodegate.com.br)** roda tudo isso para você, com relay no Brasil, atualizações automáticas e suporte — e o app Android já incluído no plano.

## ❓ Perguntas frequentes

**Posso usar de graça?** Sim, para uso pessoal, estudo, pesquisa, ONGs, escolas e órgãos públicos (veja a licença abaixo). Empresas precisam da [licença comercial](COMMERCIAL.md) ou da [Nuvem NodeGate](https://nodegate.com.br).

**Preciso abrir portas no roteador dos aparelhos?** Não. O agente só faz conexões de saída para o seu servidor.

**Quem vê minhas sessões?** Só quem tem acesso ao seu servidor. O vídeo passa pelo seu relay e nada vai para a NodeGate.

**Funciona sem o app Android?** Sim. O servidor, o painel e o agente Windows funcionam sozinhos; o app Android é opcional e licenciado à parte.

## Licença

O NodeGate é distribuído sob a **[PolyForm Noncommercial 1.0.0](LICENSE.md)**:

- ✅ **Uso pessoal, estudo, pesquisa, ONGs, escolas e órgãos públicos:** liberado, inclusive modificar.
- ❌ **Uso comercial** (empresas, revenda, prestação de serviço a clientes, hospedagem paga): exige **[licença comercial](COMMERCIAL.md)**.

Required Notice: Copyright NodeGate (https://nodegate.com.br)

## Contribuindo e segurança

- Contribuições são bem-vindas — leia o **[CONTRIBUTING.md](CONTRIBUTING.md)** (inclui o termo de cessão de direitos).
- Achou uma falha de segurança? **Não abra issue pública**: siga o **[SECURITY.md](SECURITY.md)**.
