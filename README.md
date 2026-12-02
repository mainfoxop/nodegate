<p align="center">
  <img src="logo/NodeGate-logo.png" alt="NodeGate" width="320">
</p>

<h1 align="center">NodeGate</h1>

<p align="center">
  <b>Acesso remoto e gestão de aparelhos — instale no seu próprio servidor.</b><br>
  Alternativa brasileira aos programas de acesso remoto pagos, com painel web, relay próprio e agentes para Windows e Android.
</p>

<p align="center">
  <a href="#-instalação-rápida-docker">Instalar</a> ·
  <a href="docs/self-hosting.md">Guia completo</a> ·
  <a href="#-app-android-licença-por-aparelho">App Android</a> ·
  <a href="https://nodegate.com.br">Nuvem NodeGate</a> ·
  <a href="COMMERCIAL.md">Uso comercial</a>
</p>

---

## O que é

O NodeGate permite ver e controlar computadores, celulares e TVs Android **pelo navegador**, de qualquer lugar.
Tudo passa pelo **seu** servidor: você controla os dados, os acessos e a auditoria.

- **Painel web** (Next.js): aparelhos, mural de telas ao vivo, sessões, auditoria, equipe com papéis e grupos.
- **Acesso remoto** pelo navegador com tela, teclado, mouse/toque, envio de arquivos e área de transferência.
- **Controle de acesso no aparelho**: senha permanente, código único ou confirmação na tela, com aviso visível durante a sessão.
- **Relay próprio** (WebSocket) para atravessar NAT sem abrir portas nos aparelhos.
- **Agente Windows** (.NET 8) — código aberto neste repositório.
- **App Android / Android TV** — distribuído por licença (veja abaixo).
- Login com 2FA (TOTP), auditoria de tudo, painel de super admin, PWA instalável no celular.

## Estrutura

| Pasta | O quê |
|---|---|
| `apps/api` | API (Fastify + Prisma/PostgreSQL), gateway WebSocket dos agentes |
| `apps/relay` | Relay das sessões remotas (aparelho ⇄ navegador) |
| `apps/web` | Painel web e site (Next.js) |
| `packages/protocol` | Tipos e mensagens compartilhados |
| `agents/windows` | Agente Windows (.NET 8, serviço + bandeja) |
| `infra` | Docker Compose, nginx e script de deploy |

## 🚀 Instalação rápida (Docker)

Requisitos: um servidor Linux com Docker, dois subdomínios apontando para ele (ex.: `remoto.suaempresa.com` e `relay.suaempresa.com`) e certificado HTTPS (Let's Encrypt).

```bash
git clone https://github.com/mainfoxop/nodegate.git && cd nodegate/infra
cp env.production.example .env        # preencha senhas e endereços (veja os comentários)
docker compose up -d --build          # banco, API, relay e painel
```

Depois configure o nginx com `infra/nginx/nodegate.conf` como modelo (troque os domínios) e acesse `https://remoto.suaempresa.com/cadastro` para criar a primeira conta.
O passo a passo completo, com TLS, backups e atualização, está em **[docs/self-hosting.md](docs/self-hosting.md)**.

### Adicionar aparelhos

- **Windows:** compile o agente (`agents/windows`) ou use o instalador da página de releases e vincule com
  `NodeGate.exe --server https://remoto.suaempresa.com --code XXXX-XXXX` (o código aparece em *Aparelhos → Adicionar aparelho*).
- **Android / Android TV:** veja a seção seguinte.

## 📱 App Android: licença por aparelho

O código do app Android **não** faz parte deste repositório. Para usá-lo com o seu servidor:

1. Compre uma **licença vitalícia por aparelho** em **[nodegate.com.br/painel/licencas](https://app.nodegate.com.br/painel/licencas)** (pagamento único).
2. Baixe o APK na mesma página e instale no aparelho.
3. No app, informe o endereço do seu servidor, a **chave da licença** e o código de vinculação (ou escaneie o QR code do painel).

Cada chave ativa **um** aparelho. Para passar para outro, desvincule o antigo (no app ou na página de licenças).
A licença inclui 12 meses de atualizações; depois disso o app continua funcionando para sempre na versão instalada, e você pode renovar as atualizações se quiser as versões novas.

O servidor confere a licença sozinho (assinatura digital), sem enviar dados do seu servidor para a NodeGate. Só o próprio app fala com a NodeGate para ativar e revalidar a licença a cada 30 dias.

## ☁️ Prefere não manter servidor?

A **[Nuvem NodeGate](https://nodegate.com.br)** roda tudo isso para você, com relay no Brasil, atualizações automáticas e suporte — e o app Android já incluído no plano.

## Licença

O NodeGate é distribuído sob a **[PolyForm Noncommercial 1.0.0](LICENSE.md)**:

- ✅ **Uso pessoal, estudo, pesquisa, ONGs, escolas e órgãos públicos:** liberado, inclusive modificar.
- ❌ **Uso comercial** (empresas, revenda, prestação de serviço a clientes, hospedagem paga): exige **[licença comercial](COMMERCIAL.md)**.

Required Notice: Copyright NodeGate (https://nodegate.com.br)

## Contribuindo e segurança

- Contribuições são bem-vindas — leia o **[CONTRIBUTING.md](CONTRIBUTING.md)** (inclui o termo de cessão de direitos).
- Achou uma falha de segurança? **Não abra issue pública**: siga o **[SECURITY.md](SECURITY.md)**.
