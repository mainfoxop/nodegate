import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hash, verify } from '@node-rs/argon2';
import { authenticator } from 'otplib';
import { db } from '../lib/db.js';
import { COOKIE, createSession, requireCtx } from '../lib/auth.js';
import { sha256 } from '../lib/crypto.js';
import { badRequest, unauthorized } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { config } from '../config.js';
import { TRIAL_LIMITS } from '../lib/plans.js';
import { avisarConversao } from '../lib/conversao.js';
import { getAnnouncement, type Announcement } from '../lib/settings.js';

const Register = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(8).max(200),
  company: z.string().trim().min(2).max(80),
  /** Código do link enviado pela prospecção (`/cadastro?ref=...`). Inválido é ignorado. */
  ref: z.string().trim().max(40).regex(/^[a-z0-9]+$/i).optional().catch(undefined),
});

const Login = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  totp: z.string().trim().optional(),
});

const DUMMY_HASH = hash('nodegate-dummy-password');

export function publicMe(c: NonNullable<ReturnType<typeof requireCtx>>, orgs: { id: string; name: string; role: string }[], announcement: Announcement | null = null) {
  return {
    user: { id: c.user.id, name: c.user.name, email: c.user.email, totpEnabled: c.user.totpEnabled, isPlatformAdmin: c.user.isPlatformAdmin && !c.impersonator },
    impersonator: c.impersonator,
    announcement,
    org: {
      id: c.org.id, name: c.org.name, plan: c.org.plan, deviceLimit: c.org.deviceLimit, seatLimit: c.org.seatLimit, connectionLimit: c.org.connectionLimit,
      trialEndsAt: c.org.trialEndsAt, subscriptionStatus: c.org.subscriptionStatus,
    },
    role: c.role,
    orgs,
  };
}

export async function authRoutes(app: FastifyInstance) {
  const strict = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

  app.post('/api/auth/register', strict, async (req, reply) => {
    const b = Register.parse(req.body);
    if (await db.user.findUnique({ where: { email: b.email } })) throw badRequest('Este e-mail já tem conta', 'email_taken');
    // E-mail listado em PLATFORM_ADMIN_EMAILS já nasce super admin (não precisa reiniciar a API).
    const user = await db.user.create({ data: { name: b.name, email: b.email, passwordHash: await hash(b.password), isPlatformAdmin: config.platformAdminEmails.includes(b.email) } });
    const org = await db.organization.create({
      data: {
        name: b.company,
        trialEndsAt: new Date(Date.now() + config.trialDays * 86400_000),
        deviceLimit: TRIAL_LIMITS.devices, seatLimit: TRIAL_LIMITS.seats, connectionLimit: TRIAL_LIMITS.connections,
        memberships: { create: { userId: user.id, role: 'OWNER' } },
      },
    });
    await createSession(reply, req, user.id, org.id);
    audit({ orgId: org.id, userId: user.id, action: 'account.created', ip: req.ip });
    avisarConversao({ evento: 'cadastro', ref: b.ref, email: b.email, empresa: b.company, org_id: org.id }, req.log);
    return { ok: true };
  });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const b = Login.parse(req.body);
    const user = await db.user.findUnique({ where: { email: b.email } });
    // Sempre verifica um hash para não revelar por tempo se o e-mail existe.
    const ok = await verify(user?.passwordHash ?? (await DUMMY_HASH), b.password).catch(() => false);
    if (!user || !ok) throw unauthorized('E-mail ou senha incorretos');
    if (user.totpEnabled) {
      if (!b.totp) return reply.code(401).send({ error: 'Informe o código do autenticador', code: 'totp_required' });
      if (!authenticator.check(b.totp, user.totpSecret!)) throw unauthorized('Código do autenticador inválido');
    }
    const m = await db.membership.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
    await createSession(reply, req, user.id, m?.orgId ?? null);
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    if (m) audit({ orgId: m.orgId, userId: user.id, action: 'auth.login', ip: req.ip });
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const t = req.cookies[COOKIE];
    if (t) await db.authSession.deleteMany({ where: { tokenHash: sha256(t) } });
    reply.clearCookie(COOKIE, { path: '/', domain: config.cookieDomain });
    return { ok: true };
  });

  app.get('/api/me', async (req) => {
    const c = requireCtx(req);
    const [ms, ann] = await Promise.all([
      db.membership.findMany({ where: { userId: c.user.id }, include: { org: true } }),
      getAnnouncement(),
    ]);
    return publicMe(c, ms.map((m) => ({ id: m.orgId, name: m.org.name, role: m.role })), ann);
  });

  app.post('/api/me/org', async (req) => {
    const c = requireCtx(req);
    const { orgId } = z.object({ orgId: z.string() }).parse(req.body);
    const m = await db.membership.findUnique({ where: { userId_orgId: { userId: c.user.id, orgId } } });
    if (!m) throw badRequest('Organização inválida');
    await db.authSession.update({ where: { id: c.sessionId }, data: { orgId } });
    return { ok: true };
  });

  app.patch('/api/me', async (req) => {
    const c = requireCtx(req);
    const b = z.object({ name: z.string().trim().min(2).max(80).optional(), currentPassword: z.string().optional(), newPassword: z.string().min(8).max(200).optional() }).parse(req.body);
    const data: { name?: string; passwordHash?: string } = {};
    if (b.name) data.name = b.name;
    if (b.newPassword) {
      if (!b.currentPassword || !(await verify(c.user.passwordHash, b.currentPassword))) throw badRequest('Senha atual incorreta');
      data.passwordHash = await hash(b.newPassword);
      await db.authSession.deleteMany({ where: { userId: c.user.id, NOT: { id: c.sessionId } } });
    }
    await db.user.update({ where: { id: c.user.id }, data });
    return { ok: true };
  });

  // ── 2FA (TOTP) ──
  app.post('/api/me/2fa/setup', async (req) => {
    const c = requireCtx(req);
    const secret = authenticator.generateSecret();
    await db.user.update({ where: { id: c.user.id }, data: { totpSecret: secret, totpEnabled: false } });
    return { secret, otpauth: authenticator.keyuri(c.user.email, 'NodeGate', secret) };
  });
  app.post('/api/me/2fa/enable', async (req) => {
    const c = requireCtx(req);
    const { code } = z.object({ code: z.string().trim() }).parse(req.body);
    if (!c.user.totpSecret || !authenticator.check(code, c.user.totpSecret)) throw badRequest('Código inválido');
    await db.user.update({ where: { id: c.user.id }, data: { totpEnabled: true } });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'auth.2fa_enabled', ip: req.ip });
    return { ok: true };
  });
  app.post('/api/me/2fa/disable', async (req) => {
    const c = requireCtx(req);
    const { code } = z.object({ code: z.string().trim() }).parse(req.body);
    if (!c.user.totpEnabled || !authenticator.check(code, c.user.totpSecret!)) throw badRequest('Código inválido');
    await db.user.update({ where: { id: c.user.id }, data: { totpEnabled: false, totpSecret: null } });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'auth.2fa_disabled', ip: req.ip });
    return { ok: true };
  });
}
