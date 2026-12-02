import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config.js';

/**
 * Webhook de conversão (opcional): avisa um CRM/ferramenta de marketing quando um contato vira
 * cadastro ou venda (o link `/cadastro?ref=...` carrega a origem). Sem CONVERSION_WEBHOOK_URL
 * não faz nada. Nunca atrasa nem derruba o cadastro: é disparo e esquecimento, com 5 s de limite.
 */
export function avisarConversao(
  dados: { evento: 'cadastro' | 'venda'; email: string; ref?: string | null; empresa?: string; plano?: string; org_id: string },
  log: FastifyBaseLogger,
) {
  if (!config.conversionWebhookUrl) return;
  const corpo = Object.fromEntries(Object.entries(dados).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  fetch(config.conversionWebhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(5000),
  })
    .then((r) => { if (!r.ok) log.warn({ status: r.status, evento: dados.evento }, 'conversão: aviso de conversão recusado'); })
    .catch((e) => log.warn({ err: (e as Error).message, evento: dados.evento }, 'conversão: aviso de conversão falhou'));
}
