import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Membership, Organization, User } from '@prisma/client';
import { canControl, canManage, type Role } from '@nodegate/protocol';
import { db } from './db.js';
import { randomToken, sha256 } from './crypto.js';
import { config } from '../config.js';
import { forbidden, unauthorized } from './http.js';

export const COOKIE = 'ng_sess';

export interface Ctx {
  user: User;
  sessionId: string;
  org: Organization;
  membership: Membership;
  role: Role;
  /** Super admin que abriu esta sessão "como" o usuário (modo suporte). */
  impersonator: { id: string; name: string; email: string } | null;
}

declare module 'fastify' {
  interface FastifyRequest { ctx?: Ctx }
}

export async function createSession(reply: FastifyReply, req: FastifyRequest, userId: string, orgId: string | null, impersonatorId: string | null = null) {
  const token = randomToken();
  // Sessão de suporte ("entrar como") dura pouco: 2 horas.
  const expiresAt = new Date(Date.now() + (impersonatorId ? 2 * 3600_000 : config.sessionDays * 86400_000));
  await db.authSession.create({
    data: { userId, orgId, impersonatorId, tokenHash: sha256(token), expiresAt, ip: req.ip, userAgent: String(req.headers['user-agent'] || '').slice(0, 300) },
  });
  reply.setCookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: config.secureCookies, path: '/', domain: config.cookieDomain, expires: expiresAt,
  });
}

export async function loadCtx(req: FastifyRequest): Promise<Ctx | null> {
  const token = req.cookies[COOKIE];
  if (!token) return null;
  const s = await db.authSession.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date()) return null;
  const memberships = await db.membership.findMany({ where: { userId: s.userId }, include: { org: true }, orderBy: { createdAt: 'asc' } });
  const m = memberships.find((x) => x.orgId === s.orgId) ?? memberships[0];
  if (!m) return null;
  let impersonator: Ctx['impersonator'] = null;
  if (s.impersonatorId) {
    const a = await db.user.findUnique({ where: { id: s.impersonatorId }, select: { id: true, name: true, email: true, isPlatformAdmin: true } });
    // Se o admin perdeu o cargo, a sessão de suporte dele deixa de valer.
    if (!a?.isPlatformAdmin) return null;
    impersonator = { id: a.id, name: a.name, email: a.email };
  }
  return { user: s.user, sessionId: s.id, org: m.org, membership: m, role: m.role as Role, impersonator };
}

export function registerAuth(app: FastifyInstance) {
  app.decorateRequest('ctx', undefined);
  app.addHook('preHandler', async (req) => {
    if (req.url.startsWith('/api/')) req.ctx = (await loadCtx(req)) ?? undefined;
  });
}

export function requireCtx(req: FastifyRequest): Ctx {
  if (!req.ctx) throw unauthorized();
  return req.ctx;
}
export function requireControl(req: FastifyRequest): Ctx {
  const c = requireCtx(req);
  if (!canControl(c.role)) throw forbidden('Seu papel permite apenas visualizar');
  return c;
}
export function requireManage(req: FastifyRequest): Ctx {
  const c = requireCtx(req);
  if (!canManage(c.role)) throw forbidden('Apenas donos e administradores');
  return c;
}

/** Super admin da plataforma (painel /admin). Em modo "entrar como" o acesso ao admin fica bloqueado. */
export function requirePlatformAdmin(req: FastifyRequest): Ctx {
  const c = requireCtx(req);
  if (c.impersonator) throw forbidden('Saia do modo suporte para usar a administração');
  if (!c.user.isPlatformAdmin) throw forbidden('Área restrita à administração da plataforma');
  return c;
}

/** Filtro Prisma dos aparelhos visíveis para o membro (restrição por grupos). */
export function deviceScope(c: Ctx) {
  const groups = c.membership.groupIds;
  return groups.length ? { orgId: c.org.id, groupId: { in: groups } } : { orgId: c.org.id };
}
