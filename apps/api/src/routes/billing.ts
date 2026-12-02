import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { z } from 'zod';
import { config } from '../config.js';
import { db } from '../lib/db.js';
import { requireCtx, requireManage } from '../lib/auth.js';
import { HttpError, badRequest } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { activeAccesses } from '../lib/access.js';
import { applySubscription, billingEnabled, ensureCustomer, onSubscriptionChange, portalConfigId, priceId, stripe, webhookListeners, webhookSecret } from '../lib/billing.js';
import { PLANS } from '../lib/plans.js';

/** Cache curto dos detalhes da assinatura por organização (evita chamar o Stripe a cada refresh). */
export const subCache = new Map<string, { at: number; subId: string | null; data: unknown }>();

const disabled = () => new HttpError(503, 'A cobrança online ainda não está ativa. Fale com o suporte para contratar.', 'billing_disabled');

export async function billingRoutes(app: FastifyInstance) {
  onSubscriptionChange.add((orgId) => subCache.delete(orgId));
  /** Plano atual, limites e uso — base da página "Plano e cobrança". */
  app.get('/api/billing', async (req) => {
    const c = requireCtx(req);
    const org = await db.organization.findUniqueOrThrow({ where: { id: c.org.id } });
    const [devices, members, invites, accesses] = await Promise.all([
      db.device.count({ where: { orgId: org.id } }),
      db.membership.count({ where: { orgId: org.id } }),
      db.invitation.count({ where: { orgId: org.id, expiresAt: { gt: new Date() } } }),
      activeAccesses(org.id, undefined, req.log),
    ]);
    return {
      enabled: billingEnabled(),
      plan: org.plan, status: org.subscriptionStatus, trialEndsAt: org.trialEndsAt,
      hasSubscription: !!org.stripeSubscriptionId && org.plan !== 'canceled',
      limits: { devices: org.deviceLimit, seats: org.seatLimit, connections: org.connectionLimit },
      usage: { devices, seats: members + invites, connections: accesses ?? 0 },
      plans: PLANS,
    };
  });

  /** Detalhes da assinatura (Stripe): valor, próxima cobrança, forma de pagamento e faturas. */
  app.get('/api/billing/subscription', async (req) => {
    const c = requireCtx(req);
    if (!stripe) return { subscription: null, invoices: [] };
    const org = await db.organization.findUniqueOrThrow({ where: { id: c.org.id } });
    if (!org.stripeCustomerId) return { subscription: null, invoices: [] };
    const hit = subCache.get(org.id);
    if (hit && hit.at > Date.now() - 60_000 && hit.subId === org.stripeSubscriptionId) return hit.data;

    let subscription: Record<string, unknown> | null = null;
    try {
      if (org.stripeSubscriptionId) {
        const sub = await stripe.subscriptions.retrieve(org.stripeSubscriptionId, { expand: ['default_payment_method'] });
        const item = sub.items.data[0];
        let pm = sub.default_payment_method as Stripe.PaymentMethod | null;
        if (!pm) pm = (await stripe.customers.listPaymentMethods(org.stripeCustomerId, { limit: 1 })).data[0] ?? null;
        let next: { amount: number; date: number | null } | null = null;
        try {
          const up = await stripe.invoices.createPreview({ customer: org.stripeCustomerId, subscription: sub.id });
          next = { amount: up.amount_due, date: up.next_payment_attempt ?? up.period_end ?? null };
        } catch { /* assinatura cancelada não tem próxima fatura */ }
        subscription = {
          id: sub.id, status: sub.status, cancelAtPeriodEnd: sub.cancel_at_period_end, cancelAt: sub.cancel_at,
          amount: item?.price.unit_amount ?? 0, currency: item?.price.currency ?? 'brl', interval: item?.price.recurring?.interval ?? 'month',
          periodStart: item?.current_period_start ?? null, periodEnd: item?.current_period_end ?? null, startedAt: sub.start_date,
          next,
          paymentMethod: pm ? { type: pm.type, brand: pm.card?.brand ?? null, last4: pm.card?.last4 ?? null, exp: pm.card ? `${String(pm.card.exp_month).padStart(2, '0')}/${pm.card.exp_year}` : null } : null,
        };
      }
    } catch (e) { req.log.warn({ err: (e as Error).message }, 'stripe: detalhes da assinatura'); }

    let invoices: Record<string, unknown>[] = [];
    try {
      const list = await stripe.invoices.list({ customer: org.stripeCustomerId, limit: 12 });
      invoices = list.data.filter((i) => i.status !== 'draft').map((i) => ({
        id: i.id, number: i.number, date: i.created, total: i.total, paid: i.amount_paid, status: i.status,
        url: i.hosted_invoice_url, pdf: i.invoice_pdf,
      }));
    } catch (e) { req.log.warn({ err: (e as Error).message }, 'stripe: faturas'); }

    const data = { subscription, invoices };
    subCache.set(org.id, { at: Date.now(), subId: org.stripeSubscriptionId, data });
    return data;
  });

  /** Abre o checkout do Stripe para assinar um plano. */
  app.post('/api/billing/checkout', async (req) => {
    const c = requireManage(req);
    if (!stripe) throw disabled();
    const b = z.object({ plan: z.enum(['solo', 'team', 'pro']), interval: z.enum(['month', 'year']) }).parse(req.body);
    const org = await db.organization.findUniqueOrThrow({ where: { id: c.org.id } });

    // Já assina: troca de plano pelo portal (com rateio automático).
    if (org.stripeSubscriptionId && org.plan !== 'canceled') {
      const s = await stripe.billingPortal.sessions.create({
        customer: org.stripeCustomerId!, return_url: `${config.appUrl}/painel/plano`,
        ...(await portalConfigId().then((id) => (id ? { configuration: id } : {}))),
      });
      return { url: s.url, portal: true };
    }

    const price = await priceId(b.plan, b.interval);
    if (!price) throw badRequest('Plano indisponível no momento. Tente de novo em instantes.', 'price_missing');

    const customer = await ensureCustomer(org, c.user.email);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription', customer, client_reference_id: org.id, locale: 'pt-BR',
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      subscription_data: { metadata: { orgId: org.id, plan: b.plan } },
      metadata: { orgId: org.id, plan: b.plan },
      success_url: `${config.appUrl}/painel/plano?assinado=1`,
      cancel_url: `${config.appUrl}/painel/plano`,
    });
    audit({ orgId: org.id, userId: c.user.id, action: 'billing.checkout', meta: b, ip: req.ip });
    return { url: session.url };
  });

  /** Portal do cliente: cartão, faturas, troca de plano e cancelamento. */
  app.post('/api/billing/portal', async (req) => {
    const c = requireManage(req);
    if (!stripe) throw disabled();
    const org = await db.organization.findUniqueOrThrow({ where: { id: c.org.id } });
    if (!org.stripeCustomerId) throw badRequest('Você ainda não tem assinatura. Escolha um plano primeiro.', 'no_customer');
    const cfg = await portalConfigId();
    const s = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId, return_url: `${config.appUrl}/painel/plano`, ...(cfg ? { configuration: cfg } : {}),
    });
    return { url: s.url };
  });

  /** Webhook do Stripe — corpo bruto para validar a assinatura do evento. */
  await app.register(async (hook) => {
    hook.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
    hook.post('/webhooks/stripe', { config: { rateLimit: false } }, async (req, reply) => {
      if (!stripe) return reply.code(503).send();
      const secret = await webhookSecret();
      if (!secret) return reply.code(503).send({ error: 'webhook sem segredo' });
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body as Buffer, String(req.headers['stripe-signature'] || ''), secret);
      } catch (e) {
        req.log.warn({ err: (e as Error).message }, 'stripe: assinatura do webhook inválida');
        return reply.code(400).send({ error: 'assinatura inválida' });
      }
      try {
        switch (event.type) {
          case 'checkout.session.completed': {
            const s = event.data.object;
            if (s.mode === 'subscription' && s.subscription) {
              const sub = await stripe.subscriptions.retrieve(typeof s.subscription === 'string' ? s.subscription : s.subscription.id);
              if (!sub.metadata?.orgId && s.client_reference_id) sub.metadata = { ...sub.metadata, orgId: s.client_reference_id };
              await applySubscription(sub, req.log);
            }
            break;
          }
          case 'customer.subscription.created':
          case 'customer.subscription.updated':
          case 'customer.subscription.deleted':
            await applySubscription(event.data.object, req.log);
            break;
          case 'invoice.payment_failed':
            req.log.warn({ customer: event.data.object.customer }, 'stripe: pagamento falhou');
            break;
        }
        for (const listener of webhookListeners) await listener(event, req.log);
      } catch (e) {
        req.log.error({ err: (e as Error).message, type: event.type }, 'stripe: erro ao processar evento');
        return reply.code(500).send(); // o Stripe reenvia
      }
      return { received: true };
    });
  });
}
