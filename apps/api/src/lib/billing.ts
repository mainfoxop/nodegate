import Stripe from 'stripe';
import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config.js';
import { db } from './db.js';
import { avisarConversao } from './conversao.js';
import { PLANS, lookupKey, parseLookupKey, type Interval, type PlanId } from './plans.js';

/**
 * Integração com o Stripe. Só precisa de STRIPE_SECRET_KEY: na subida a API garante sozinha
 * os produtos/preços (lookup_key nodegate_<plano>_<intervalo>), o endpoint de webhook (o segredo
 * de assinatura fica salvo no banco) e a configuração do portal do cliente.
 */
export const stripe = config.stripeSecretKey ? new Stripe(config.stripeSecretKey) : null;
export const billingEnabled = () => stripe !== null;

const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.payment_failed',
];
const webhookUrl = () => `${config.publicApiUrl}/webhooks/stripe`;

/**
 * Extensões (ex.: venda de licenças na nuvem): eventos extras do webhook e ouvintes chamados
 * para todo evento recebido. Registre antes da subida (setupBilling roda no onReady).
 */
export function addWebhookEvents(...events: Stripe.WebhookEndpointCreateParams.EnabledEvent[]) {
  for (const e of events) if (!WEBHOOK_EVENTS.includes(e)) WEBHOOK_EVENTS.push(e);
}
export const webhookListeners = new Set<(event: Stripe.Event, log: FastifyBaseLogger) => Promise<void>>();

const priceIds = new Map<string, string>(); // lookup_key → price id

async function getSetting(key: string) { return (await db.setting.findUnique({ where: { key } }))?.value ?? null; }
async function setSetting(key: string, value: string) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function webhookSecret(): Promise<string | null> {
  return config.stripeWebhookSecret || (await getSetting('stripe_webhook_secret'));
}

/** Produtos e preços dos planos (idempotente). */
async function ensureCatalog(log: FastifyBaseLogger) {
  if (!stripe) return;
  const keys = (Object.keys(PLANS) as PlanId[]).flatMap((p) => (['month', 'year'] as Interval[]).map((i) => lookupKey(p, i)));
  const existing = await stripe.prices.list({ lookup_keys: keys, active: true, limit: 100, expand: ['data.product'] });
  for (const pr of existing.data) if (pr.lookup_key) priceIds.set(pr.lookup_key, pr.id);

  const products = (await stripe.products.list({ active: true, limit: 100 })).data;
  for (const plan of Object.keys(PLANS) as PlanId[]) {
    const def = PLANS[plan];
    let product = products.find((p) => p.metadata?.nodegate_plan === plan);
    if (!product) {
      product = await stripe.products.create({
        name: `NodeGate ${def.name}`,
        description: `${def.limits.connections} acesso(s) simultâneo(s) · ${def.limits.seats} usuário(s) · até ${def.limits.devices} telas cadastradas`,
        metadata: { nodegate_plan: plan },
      });
      log.info({ plan, product: product.id }, 'stripe: produto criado');
    }
    for (const interval of ['month', 'year'] as Interval[]) {
      const key = lookupKey(plan, interval);
      const cur = existing.data.find((p) => p.lookup_key === key);
      // Preço mudou no catálogo: cria um novo e transfere o lookup_key (assinantes antigos mantêm o preço deles).
      if (cur && cur.unit_amount === def.price[interval] && cur.currency === 'brl') continue;
      const price = await stripe.prices.create({
        product: product.id, currency: 'brl', unit_amount: def.price[interval],
        recurring: { interval }, lookup_key: key, transfer_lookup_key: true,
        nickname: `${def.name} ${interval === 'month' ? 'mensal' : 'anual'}`,
        metadata: { nodegate_plan: plan, nodegate_interval: interval },
      });
      priceIds.set(key, price.id);
      log.info({ key, price: price.id }, 'stripe: preço criado');
    }
  }
}

/** Endpoint de webhook apontando para esta API (idempotente). */
async function ensureWebhook(log: FastifyBaseLogger) {
  if (!stripe) return;
  const url = webhookUrl();
  const endpoints = (await stripe.webhookEndpoints.list({ limit: 100 })).data.filter((e) => e.url === url);
  const haveSecret = !!(await webhookSecret());
  if (endpoints.length && haveSecret) {
    const ep = endpoints[0];
    const missing = WEBHOOK_EVENTS.filter((e) => !ep.enabled_events.includes(e) && !ep.enabled_events.includes('*'));
    if (missing.length || ep.status !== 'enabled') {
      await stripe.webhookEndpoints.update(ep.id, { enabled_events: WEBHOOK_EVENTS, disabled: false });
      log.info({ id: ep.id }, 'stripe: webhook atualizado');
    }
    return;
  }
  // Sem o segredo não dá para validar os eventos: recria o endpoint e guarda o segredo novo.
  for (const ep of endpoints) await stripe.webhookEndpoints.del(ep.id);
  const ep = await stripe.webhookEndpoints.create({ url, enabled_events: WEBHOOK_EVENTS, description: 'NodeGate — assinaturas' });
  if (ep.secret) await setSetting('stripe_webhook_secret', ep.secret);
  log.info({ id: ep.id, url }, 'stripe: webhook criado');
}

/** Portal do cliente: trocar de plano, cartão, faturas e cancelar. */
async function ensurePortal(log: FastifyBaseLogger) {
  if (!stripe) return;
  const existing = await getSetting('stripe_portal_config');
  if (existing) {
    // Ainda existe nesta conta? (a chave pode ter mudado para outra conta Stripe)
    try { await stripe.billingPortal.configurations.retrieve(existing); return; }
    catch { log.warn({ id: existing }, 'stripe: portal salvo não existe nesta conta — recriando'); }
  }
  const products = (await stripe.products.list({ active: true, limit: 100 })).data.filter((p) => p.metadata?.nodegate_plan);
  const allowed = products.map((p) => ({
    product: p.id,
    prices: [...priceIds.entries()].filter(([k]) => k.startsWith(`nodegate_${p.metadata.nodegate_plan}_`)).map(([, id]) => id),
  })).filter((x) => x.prices.length);
  const cfg = await stripe.billingPortal.configurations.create({
    business_profile: { headline: 'NodeGate — gerencie sua assinatura' },
    default_return_url: `${config.appUrl}/painel/plano`,
    features: {
      customer_update: { enabled: true, allowed_updates: ['email', 'address', 'tax_id'] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: { enabled: allowed.length > 0, default_allowed_updates: ['price'], proration_behavior: 'create_prorations', products: allowed },
    },
  });
  await setSetting('stripe_portal_config', cfg.id);
  log.info({ id: cfg.id }, 'stripe: portal configurado');
}

/** Roda na subida da API. Falhas não derrubam a API (só desativam a venda até a próxima subida). */
export async function setupBilling(log: FastifyBaseLogger) {
  if (!stripe) { log.warn('stripe: STRIPE_SECRET_KEY ausente — cobrança desativada'); return; }
  try {
    await ensureCatalog(log);
    await ensureWebhook(log);
    await ensurePortal(log);
    log.info({ prices: priceIds.size }, 'stripe: pronto');
  } catch (e) {
    log.error({ err: (e as Error).message }, 'stripe: falha na configuração');
  }
}

export async function priceId(plan: PlanId, interval: Interval) {
  const key = lookupKey(plan, interval);
  if (!priceIds.has(key) && stripe) {
    const r = await stripe.prices.list({ lookup_keys: [key], active: true, limit: 1 });
    if (r.data[0]) priceIds.set(key, r.data[0].id);
  }
  return priceIds.get(key) ?? null;
}

export async function portalConfigId() { return getSetting('stripe_portal_config'); }

/**
 * Cliente Stripe da organização, válido na conta atual. Se o ID salvo for de outra conta
 * (troca de chave) ou foi apagado, cria um novo e limpa a assinatura antiga do vínculo.
 */
export async function ensureCustomer(org: { id: string; name: string; stripeCustomerId: string | null }, email: string) {
  if (!stripe) throw new Error('stripe desativado');
  if (org.stripeCustomerId) {
    try {
      const c = await stripe.customers.retrieve(org.stripeCustomerId);
      if (!('deleted' in c && c.deleted)) return org.stripeCustomerId;
    } catch { /* não existe nesta conta */ }
  }
  const cu = await stripe.customers.create({ name: org.name, email, metadata: { orgId: org.id }, preferred_locales: ['pt-BR'] });
  await db.organization.update({ where: { id: org.id }, data: { stripeCustomerId: cu.id, stripeSubscriptionId: null } });
  return cu.id;
}

const ACTIVE = new Set<Stripe.Subscription.Status>(['active', 'trialing', 'past_due']);
/** Estados finais: só aqui o acesso é bloqueado. 'incomplete' (ex.: boleto aguardando) não mexe em nada. */
const ENDED = new Set<Stripe.Subscription.Status>(['canceled', 'unpaid', 'incomplete_expired']);

/** Aplica o estado de uma assinatura na organização (plano, limites e status). */
export const onSubscriptionChange = new Set<(orgId: string) => void>();

export async function applySubscription(sub: Stripe.Subscription, log: FastifyBaseLogger) {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const org = sub.metadata?.orgId
    ? await db.organization.findUnique({ where: { id: sub.metadata.orgId } })
    : await db.organization.findFirst({ where: { stripeCustomerId: customerId } });
  if (!org) { log.warn({ sub: sub.id, customerId }, 'stripe: assinatura sem organização'); return; }
  onSubscriptionChange.forEach((f) => f(org.id));

  const parsed = parseLookupKey(sub.items.data[0]?.price?.lookup_key);
  if (ACTIVE.has(sub.status) && parsed) {
    const l = PLANS[parsed.plan].limits;
    await db.organization.update({
      where: { id: org.id },
      data: {
        plan: parsed.plan, deviceLimit: l.devices, seatLimit: l.seats, connectionLimit: l.connections,
        stripeCustomerId: customerId, stripeSubscriptionId: sub.id, subscriptionStatus: sub.status,
      },
    });
    log.info({ org: org.id, plan: parsed.plan, status: sub.status }, 'stripe: assinatura aplicada');
    // Primeira vez que a assinatura fica paga: é venda (avisa o webhook de conversão, se configurado).
    if (sub.status === 'active' && org.subscriptionStatus !== 'active') {
      const dono = await db.membership.findFirst({ where: { orgId: org.id, role: 'OWNER' }, include: { user: true } });
      if (dono) avisarConversao({ evento: 'venda', email: dono.user.email, empresa: org.name, plano: parsed.plan, org_id: org.id }, log);
    }
  } else if (ENDED.has(sub.status) && org.stripeSubscriptionId === sub.id) {
    // A assinatura vigente acabou: bloqueia novos acessos, mas mantém aparelhos e equipe cadastrados.
    await db.organization.update({
      where: { id: org.id },
      data: { plan: 'canceled', connectionLimit: 0, subscriptionStatus: sub.status, stripeCustomerId: customerId },
    });
    log.info({ org: org.id, status: sub.status }, 'stripe: assinatura encerrada');
  } else {
    // Ex.: boleto aguardando compensação, ou assinatura antiga/substituída — nada muda no plano.
    log.info({ org: org.id, sub: sub.id, status: sub.status }, 'stripe: assinatura sem efeito no plano');
  }
}
