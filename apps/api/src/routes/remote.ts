import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { requireControl, requireCtx } from '../lib/auth.js';
import { randomToken, relayUrl, safeEqual, signTicket } from '../lib/crypto.js';
import { HttpError, notFound } from '../lib/http.js';
import { deviceLicenseIssue } from '../lib/license-token.js';
import { audit } from '../lib/audit.js';
import { fireCommand, isOnline, sendCommand } from '../gateway.js';
import { getDevice } from './devices.js';
import { config } from '../config.js';
import { assertCanAccess } from '../lib/access.js';

const DEVICE_TICKET_TTL = 120; // o aparelho pode demorar (pedir permissão de captura etc.)
const VIEWER_TICKET_TTL = 30;

interface StartExtras {
  viewer?: { name: string; email: string };
  auth?: { password?: string; otp?: string };
}

/** Pede ao aparelho para entrar na sala `sid` do relay. */
async function pushStart(deviceId: string, sid: string, extras: StartExtras = {}) {
  const dev = await db.device.findUnique({ where: { id: deviceId }, select: { platform: true, info: true } });
  if (!dev || deviceLicenseIssue(config.licenseMode, dev.platform, dev.info)) return false;
  const t = signTicket('device', sid, deviceId, DEVICE_TICKET_TTL);
  const params = { relayUrl: `${config.relayPublicUrl}/device`, sid: t.sid, dev: t.dev, exp: t.exp, sig: t.sig, ...extras };
  // Não assistido pode exigir espera na tela do aparelho: o agente confirma o recebimento rápido
  // e decide a autorização depois (evento remote_auth), então não bloqueamos aqui.
  try {
    await sendCommand(deviceId, 'remote_start', params, 8000);
    return true;
  } catch {
    return fireCommand(deviceId, 'remote_start', params);
  }
}

export async function remoteRoutes(app: FastifyInstance) {
  /**
   * Inicia (ou reaproveita) uma sessão remota do aparelho.
   * Reaproveitar o sid ativo faz reconexões/novas abas caírem na mesma sala.
   */
  app.post('/api/devices/:id/remote', async (req) => {
    const c = requireControl(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    const b = z.object({ password: z.string().max(128).optional(), otp: z.string().max(16).optional() }).parse(req.body ?? {});
    // Servidor próprio: aparelho Android precisa de licença válida.
    const licIssue = deviceLicenseIssue(config.licenseMode, d.platform, d.info);
    if (licIssue) throw new HttpError(402, licIssue, 'license_required');
    // Plano: teste vencido, assinatura inativa ou acessos simultâneos esgotados.
    await assertCanAccess(c.org.id, d.id, req.log);
    let s = await db.remoteSession.findFirst({
      where: { deviceId: d.id, endedAt: null, startedAt: { gt: new Date(Date.now() - 12 * 3600_000) } },
      orderBy: { startedAt: 'desc' },
    });
    if (!s) {
      s = await db.remoteSession.create({ data: { id: randomToken(18), orgId: c.org.id, deviceId: d.id, userId: c.user.id, ip: req.ip } });
      audit({ orgId: c.org.id, userId: c.user.id, deviceId: d.id, action: 'remote.started', meta: { sid: s.id }, ip: req.ip });
    }
    // Nova tentativa de autorização a cada pedido (senha/otp/consentimento recomeçam).
    await db.remoteSession.update({ where: { id: s.id }, data: { authStatus: null } }).catch(() => {});
    const viewer = { name: c.user.name, email: c.user.email };
    const auth = b.password || b.otp ? { password: b.password, otp: b.otp } : undefined;
    const delivered = isOnline(d.id) ? await pushStart(d.id, s.id, { viewer, auth }) : false;
    return {
      sid: s.id, viewerUrl: relayUrl('viewer', s.id, d.id, VIEWER_TICKET_TTL), delivered, online: isOnline(d.id),
      access: { password: d.accessPassword, consent: d.accessConsent },
    };
  });

  /** Estado da autorização (senha/consentimento) desta sessão, para o painel reagir. */
  app.get('/api/remote/:sid/state', async (req) => {
    const c = requireCtx(req);
    const s = await db.remoteSession.findFirst({ where: { id: (req.params as { sid: string }).sid, orgId: c.org.id } });
    if (!s) throw notFound('Sessão encerrada');
    return { authStatus: s.authStatus, ended: !!s.endedAt };
  });

  /** Reenvia o pedido ao aparelho (ele caiu/reiniciou) mantendo o mesmo sid. */
  app.post('/api/remote/:sid/ensure', async (req) => {
    const c = requireControl(req);
    const s = await db.remoteSession.findFirst({ where: { id: (req.params as { sid: string }).sid, orgId: c.org.id, endedAt: null } });
    if (!s) throw notFound('Sessão encerrada');
    await getDevice(c, s.deviceId);
    return { delivered: isOnline(s.deviceId) ? await pushStart(s.deviceId, s.id) : false };
  });

  /** Novo ticket do visualizador (reconexão). */
  app.get('/api/remote/:sid/ticket', async (req) => {
    const c = requireCtx(req);
    const s = await db.remoteSession.findFirst({ where: { id: (req.params as { sid: string }).sid, orgId: c.org.id, endedAt: null } });
    if (!s) throw notFound('Sessão encerrada');
    await getDevice(c, s.deviceId);
    return { viewerUrl: relayUrl('viewer', s.id, s.deviceId, VIEWER_TICKET_TTL) };
  });

  app.post('/api/remote/:sid/stop', async (req) => {
    const c = requireCtx(req);
    const s = await db.remoteSession.findFirst({ where: { id: (req.params as { sid: string }).sid, orgId: c.org.id } });
    if (!s) return { ok: true };
    fireCommand(s.deviceId, 'remote_stop', { sid: s.id });
    if (!s.endedAt) {
      await db.remoteSession.update({ where: { id: s.id }, data: { endedAt: new Date(), endReason: 'user' } });
      audit({
        orgId: c.org.id, userId: c.user.id, deviceId: s.deviceId, action: 'remote.ended',
        meta: { sid: s.id, secs: Math.round((Date.now() - s.startedAt.getTime()) / 1000) }, ip: req.ip,
      });
    }
    return { ok: true };
  });

  app.get('/api/sessions', async (req) => {
    const c = requireCtx(req);
    const q = z.object({ deviceId: z.string().optional(), take: z.coerce.number().min(1).max(200).default(50) }).parse(req.query);
    const list = await db.remoteSession.findMany({
      where: { orgId: c.org.id, ...(q.deviceId ? { deviceId: q.deviceId } : {}) },
      orderBy: { startedAt: 'desc' }, take: q.take,
      include: { device: { select: { id: true, name: true, platform: true } } },
    });
    const users = await db.user.findMany({ where: { id: { in: list.map((s) => s.userId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
    const byId = new Map(users.map((u) => [u.id, u.name]));
    return { sessions: list.map((s) => ({ ...s, userName: s.userId ? byId.get(s.userId) ?? null : null })) };
  });

  /** Eventos do relay (fim de sala etc.), autenticados pelo segredo compartilhado. */
  app.post('/internal/relay-event', async (req, reply) => {
    const h = String(req.headers['x-relay-secret'] || '');
    if (!safeEqual(h, config.relaySecret)) return reply.code(401).send();
    const b = z.object({ ev: z.string(), sid: z.string(), secs: z.number().optional(), mb: z.number().optional() }).parse(req.body);
    if (b.ev === 'session_end') {
      await db.remoteSession.updateMany({ where: { id: b.sid, endedAt: null }, data: { endedAt: new Date(), endReason: 'idle' } });
    }
    return { ok: true };
  });
}
