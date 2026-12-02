/** Equipe, auditoria e painel inicial. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hash } from '@node-rs/argon2';
import { db } from '../lib/db.js';
import { createSession, deviceScope, requireCtx, requireManage } from '../lib/auth.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { isOnline } from '../gateway.js';
import { config } from '../config.js';

const RoleZ = z.enum(['ADMIN', 'TECH', 'VIEWER']);

export async function orgRoutes(app: FastifyInstance) {
  app.get('/api/dashboard', async (req) => {
    const c = requireCtx(req);
    const devices = await db.device.findMany({ where: deviceScope(c), select: { id: true, platform: true, lastSeenAt: true } });
    const online = devices.filter((d) => isOnline(d.id)).length;
    const byPlatform: Record<string, number> = {};
    for (const d of devices) byPlatform[d.platform] = (byPlatform[d.platform] ?? 0) + 1;
    const since = new Date(Date.now() - 7 * 86400_000);
    const [sessions7d, activeSessions, recent] = await Promise.all([
      db.remoteSession.count({ where: { orgId: c.org.id, startedAt: { gt: since } } }),
      db.remoteSession.count({ where: { orgId: c.org.id, endedAt: null } }),
      db.auditLog.findMany({ where: { orgId: c.org.id }, orderBy: { createdAt: 'desc' }, take: 8 }),
    ]);
    const offlineLong = devices.filter((d) => !isOnline(d.id) && (!d.lastSeenAt || d.lastSeenAt < new Date(Date.now() - 3600_000))).length;
    return { total: devices.length, online, offline: devices.length - online, offlineLong, byPlatform, sessions7d, activeSessions, recent, deviceLimit: c.org.deviceLimit };
  });

  // ── Auditoria ──
  app.get('/api/audit', async (req) => {
    const c = requireCtx(req);
    const q = z.object({
      deviceId: z.string().optional(), action: z.string().optional(), before: z.string().optional(),
      take: z.coerce.number().min(1).max(200).default(50),
    }).parse(req.query);
    const logs = await db.auditLog.findMany({
      where: {
        orgId: c.org.id,
        ...(q.deviceId ? { deviceId: q.deviceId } : {}),
        ...(q.action ? { action: { startsWith: q.action } } : {}),
        ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}),
      },
      orderBy: { createdAt: 'desc' }, take: q.take,
    });
    const userIds = [...new Set(logs.map((l) => l.userId).filter(Boolean))] as string[];
    const devIds = [...new Set(logs.map((l) => l.deviceId).filter(Boolean))] as string[];
    const [users, devs] = await Promise.all([
      db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }),
      db.device.findMany({ where: { id: { in: devIds } }, select: { id: true, name: true } }),
    ]);
    const un = new Map(users.map((u) => [u.id, u.name])), dn = new Map(devs.map((d) => [d.id, d.name]));
    return { logs: logs.map((l) => ({ ...l, userName: l.userId ? un.get(l.userId) ?? null : null, deviceName: l.deviceId ? dn.get(l.deviceId) ?? null : null })) };
  });

  // ── Equipe ──
  app.get('/api/team', async (req) => {
    const c = requireCtx(req);
    const [members, invites] = await Promise.all([
      db.membership.findMany({
        where: { orgId: c.org.id },
        include: { user: { select: { id: true, name: true, email: true, lastLoginAt: true, totpEnabled: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      db.invitation.findMany({ where: { orgId: c.org.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } }),
    ]);
    return {
      members: members.map((m) => ({ id: m.id, role: m.role, groupIds: m.groupIds, user: m.user })),
      invitations: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt })),
      seatLimit: c.org.seatLimit,
    };
  });

  app.post('/api/team/invitations', async (req) => {
    const c = requireManage(req);
    const b = z.object({ email: z.string().trim().toLowerCase().email(), role: RoleZ }).parse(req.body);
    const seats = (await db.membership.count({ where: { orgId: c.org.id } }))
      + (await db.invitation.count({ where: { orgId: c.org.id, expiresAt: { gt: new Date() } } }));
    if (seats >= c.org.seatLimit) throw badRequest(`Seu plano permite ${c.org.seatLimit} membros`, 'seat_limit');
    const token = randomToken(24);
    await db.invitation.create({ data: { orgId: c.org.id, email: b.email, role: b.role, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 7 * 86400_000) } });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'team.invited', meta: b, ip: req.ip });
    // Sem e-mail transacional ainda: o painel mostra o link para copiar.
    return { link: `${config.appUrl}/convite/${token}` };
  });

  app.delete('/api/team/invitations/:id', async (req) => {
    const c = requireManage(req);
    await db.invitation.deleteMany({ where: { id: (req.params as { id: string }).id, orgId: c.org.id } });
    return { ok: true };
  });

  app.patch('/api/team/members/:id', async (req) => {
    const c = requireManage(req);
    const b = z.object({ role: RoleZ.optional(), groupIds: z.array(z.string()).optional() }).parse(req.body);
    const m = await db.membership.findFirst({ where: { id: (req.params as { id: string }).id, orgId: c.org.id } });
    if (!m) throw notFound();
    if (m.role === 'OWNER') throw forbidden('O dono não pode ser alterado');
    await db.membership.update({ where: { id: m.id }, data: b });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'team.member_updated', meta: { memberId: m.id, ...b }, ip: req.ip });
    return { ok: true };
  });

  app.delete('/api/team/members/:id', async (req) => {
    const c = requireManage(req);
    const m = await db.membership.findFirst({ where: { id: (req.params as { id: string }).id, orgId: c.org.id } });
    if (!m) throw notFound();
    if (m.role === 'OWNER') throw forbidden('O dono não pode ser removido');
    await db.membership.delete({ where: { id: m.id } });
    await db.authSession.deleteMany({ where: { userId: m.userId, orgId: c.org.id } });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'team.member_removed', meta: { userId: m.userId }, ip: req.ip });
    return { ok: true };
  });

  // Convite: ver e aceitar (cria conta se precisar)
  app.get('/api/invitations/:token', async (req) => {
    const i = await db.invitation.findUnique({
      where: { tokenHash: sha256((req.params as { token: string }).token) },
      include: { org: { select: { name: true } } },
    });
    if (!i || i.expiresAt < new Date()) throw notFound('Convite inválido ou expirado');
    const hasAccount = !!(await db.user.findUnique({ where: { email: i.email } }));
    return { email: i.email, role: i.role, orgName: i.org.name, hasAccount };
  });

  app.post('/api/invitations/:token/accept', async (req, reply) => {
    const i = await db.invitation.findUnique({ where: { tokenHash: sha256((req.params as { token: string }).token) } });
    if (!i || i.expiresAt < new Date()) throw notFound('Convite inválido ou expirado');
    let user = await db.user.findUnique({ where: { email: i.email } });
    if (user) {
      // Conta existente: precisa estar logado nela.
      if (req.ctx?.user.id !== user.id) throw forbidden('Entre com a conta ' + i.email + ' para aceitar');
    } else {
      const b = z.object({ name: z.string().trim().min(2).max(80), password: z.string().min(8).max(200) }).parse(req.body);
      user = await db.user.create({ data: { email: i.email, name: b.name, passwordHash: await hash(b.password) } });
    }
    await db.membership.upsert({
      where: { userId_orgId: { userId: user.id, orgId: i.orgId } },
      create: { userId: user.id, orgId: i.orgId, role: i.role }, update: {},
    });
    await db.invitation.delete({ where: { id: i.id } });
    await createSession(reply, req, user.id, i.orgId);
    audit({ orgId: i.orgId, userId: user.id, action: 'team.joined', ip: req.ip });
    return { ok: true };
  });

  app.patch('/api/org', async (req) => {
    const c = requireManage(req);
    const b = z.object({ name: z.string().trim().min(2).max(80) }).parse(req.body);
    await db.organization.update({ where: { id: c.org.id }, data: b });
    return { ok: true };
  });
}
