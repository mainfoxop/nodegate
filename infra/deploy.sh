#!/usr/bin/env bash
# Deploy do NodeGate no VPS: envia o código, reconstrói a imagem e sobe os serviços.
# Uso (na raiz do repositório): bash infra/deploy.sh
set -euo pipefail
HOST=${HOST:-nodegate}
DIR=/opt/nodegate

cd "$(dirname "$0")/.."
echo "→ Enviando código para $HOST:$DIR"
tar czf - \
  --exclude=node_modules --exclude=.next --exclude=dist --exclude=.turbo --exclude=.git \
  --exclude='*.env' --exclude=.env \
  --exclude=_privado --exclude=agents --exclude=marketing --exclude=site \
  . | ssh "$HOST" "mkdir -p $DIR/src && tar xzf - -C $DIR/src"

ssh "$HOST" bash -s <<EOF
set -euo pipefail
cd $DIR/src/infra
[ -f .env ] || { echo "Falta $DIR/src/infra/.env (copie de env.production.example)"; exit 1; }
docker compose build api
docker compose up -d --remove-orphans
docker image prune -f >/dev/null
sleep 3
docker compose ps
curl -fsS http://127.0.0.1:4000/health && echo
curl -fsS http://127.0.0.1:8795/health && echo
EOF
echo "✓ Deploy concluído"
