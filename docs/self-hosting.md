# Instalar o NodeGate no seu servidor

Guia para colocar o servidor, o painel e o relay do NodeGate no ar num VPS Linux (Ubuntu 22.04/24.04).
Uso **não comercial** liberado; para uso comercial veja o [COMMERCIAL.md](../COMMERCIAL.md).

## 1. O que você precisa

- VPS com 2 vCPU, 2 GB de RAM e 20 GB de disco (cresce com o número de aparelhos).
- Docker e Docker Compose (`curl -fsSL https://get.docker.com | sh`).
- nginx e certbot no host (`apt install nginx certbot python3-certbot-nginx`).
- Dois nomes no DNS apontando para o IP do servidor, por exemplo:
  - `remoto.suaempresa.com` → painel, API e gateway dos agentes;
  - `relay.suaempresa.com` → relay das sessões remotas.

> HTTPS é obrigatório: os agentes só conectam em `https://` / `wss://`.

## 2. Baixar e configurar

```bash
sudo mkdir -p /opt/nodegate && cd /opt/nodegate
sudo git clone https://github.com/mainfoxop/nodegate.git src
cd src/infra
cp env.production.example .env
```

Edite o `.env`:

| Variável | Valor |
|---|---|
| `POSTGRES_PASSWORD` | senha forte (`openssl rand -hex 32`) |
| `RELAY_SECRET` | outro segredo forte (`openssl rand -hex 32`) |
| `RELAY_PUBLIC_URL` | `wss://relay.suaempresa.com` |
| `PUBLIC_API_URL` / `APP_URL` | `https://remoto.suaempresa.com` |
| `PLATFORM_ADMIN_EMAILS` | seu e-mail (vira super admin em `/admin`) |
| `STRIPE_*` | deixe vazio (cobrança é opcional) |
| `LICENSE_MODE` | não defina (padrão `selfhosted`: aparelhos Android exigem licença) |

Suba tudo:

```bash
docker compose up -d --build
docker compose ps                     # api, relay, web e postgres "Up"
curl -fsS http://127.0.0.1:4000/health
```

As portas ficam só em `127.0.0.1`; quem fala com a internet é o nginx.

## 3. nginx + HTTPS

Use `infra/nginx/nodegate.conf` como modelo:

1. Copie `infra/nginx/ng_proxy.conf` para `/etc/nginx/snippets/ng_proxy.conf`.
2. Copie `infra/nginx/nodegate.conf` para `/etc/nginx/sites-available/nodegate.conf` e troque
   `nodegate.com.br`, `app.nodegate.com.br` e `relay.nodegate.com.br` pelos seus domínios
   (o bloco `www` pode ser apagado).
3. Gere os certificados: `sudo certbot certonly --nginx -d remoto.suaempresa.com -d relay.suaempresa.com`
   e ajuste os caminhos `ssl_certificate` no arquivo.
4. Ative e recarregue: `sudo ln -s /etc/nginx/sites-available/nodegate.conf /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx`.

Abra `https://remoto.suaempresa.com/cadastro` e crie sua conta.

## 4. Aparelhos

- **Windows:** em *Aparelhos → Adicionar aparelho* gere um código e rode no computador
  `NodeGate.exe --server https://remoto.suaempresa.com --code XXXX-XXXX` (ou compile `agents/windows` com o seu
  endereço em `Common/Config.cs → DefaultServer`).
- **Android / Android TV:** compre a licença do aparelho em
  [nodegate.com.br/painel/licencas](https://app.nodegate.com.br/painel/licencas), instale o APK, informe o servidor,
  a chave da licença e o código (ou escaneie o QR code do painel, que já leva o endereço do servidor).

## 5. Atualizar

```bash
cd /opt/nodegate/src && git pull
cd infra && docker compose up -d --build
```

As migrações do banco rodam sozinhas na subida da API.

## 6. Backup

O que importa está em dois volumes Docker:

```bash
docker compose exec -T postgres pg_dump -U nodegate nodegate | gzip > /root/nodegate-$(date +%F).sql.gz
docker run --rm -v nodegate_apidata:/d -v /root:/b alpine tar czf /b/nodegate-data-$(date +%F).tgz -C /d .
```

Guarde as cópias fora do servidor.

## 7. Segurança recomendada

- SSH só por chave, `ufw` liberando apenas 22, 80 e 443, `fail2ban` e atualizações automáticas.
- Nunca publique as portas do Docker em `0.0.0.0` (o Docker ignora o `ufw`).
- Ative o 2FA da sua conta em *Configurações*.
