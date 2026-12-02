/**
 * Painel do super admin (/admin): visão de toda a plataforma — empresas, usuários, aparelhos,
 * sessões, auditoria, receita e saúde do sistema. Só para usuários com isPlatformAdmin.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { hash } from '@node-rs/argon2';
import { db } from '../lib/db.js';
import { config } from '../config.js';
import { createSession, requireCtx, requirePlatformAdmin, type Ctx, COOKIE } from '../lib/auth.js';
import { sha256 } from '../lib/crypto.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { disconnectDevice, fireCommand, isOnline, onlineByOrg, onlineCount, onlineIds, onlineSince } from '../gateway.js';
import { billingEnabled, stripe, webhookSecret } from '../lib/billing.js';
import { PLANS, isPlanId, type PlanId } from '../lib/plans.js';
import { ANNOUNCEMENT_KEY, SECRET_KEYS, getAnnouncement, getSetting, invalidateAnnouncement, setSetting } from '../lib/settings.js';

const startedAt = Date.now();
const DAY = 86400_000;
const PLAN_IDS = ['trial', 'solo', 'team', 'pro', 'canceled', 'custom'] as const;
const PAYING_STATUS = ['active', 'trialing', 'past_due'];

/** Registra uma ação administrativa na auditoria da organização alvo (fica visível para o cliente também). */
function adminAudit(c: Ctx, req: FastifyRequest, orgId: string | null | undefined, action: string, meta?: Record<string, unknown>) {
  if (!orgId) return;
  audit({ orgId, userId: c.user.id, action, meta: { ...(meta ?? {}), admin: c.user.email } as Prisma.InputJsonValue, ip: req.ip });
}

const params = (req: FastifyRequest) => req.params as Record<string, string>;
const stripeDash = (path: string) => `https://dashboard.stripe.com/${config.stripeSecretKey.startsWith('sk_test') ? 'test/' : ''}${path}`;

/** Série diária (últimos N dias) a partir de uma tabela com coluna de data. */
async function dailySeries(table: 'Organization' | 'User' | 'Device' | 'RemoteSession' | 'AuditLog', col: string, days: number, orgId?: string) {
  const rows = orgId
    ? await db.$queryRawUnsafe<{ d: Date; n: bigint }[]>(
      `SELECT date_trunc('day', "${col}") AS d, count(*)::bigint AS n FROM "${table}" WHERE "${col}" > now() - interval '${days} days' AND "orgId" = $1 GROUP BY 1`, orgId)
    : await db.$queryRawUnsafe<{ d: Date; n: bigint }[]>(
      `SELECT date_trunc('day', "${col}") AS d, count(*)::bigint AS n FROM "${table}" WHERE "${col}" > now() - interval '${days} days' GROUP BY 1`);
  const map = new Map(rows.map((r) => [new Date(r.d).toISOString().slice(0, 10), Number(r.n)]));
  const out: { day: string; n: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * DAY).toISOString().slice(0, 10);
    out.push({ day, n: map.get(day) ?? 0 });
  }
  return out;
}

type Room = { sid: string; viewers: number; device: boolean };
/** Relay: saúde pública e salas vivas (com o segredo). */
async function relayStatus(log: FastifyRequest['log']) {
  const base = config.relayInternalUrl;
  try {
    const [h, r] = await Promise.all([
      fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) }).then((x) => x.json() as Promise<{ ok: boolean; rooms: number; viewers: number; mbTotal: number }>),
      fetch(`${base}/internal/rooms`, { headers: { 'x-relay-secret': config.relaySecret }, signal: AbortSignal.timeout(1500) })
        .then((x) => x.json() as Promise<{ rooms: Room[] }>),
    ]);
    return { ok: true, rooms: h.rooms, viewers: h.viewers, mbTotal: h.mbTotal, list: r.rooms };
  } catch (e) {
    log.warn({ err: (e as Error).message }, 'admin: relay indisponível');
    return { ok: false, rooms: 0, viewers: 0, mbTotal: 0, list: [] as Room[] };
  }
}

/** Receita mensal recorrente estimada (preço mensal do plano; anual é aproximado pelo mensal). */
function mrrOf(orgs: { plan: string; subscriptionStatus: string | null }[]) {
  let cents = 0;
  for (const o of orgs) {
    if (!isPlanId(o.plan)) continue;
    if (o.subscriptionStatus && !PAYING_STATUS.includes(o.subscriptionStatus)) continue;
    cents += PLANS[o.plan].price.month;
  }
  return cents;
}
const isPaying = (o: { plan: string; subscriptionStatus: string | null }) => isPlanId(o.plan) && (!o.subscriptionStatus || PAYING_STATUS.includes(o.subscriptionStatus));

export async function adminRoutes(app: FastifyInstance) {
  // ───────── Visão geral ─────────
  app.get('/api/admin/overview', async (req) => {
    requirePlatformAdmin(req);
    const now = Date.now();
    const [orgs, users, devices, sessionsActive, sessions24h, sessions7d, signups, pairings, sessionsDaily, recent, byPlatform, agentVersions, trialsExpiring, pastDue, relay] = await Promise.all([
      db.organization.findMany({ select: { id: true, plan: true, subscriptionStatus: true, trialEndsAt: true, createdAt: true } }),
      db.user.count(),
      db.device.count(),
      db.remoteSession.count({ where: { endedAt: null, startedAt: { gt: new Date(now - 12 * 3600_000) } } }),
      db.remoteSession.count({ where: { startedAt: { gt: new Date(now - DAY) } } }),
      db.remoteSession.count({ where: { startedAt: { gt: new Date(now - 7 * DAY) } } }),
      dailySeries('Organization', 'createdAt', 30),
      dailySeries('Device', 'createdAt', 30),
      dailySeries('RemoteSession', 'startedAt', 30),
      db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 12, include: { org: { select: { id: true, name: true } } } }),
      db.device.groupBy({ by: ['platform'], _count: { _all: true } }),
      db.device.groupBy({ by: ['agentVersion'], _count: { _all: true }, orderBy: { _count: { agentVersion: 'desc' } }, take: 6 }),
      db.organization.findMany({
        where: { plan: 'trial', trialEndsAt: { gt: new Date(now), lt: new Date(now + 3 * DAY) } },
        select: { id: true, name: true, trialEndsAt: true }, orderBy: { trialEndsAt: 'asc' }, take: 8,
      }),
      db.organization.findMany({ where: { subscriptionStatus: 'past_due' }, select: { id: true, name: true, plan: true }, take: 8 }),
      relayStatus(req.log),
    ]);
    const byPlan: Record<string, number> = {};
    for (const o of orgs) byPlan[o.plan] = (byPlan[o.plan] ?? 0) + 1;
    const userIds = [...new Set(recent.map((l) => l.userId).filter(Boolean))] as string[];
    const names = new Map((await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    const online = onlineCount();
    return {
      totals: {
        orgs: orgs.length, users, devices, online, offline: devices - online,
        orgs7d: orgs.filter((o) => o.createdAt.getTime() > now - 7 * DAY).length,
        orgs30d: orgs.filter((o) => o.createdAt.getTime() > now - 30 * DAY).length,
        sessionsActive, sessions24h, sessions7d,
        trialsActive: orgs.filter((o) => o.plan === 'trial' && o.trialEndsAt && o.trialEndsAt.getTime() > now).length,
        trialsExpired: orgs.filter((o) => o.plan === 'trial' && o.trialEndsAt && o.trialEndsAt.getTime() <= now).length,
        paying: orgs.filter(isPaying).length, mrr: mrrOf(orgs),
      },
      byPlan, byPlatform: Object.fromEntries(byPlatform.map((p) => [p.platform, p._count._all])),
      agentVersions: agentVersions.map((v) => ({ version: v.agentVersion ?? 'desconhecida', n: v._count._all })),
      series: { signups, pairings, sessions: sessionsDaily },
      trialsExpiring, pastDue,
      relay: { ok: relay.ok, rooms: relay.rooms, viewers: relay.viewers, mbTotal: relay.mbTotal },
      recent: recent.map((l) => ({ id: l.id, action: l.action, createdAt: l.createdAt, org: l.org, userName: l.userId ? names.get(l.userId) ?? null : null, meta: l.meta })),
    };
  });

  // ───────── Empresas ─────────
  app.get('/api/admin/orgs', async (req) => {
    requirePlatformAdmin(req);
    const q = z.object({
      q: z.string().trim().optional(), plan: z.string().optional(), status: z.enum(['active', 'trial', 'expired', 'past_due', 'canceled']).optional(),
      sort: z.enum(['created', 'name', 'devices', 'lastActive']).default('created'),
      take: z.coerce.number().min(1).max(100).default(30), skip: z.coerce.number().min(0).default(0),
    }).parse(req.query);
    const now = new Date();
    const where: Prisma.OrganizationWhereInput = {};
    if (q.q) where.OR = [
      { name: { contains: q.q, mode: 'insensitive' } }, { id: q.q },
      { memberships: { some: { user: { email: { contains: q.q, mode: 'insensitive' } } } } },
    ];
    if (q.plan) where.plan = q.plan;
    if (q.status === 'trial') Object.assign(where, { plan: 'trial', trialEndsAt: { gt: now } });
    if (q.status === 'expired') Object.assign(where, { plan: 'trial', trialEndsAt: { lte: now } });
    if (q.status === 'active') Object.assign(where, { plan: { in: ['solo', 'team', 'pro'] }, subscriptionStatus: { in: ['active', 'trialing'] } });
    if (q.status === 'past_due') where.subscriptionStatus = 'past_due';
    if (q.status === 'canceled') where.plan = 'canceled';
    const orderBy: Prisma.OrganizationOrderByWithRelationInput =
      q.sort === 'name' ? { name: 'asc' } : q.sort === 'devices' ? { devices: { _count: 'desc' } } : { createdAt: 'desc' };
    const [total, list] = await Promise.all([
      db.organization.count({ where }),
      db.organization.findMany({
        where, orderBy, take: q.take, skip: q.skip,
        include: {
          _count: { select: { devices: true, memberships: true } },
          memberships: { where: { role: 'OWNER' }, take: 1, include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true } } } },
          remoteSessions: { orderBy: { startedAt: 'desc' }, take: 1, select: { startedAt: true } },
        },
      }),
    ]);
    const online = onlineByOrg();
    let orgs = list.map((o) => ({
      id: o.id, name: o.name, plan: o.plan, subscriptionStatus: o.subscriptionStatus, trialEndsAt: o.trialEndsAt, createdAt: o.createdAt,
      limits: { devices: o.deviceLimit, seats: o.seatLimit, connections: o.connectionLimit },
      devices: o._count.devices, online: online.get(o.id) ?? 0, members: o._count.memberships,
      owner: o.memberships[0]?.user ?? null, lastSessionAt: o.remoteSessions[0]?.startedAt ?? null,
      hasStripe: !!o.stripeCustomerId,
    }));
    if (q.sort === 'lastActive') orgs = orgs.sort((a, b) => (b.lastSessionAt?.getTime() ?? 0) - (a.lastSessionAt?.getTime() ?? 0));
    return { total, orgs, plans: PLAN_IDS };
  });

  app.get('/api/admin/orgs/:id', async (req) => {
    requirePlatformAdmin(req);
    const o = await db.organization.findUnique({
      where: { id: params(req).id },
      include: {
        memberships: { include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true, totpEnabled: true, isPlatformAdmin: true, createdAt: true } } }, orderBy: { createdAt: 'asc' } },
        devices: { include: { group: { select: { name: true, color: true } } }, orderBy: { name: 'asc' } },
        groups: { include: { _count: { select: { devices: true } } } },
        invitations: { where: { expiresAt: { gt: new Date() } } },
        remoteSessions: { orderBy: { startedAt: 'desc' }, take: 20, include: { device: { select: { id: true, name: true, platform: true } } } },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 30 },
      },
    });
    if (!o) throw notFound('Empresa não encontrada');
    const uids = [...new Set([...o.remoteSessions.map((s) => s.userId), ...o.auditLogs.map((l) => l.userId)].filter(Boolean))] as string[];
    const names = new Map((await db.user.findMany({ where: { id: { in: uids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
    const [sessions30d, daily] = await Promise.all([
      db.remoteSession.count({ where: { orgId: o.id, startedAt: { gt: new Date(Date.now() - 30 * DAY) } } }),
      dailySeries('RemoteSession', 'startedAt', 30, o.id),
    ]);
    let stripeInfo: Record<string, unknown> | null = null;
    if (stripe && o.stripeSubscriptionId) {
      try {
        const sub = await stripe.subscriptions.retrieve(o.stripeSubscriptionId);
        const item = sub.items.data[0];
        stripeInfo = {
          status: sub.status, cancelAtPeriodEnd: sub.cancel_at_period_end, amount: item?.price.unit_amount ?? 0, currency: item?.price.currency ?? 'brl',
          interval: item?.price.recurring?.interval ?? 'month', periodEnd: item?.current_period_end ?? null, startedAt: sub.start_date,
          url: stripeDash(`subscriptions/${sub.id}`),
        };
      } catch (e) { req.log.warn({ err: (e as Error).message }, 'admin: stripe'); }
    }
    return {
      org: {
        id: o.id, name: o.name, plan: o.plan, subscriptionStatus: o.subscriptionStatus, trialEndsAt: o.trialEndsAt, createdAt: o.createdAt,
        limits: { devices: o.deviceLimit, seats: o.seatLimit, connections: o.connectionLimit },
        stripeCustomerId: o.stripeCustomerId, stripeSubscriptionId: o.stripeSubscriptionId,
        stripeCustomerUrl: o.stripeCustomerId ? stripeDash(`customers/${o.stripeCustomerId}`) : null,
      },
      stripe: stripeInfo,
      members: o.memberships.map((m) => ({ id: m.id, role: m.role, groupIds: m.groupIds, createdAt: m.createdAt, user: m.user })),
      invitations: o.invitations.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt })),
      groups: o.groups.map((g) => ({ id: g.id, name: g.name, color: g.color, devices: g._count.devices })),
      devices: o.devices.map((d) => ({
        id: d.id, name: d.name, platform: d.platform, model: d.model, osVersion: d.osVersion, agentVersion: d.agentVersion, hostname: d.hostname,
        online: isOnline(d.id), onlineSince: onlineSince(d.id), lastSeenAt: d.lastSeenAt, lastIp: d.lastIp, createdAt: d.createdAt, group: d.group,
        tags: d.tags, access: { password: d.accessPassword, consent: d.accessConsent },
      })),
      sessions: o.remoteSessions.map((s) => ({ ...s, userName: s.userId ? names.get(s.userId) ?? null : null })),
      audit: o.auditLogs.map((l) => ({ ...l, userName: l.userId ? names.get(l.userId) ?? null : null })),
      usage: { sessions30d, daily },
    };
  });

  app.patch('/api/admin/orgs/:id', async (req) => {
    const c = requirePlatformAdmin(req);
    const b = z.object({
      name: z.string().trim().min(2).max(80).optional(),
      plan: z.enum(PLAN_IDS).optional(),
      deviceLimit: z.coerce.number().int().min(0).max(100000).optional(),
      seatLimit: z.coerce.number().int().min(0).max(100000).optional(),
      connectionLimit: z.coerce.number().int().min(0).max(100000).optional(),
      trialEndsAt: z.string().datetime().nullable().optional(),
      /** Atalho: soma dias ao fim do teste (a partir de hoje se já venceu). */
      extendTrialDays: z.coerce.number().int().min(1).max(365).optional(),
      /** Aplicar os limites do plano escolhido. */
      applyPlanLimits: z.boolean().optional(),
    }).parse(req.body);
    const o = await db.organization.findUnique({ where: { id: params(req).id } });
    if (!o) throw notFound('Empresa não encontrada');
    const data: Prisma.OrganizationUpdateInput = {};
    if (b.name !== undefined) data.name = b.name;
    if (b.plan !== undefined) data.plan = b.plan;
    if (b.deviceLimit !== undefined) data.deviceLimit = b.deviceLimit;
    if (b.seatLimit !== undefined) data.seatLimit = b.seatLimit;
    if (b.connectionLimit !== undefined) data.connectionLimit = b.connectionLimit;
    if (b.trialEndsAt !== undefined) data.trialEndsAt = b.trialEndsAt ? new Date(b.trialEndsAt) : null;
    if (b.extendTrialDays) {
      const base = Math.max(Date.now(), o.trialEndsAt?.getTime() ?? 0);
      data.trialEndsAt = new Date(base + b.extendTrialDays * DAY);
      if (o.plan === 'canceled' || o.plan === 'trial') data.plan = 'trial';
    }
    const plan = b.plan ?? o.plan;
    if (b.applyPlanLimits && isPlanId(plan)) {
      const l = PLANS[plan].limits;
      Object.assign(data, { deviceLimit: l.devices, seatLimit: l.seats, connectionLimit: l.connections });
    }
    // Reativar manualmente uma conta cancelada precisa liberar os acessos simultâneos.
    if (b.plan && b.plan !== 'canceled' && o.connectionLimit === 0 && b.connectionLimit === undefined && !b.applyPlanLimits) {
      data.connectionLimit = isPlanId(b.plan) ? PLANS[b.plan].limits.connections : 2;
    }
    await db.organization.update({ where: { id: o.id }, data });
    adminAudit(c, req, o.id, 'admin.org_updated', b);
    return { ok: true };
  });

  app.delete('/api/admin/orgs/:id', async (req) => {
    const c = requirePlatformAdmin(req);
    const o = await db.organization.findUnique({ where: { id: params(req).id }, include: { devices: { select: { id: true } } } });
    if (!o) throw notFound('Empresa não encontrada');
    if (o.id === c.org.id) throw forbidden('Você não pode apagar a sua própria empresa por aqui');
    for (const d of o.devices) disconnectDevice(d.id, true);
    await db.organization.delete({ where: { id: o.id } });
    // Usuários que ficaram sem nenhuma empresa não conseguem mais entrar: remove as contas órfãs.
    await db.user.deleteMany({ where: { memberships: { none: {} }, isPlatformAdmin: false } });
    req.log.warn({ org: o.id, name: o.name, admin: c.user.email }, 'admin: empresa apagada');
    return { ok: true };
  });

  /** Entrar como um usuário da empresa (suporte). Por padrão, o dono. */
  app.post('/api/admin/orgs/:id/impersonate', async (req, reply) => {
    const c = requirePlatformAdmin(req);
    const b = z.object({ userId: z.string().optional() }).parse(req.body ?? {});
    const m = await db.membership.findFirst({
      where: { orgId: params(req).id, ...(b.userId ? { userId: b.userId } : { role: 'OWNER' }) },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!m) throw notFound('Membro não encontrado');
    await createSession(reply, req, m.userId, m.orgId, c.user.id);
    adminAudit(c, req, m.orgId, 'admin.impersonated', { userId: m.userId, email: m.user.email });
    return { ok: true, user: m.user };
  });

  /** Volta para a conta do admin (encerra a sessão de suporte). */
  app.post('/api/admin/impersonate/stop', async (req, reply) => {
    const c = requireCtx(req);
    if (!c.impersonator) throw badRequest('Esta sessão não é de suporte');
    const t = req.cookies[COOKIE];
    if (t) await db.authSession.deleteMany({ where: { tokenHash: sha256(t) } });
    const m = await db.membership.findFirst({ where: { userId: c.impersonator.id }, orderBy: { createdAt: 'asc' } });
    await createSession(reply, req, c.impersonator.id, m?.orgId ?? null);
    audit({ orgId: c.org.id, userId: c.impersonator.id, action: 'admin.impersonation_ended', meta: { userId: c.user.id, admin: c.impersonator.email }, ip: req.ip });
    return { ok: true };
  });

  // ───────── Usuários ─────────
  app.get('/api/admin/users', async (req) => {
    requirePlatformAdmin(req);
    const q = z.object({
      q: z.string().trim().optional(), admins: z.coerce.boolean().optional(),
      take: z.coerce.number().min(1).max(100).default(30), skip: z.coerce.number().min(0).default(0),
    }).parse(req.query);
    const where: Prisma.UserWhereInput = {};
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, { id: q.q }];
    if (q.admins) where.isPlatformAdmin = true;
    const [total, list] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where, orderBy: { createdAt: 'desc' }, take: q.take, skip: q.skip,
        include: { memberships: { include: { org: { select: { id: true, name: true, plan: true } } } }, _count: { select: { sessions: true } } },
      }),
    ]);
    return {
      total,
      users: list.map((u) => ({
        id: u.id, name: u.name, email: u.email, totpEnabled: u.totpEnabled, isPlatformAdmin: u.isPlatformAdmin, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
        sessions: u._count.sessions, orgs: u.memberships.map((m) => ({ id: m.org.id, name: m.org.name, plan: m.org.plan, role: m.role })),
      })),
    };
  });

  app.patch('/api/admin/users/:id', async (req) => {
    const c = requirePlatformAdmin(req);
    const b = z.object({
      name: z.string().trim().min(2).max(80).optional(),
      email: z.string().trim().toLowerCase().email().max(160).optional(),
      isPlatformAdmin: z.boolean().optional(),
      newPassword: z.string().min(8).max(200).optional(),
      disable2fa: z.boolean().optional(),
    }).parse(req.body);
    const u = await db.user.findUnique({ where: { id: params(req).id }, include: { memberships: { take: 1 } } });
    if (!u) throw notFound('Usuário não encontrado');
    if (b.isPlatformAdmin === false && u.id === c.user.id) throw forbidden('Você não pode remover o seu próprio acesso de admin');
    const data: Prisma.UserUpdateInput = {};
    if (b.name) data.name = b.name;
    if (b.email && b.email !== u.email) {
      if (await db.user.findUnique({ where: { email: b.email } })) throw badRequest('Este e-mail já tem conta', 'email_taken');
      data.email = b.email;
    }
    if (b.isPlatformAdmin !== undefined) data.isPlatformAdmin = b.isPlatformAdmin;
    if (b.newPassword) data.passwordHash = await hash(b.newPassword);
    if (b.disable2fa) Object.assign(data, { totpEnabled: false, totpSecret: null });
    await db.user.update({ where: { id: u.id }, data });
    if (b.newPassword || b.disable2fa) await db.authSession.deleteMany({ where: { userId: u.id } });
    const { newPassword: _p, ...meta } = b;
    adminAudit(c, req, u.memberships[0]?.orgId, 'admin.user_updated', { userId: u.id, ...meta, passwordReset: !!b.newPassword });
    return { ok: true };
  });

  app.post('/api/admin/users/:id/revoke-sessions', async (req) => {
    const c = requirePlatformAdmin(req);
    const u = await db.user.findUnique({ where: { id: params(req).id }, include: { memberships: { take: 1 } } });
    if (!u) throw notFound('Usuário não encontrado');
    const r = await db.authSession.deleteMany({ where: { userId: u.id, ...(u.id === c.user.id ? { NOT: { id: c.sessionId } } : {}) } });
    adminAudit(c, req, u.memberships[0]?.orgId, 'admin.sessions_revoked', { userId: u.id, n: r.count });
    return { ok: true, revoked: r.count };
  });

  app.delete('/api/admin/users/:id', async (req) => {
    const c = requirePlatformAdmin(req);
    const u = await db.user.findUnique({ where: { id: params(req).id }, include: { memberships: true } });
    if (!u) throw notFound('Usuário não encontrado');
    if (u.id === c.user.id) throw forbidden('Você não pode apagar a sua própria conta por aqui');
    // Dono de empresa: passa a posse para o membro mais antigo; se for o único membro, a empresa precisa ser apagada antes.
    for (const m of u.memberships.filter((x) => x.role === 'OWNER')) {
      const next = await db.membership.findFirst({ where: { orgId: m.orgId, NOT: { userId: u.id } }, orderBy: [{ role: 'asc' }, { createdAt: 'asc' }] });
      if (!next) throw badRequest('Este usuário é o único membro de uma empresa. Apague a empresa em vez do usuário.', 'sole_owner');
      await db.membership.update({ where: { id: next.id }, data: { role: 'OWNER' } });
    }
    await db.user.delete({ where: { id: u.id } });
    req.log.warn({ user: u.id, email: u.email, admin: c.user.email }, 'admin: usuário apagado');
    return { ok: true };
  });

  // ───────── Aparelhos ─────────
  app.get('/api/admin/devices', async (req) => {
    requirePlatformAdmin(req);
    const q = z.object({
      q: z.string().trim().optional(), platform: z.enum(['ANDROID_TV', 'ANDROID', 'WINDOWS']).optional(), status: z.enum(['online', 'offline']).optional(),
      orgId: z.string().optional(), version: z.string().optional(),
      take: z.coerce.number().min(1).max(100).default(30), skip: z.coerce.number().min(0).default(0),
    }).parse(req.query);
    const where: Prisma.DeviceWhereInput = {};
    if (q.q) where.OR = [
      { name: { contains: q.q, mode: 'insensitive' } }, { model: { contains: q.q, mode: 'insensitive' } }, { hostname: { contains: q.q, mode: 'insensitive' } },
      { lastIp: { contains: q.q } }, { id: q.q }, { org: { name: { contains: q.q, mode: 'insensitive' } } },
    ];
    if (q.platform) where.platform = q.platform;
    if (q.orgId) where.orgId = q.orgId;
    if (q.version) where.agentVersion = q.version;
    if (q.status) where.id = q.status === 'online' ? { in: onlineIds() } : { notIn: onlineIds() };
    const [total, list, versions] = await Promise.all([
      db.device.count({ where }),
      db.device.findMany({ where, orderBy: [{ lastSeenAt: { sort: 'desc', nulls: 'last' } }], take: q.take, skip: q.skip, include: { org: { select: { id: true, name: true, plan: true } } } }),
      db.device.groupBy({ by: ['agentVersion'], _count: { _all: true }, orderBy: { _count: { agentVersion: 'desc' } }, take: 12 }),
    ]);
    return {
      total, online: onlineCount(),
      versions: versions.map((v) => ({ version: v.agentVersion, n: v._count._all })),
      devices: list.map((d) => ({
        id: d.id, name: d.name, platform: d.platform, manufacturer: d.manufacturer, model: d.model, osVersion: d.osVersion, agentVersion: d.agentVersion, hostname: d.hostname,
        online: isOnline(d.id), onlineSince: onlineSince(d.id), lastSeenAt: d.lastSeenAt, lastIp: d.lastIp, createdAt: d.createdAt, org: d.org, telemetry: d.telemetry,
      })),
    };
  });

  app.post('/api/admin/devices/:id/disconnect', async (req) => {
    const c = requirePlatformAdmin(req);
    const d = await db.device.findUnique({ where: { id: params(req).id } });
    if (!d) throw notFound('Aparelho não encontrado');
    disconnectDevice(d.id);
    adminAudit(c, req, d.orgId, 'admin.device_disconnected', { deviceId: d.id, name: d.name });
    return { ok: true };
  });

  app.delete('/api/admin/devices/:id', async (req) => {
    const c = requirePlatformAdmin(req);
    const d = await db.device.findUnique({ where: { id: params(req).id } });
    if (!d) throw notFound('Aparelho não encontrado');
    disconnectDevice(d.id, true);
    await db.device.delete({ where: { id: d.id } });
    adminAudit(c, req, d.orgId, 'admin.device_removed', { deviceId: d.id, name: d.name });
    return { ok: true };
  });

  // ───────── Sessões remotas ─────────
  app.get('/api/admin/sessions', async (req) => {
    requirePlatformAdmin(req);
    const q = z.object({ active: z.coerce.boolean().optional(), orgId: z.string().optional(), take: z.coerce.number().min(1).max(300).default(100) }).parse(req.query);
    const where: Prisma.RemoteSessionWhereInput = q.active ? { endedAt: null, startedAt: { gt: new Date(Date.now() - 12 * 3600_000) } } : {};
    if (q.orgId) where.orgId = q.orgId;
    const [list, relay] = await Promise.all([
      db.remoteSession.findMany({ where, orderBy: { startedAt: 'desc' }, take: q.take, include: { device: { select: { id: true, name: true, platform: true } }, org: { select: { id: true, name: true } } } }),
      relayStatus(req.log),
    ]);
    const names = new Map((await db.user.findMany({ where: { id: { in: list.map((s) => s.userId).filter(Boolean) as string[] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]));
    const rooms = new Map(relay.list.map((r) => [r.sid, r]));
    return {
      relay: { ok: relay.ok, rooms: relay.rooms, viewers: relay.viewers, mbTotal: relay.mbTotal },
      sessions: list.map((s) => {
        const room = rooms.get(s.id);
        return {
          id: s.id, orgId: s.orgId, org: s.org, device: s.device, kind: s.kind, ip: s.ip, startedAt: s.startedAt, endedAt: s.endedAt, endReason: s.endReason, authStatus: s.authStatus,
          user: s.userId ? names.get(s.userId) ?? null : null,
          live: room ? { viewers: room.viewers, device: room.device } : null,
        };
      }),
    };
  });

  app.post('/api/admin/sessions/:sid/stop', async (req) => {
    const c = requirePlatformAdmin(req);
    const s = await db.remoteSession.findUnique({ where: { id: params(req).sid } });
    if (!s) throw notFound('Sessão não encontrada');
    fireCommand(s.deviceId, 'remote_stop', { sid: s.id });
    if (!s.endedAt) await db.remoteSession.update({ where: { id: s.id }, data: { endedAt: new Date(), endReason: 'admin' } });
    adminAudit(c, req, s.orgId, 'admin.session_stopped', { sid: s.id, deviceId: s.deviceId });
    return { ok: true };
  });

  // ───────── Auditoria global ─────────
  app.get('/api/admin/audit', async (req) => {
    requirePlatformAdmin(req);
    const q = z.object({
      orgId: z.string().optional(), userId: z.string().optional(), action: z.string().optional(), before: z.string().optional(),
      take: z.coerce.number().min(1).max(200).default(50),
    }).parse(req.query);
    const logs = await db.auditLog.findMany({
      where: {
        ...(q.orgId ? { orgId: q.orgId } : {}), ...(q.userId ? { userId: q.userId } : {}),
        ...(q.action ? { action: { startsWith: q.action } } : {}), ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}),
      },
      orderBy: { createdAt: 'desc' }, take: q.take, include: { org: { select: { id: true, name: true } } },
    });
    const userIds = [...new Set(logs.map((l) => l.userId).filter(Boolean))] as string[];
    const devIds = [...new Set(logs.map((l) => l.deviceId).filter(Boolean))] as string[];
    const [users, devs] = await Promise.all([
      db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }),
      db.device.findMany({ where: { id: { in: devIds } }, select: { id: true, name: true } }),
    ]);
    const un = new Map(users.map((u) => [u.id, u])), dn = new Map(devs.map((d) => [d.id, d.name]));
    return { logs: logs.map((l) => ({ ...l, user: l.userId ? un.get(l.userId) ?? null : null, deviceName: l.deviceId ? dn.get(l.deviceId) ?? null : null })) };
  });

  // ───────── Receita ─────────
  app.get('/api/admin/billing', async (req) => {
    requirePlatformAdmin(req);
    const now = Date.now();
    const orgs = await db.organization.findMany({
      select: { id: true, name: true, plan: true, subscriptionStatus: true, trialEndsAt: true, createdAt: true, stripeCustomerId: true, stripeSubscriptionId: true, _count: { select: { devices: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const byPlan: Record<string, { n: number; mrr: number }> = {};
    for (const o of orgs) {
      const b = (byPlan[o.plan] ??= { n: 0, mrr: 0 });
      b.n++;
      b.mrr += mrrOf([o]);
    }
    const byStatus: Record<string, number> = {};
    for (const o of orgs) {
      const k = o.subscriptionStatus ?? (o.plan === 'trial' ? (o.trialEndsAt && o.trialEndsAt.getTime() > now ? 'trial' : 'trial_expired') : 'none');
      byStatus[k] = (byStatus[k] ?? 0) + 1;
    }
    const trialsEnded30d = orgs.filter((o) => o.trialEndsAt && o.trialEndsAt.getTime() < now && o.trialEndsAt.getTime() > now - 30 * DAY);
    let invoices: Record<string, unknown>[] = [];
    let failed = 0;
    if (stripe) {
      try {
        const list = await stripe.invoices.list({ limit: 20 });
        const byCustomer = new Map(orgs.filter((o) => o.stripeCustomerId).map((o) => [o.stripeCustomerId!, { id: o.id, name: o.name }]));
        invoices = list.data.filter((i) => i.status !== 'draft').map((i) => ({
          id: i.id, number: i.number, date: i.created, total: i.total, paid: i.amount_paid, status: i.status, url: i.hosted_invoice_url,
          org: byCustomer.get(typeof i.customer === 'string' ? i.customer : i.customer?.id ?? '') ?? null,
        }));
        failed = list.data.filter((i) => i.status === 'open' && (i.attempt_count ?? 0) > 0).length;
      } catch (e) { req.log.warn({ err: (e as Error).message }, 'admin: faturas do stripe'); }
    }
    const mrr = mrrOf(orgs);
    return {
      enabled: billingEnabled(), stripeUrl: config.stripeSecretKey ? stripeDash('') : null,
      mrr, arr: mrr * 12,
      paying: orgs.filter(isPaying).length,
      pastDue: orgs.filter((o) => o.subscriptionStatus === 'past_due').map((o) => ({ id: o.id, name: o.name, plan: o.plan })),
      canceled: orgs.filter((o) => o.plan === 'canceled').length,
      trials: {
        active: orgs.filter((o) => o.plan === 'trial' && o.trialEndsAt && o.trialEndsAt.getTime() > now).length,
        ended30d: trialsEnded30d.length, converted30d: trialsEnded30d.filter((o) => isPlanId(o.plan)).length,
      },
      byPlan, byStatus, failedInvoices: failed, invoices,
      plans: PLANS,
      subscriptions: orgs.filter((o) => o.stripeSubscriptionId).slice(0, 50).map((o) => ({ id: o.id, name: o.name, plan: o.plan, status: o.subscriptionStatus, devices: o._count.devices, createdAt: o.createdAt })),
    };
  });

  // ───────── Sistema ─────────
  app.get('/api/admin/system', async (req) => {
    requirePlatformAdmin(req);
    const mem = process.memoryUsage();
    const [relay, dbSize, counts, settings, webhook, announcement] = await Promise.all([
      relayStatus(req.log),
      db.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database())::bigint AS size`.then((r) => Number(r[0]?.size ?? 0)).catch(() => 0),
      Promise.all([db.organization.count(), db.user.count(), db.device.count(), db.remoteSession.count(), db.auditLog.count(), db.authSession.count({ where: { expiresAt: { gt: new Date() } } })]),
      db.setting.findMany({ orderBy: { key: 'asc' } }),
      webhookSecret(),
      getAnnouncement(),
    ]);
    return {
      api: {
        node: process.version, uptimeSec: Math.round((Date.now() - startedAt) / 1000), pid: process.pid, env: process.env.NODE_ENV ?? 'development',
        rssMb: +(mem.rss / 1048576).toFixed(1), heapMb: +(mem.heapUsed / 1048576).toFixed(1), agents: onlineCount(),
      },
      relay: { ok: relay.ok, rooms: relay.rooms, viewers: relay.viewers, mbTotal: relay.mbTotal, url: config.relayPublicUrl },
      db: { sizeMb: +(dbSize / 1048576).toFixed(1), orgs: counts[0], users: counts[1], devices: counts[2], sessions: counts[3], audit: counts[4], authSessions: counts[5] },
      config: {
        appUrl: config.appUrl, publicApiUrl: config.publicApiUrl, cookieDomain: config.cookieDomain ?? null, trialDays: config.trialDays, sessionDays: config.sessionDays,
        billing: billingEnabled(), stripeMode: config.stripeSecretKey ? (config.stripeSecretKey.startsWith('sk_test') ? 'test' : 'live') : null, webhook: !!webhook,
        conversionWebhook: !!config.conversionWebhookUrl, adminEmails: config.platformAdminEmails,
      },
      settings: settings.map((s) => ({ key: s.key, value: SECRET_KEYS.has(s.key) ? '••••••••' : s.value, updatedAt: s.updatedAt, secret: SECRET_KEYS.has(s.key) })),
      announcement,
    };
  });

  /** Aviso global no painel dos clientes. Corpo `null` remove. */
  app.put('/api/admin/announcement', async (req) => {
    const c = requirePlatformAdmin(req);
    const b = z.object({
      text: z.string().trim().min(1).max(300), tone: z.enum(['info', 'warn', 'err']).default('info'),
      url: z.string().url().max(300).optional().or(z.literal('')), until: z.string().datetime().nullable().optional(),
    }).nullable().parse(req.body ?? null);
    await setSetting(ANNOUNCEMENT_KEY, b ? JSON.stringify({ text: b.text, tone: b.tone, url: b.url || undefined, until: b.until ?? null }) : null);
    invalidateAnnouncement();
    adminAudit(c, req, c.org.id, b ? 'admin.announcement_set' : 'admin.announcement_cleared', b ? { text: b.text, tone: b.tone } : undefined);
    return { ok: true, announcement: await getAnnouncement() };
  });

  /** Lê uma configuração não secreta (ex.: ids do Stripe) — útil para suporte. */
  app.get('/api/admin/settings/:key', async (req) => {
    requirePlatformAdmin(req);
    const key = params(req).key;
    if (SECRET_KEYS.has(key)) throw forbidden('Configuração secreta');
    return { key, value: await getSetting(key) };
  });
}
