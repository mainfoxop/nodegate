import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { Device } from '@prisma/client';
import type { AgentCommandName } from '@nodegate/protocol';
import { db } from '../lib/db.js';
import { deviceScope, requireControl, requireCtx, requireManage, type Ctx } from '../lib/auth.js';
import { readableCode } from '../lib/crypto.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { agentSettings, disconnectDevice, fireCommand, isOnline, onlineSince, pushSettings, sendCommand } from '../gateway.js';
import { config } from '../config.js';

export const thumbPath = (deviceId: string) => path.join(config.dataDir, 'thumbs', `${deviceId}.jpg`);

export function publicDevice(d: Device & { group?: { id: string; name: string; color: string } | null }) {
  return {
    id: d.id, name: d.name, platform: d.platform, manufacturer: d.manufacturer, model: d.model,
    osVersion: d.osVersion, agentVersion: d.agentVersion, hostname: d.hostname, tags: d.tags, notes: d.notes,
    group: d.group ? { id: d.group.id, name: d.group.name, color: d.group.color } : null,
    online: isOnline(d.id), onlineSince: onlineSince(d.id), lastSeenAt: d.lastSeenAt, lastIp: d.lastIp,
    telemetry: d.telemetry, info: d.info, thumbnailAt: d.thumbnailAt, showSessionBanner: d.showSessionBanner, createdAt: d.createdAt,
    access: { password: d.accessPassword, consent: d.accessConsent },
  };
}

export async function getDevice(c: Ctx, id: string) {
  const d = await db.device.findFirst({ where: { id, ...deviceScope(c) }, include: { group: true } });
  if (!d) throw notFound('Aparelho não encontrado');
  return d;
}

/** Comandos que o painel pode mandar e quem pode mandar. */
const COMMANDS: Partial<Record<AgentCommandName, 'control' | 'manage'>> = {
  screenshot: 'control', reboot: 'control', screen_on: 'control', screen_off: 'control', set_volume: 'control',
  open_app: 'control', stop_app: 'control', list_apps: 'control', install_apk: 'manage', uninstall_app: 'manage',
  list_files: 'control', delete_file: 'control', open_file: 'control', shell: 'manage', message: 'control', get_info: 'control', enable_control: 'control',
  update_agent: 'manage',
};

/**
 * Parâmetros que vão ao aparelho: quem está pedindo (o aparelho registra e mostra no app) e,
 * se informada, a senha de acesso. "_viewer"/"_auth" vindos do navegador são descartados.
 */
function withViewer(c: { user: { name: string; email: string } }, params?: Record<string, unknown>, auth?: { password: string }) {
  const p: Record<string, unknown> = publicParams(params) ?? {};
  p._viewer = { name: c.user.name, email: c.user.email };
  if (auth?.password) p._auth = { password: auth.password };
  return p;
}

function publicParams(params?: Record<string, unknown>) {
  if (!params) return undefined;
  const { _viewer: _v, _auth: _a, ...rest } = params;
  return rest;
}

export async function deviceRoutes(app: FastifyInstance) {
  // ───────── Lista / detalhe ─────────
  app.get('/api/devices', async (req) => {
    const c = requireCtx(req);
    const q = z.object({ q: z.string().optional(), group: z.string().optional(), status: z.enum(['online', 'offline']).optional(), platform: z.string().optional(), tag: z.string().optional() }).parse(req.query);
    const where: Record<string, unknown> = { ...deviceScope(c) };
    if (q.group) where.groupId = q.group === 'none' ? null : q.group;
    if (q.platform) where.platform = q.platform;
    if (q.tag) where.tags = { has: q.tag };
    if (q.q) where.OR = [
      { name: { contains: q.q, mode: 'insensitive' } }, { model: { contains: q.q, mode: 'insensitive' } },
      { hostname: { contains: q.q, mode: 'insensitive' } }, { lastIp: { contains: q.q } }, { tags: { has: q.q } },
    ];
    let list = (await db.device.findMany({ where, include: { group: true }, orderBy: { name: 'asc' } })).map(publicDevice);
    if (q.status) list = list.filter((d) => d.online === (q.status === 'online'));
    return { devices: list, limit: c.org.deviceLimit };
  });

  app.get('/api/devices/:id', async (req) => {
    const c = requireCtx(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    return { device: publicDevice(d) };
  });

  app.patch('/api/devices/:id', async (req) => {
    const c = requireManage(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    const b = z.object({
      name: z.string().trim().min(1).max(80).optional(),
      groupId: z.string().nullable().optional(),
      tags: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
      notes: z.string().max(2000).nullable().optional(),
      showSessionBanner: z.boolean().optional(),
    }).parse(req.body);
    if (b.groupId && !(await db.deviceGroup.findFirst({ where: { id: b.groupId, orgId: c.org.id } }))) throw badRequest('Grupo inválido');
    const u = await db.device.update({ where: { id: d.id }, data: b, include: { group: true } });
    if (b.showSessionBanner !== undefined) pushSettings(d.id, agentSettings(u));
    audit({ orgId: c.org.id, userId: c.user.id, deviceId: d.id, action: 'device.updated', meta: b, ip: req.ip });
    return { device: publicDevice(u) };
  });

  app.delete('/api/devices/:id', async (req) => {
    const c = requireManage(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    disconnectDevice(d.id, true);
    await db.device.delete({ where: { id: d.id } });
    fs.rm(thumbPath(d.id), { force: true }, () => {});
    audit({ orgId: c.org.id, userId: c.user.id, deviceId: d.id, action: 'device.removed', meta: { name: d.name }, ip: req.ip });
    return { ok: true };
  });

  // Ações em massa (mover de grupo, tags, remover, comando)
  app.post('/api/devices/bulk', async (req) => {
    const c = requireControl(req);
    const b = z.object({
      ids: z.array(z.string()).min(1).max(500),
      action: z.enum(['move', 'add_tag', 'remove_tag', 'command']),
      groupId: z.string().nullable().optional(),
      tag: z.string().trim().max(30).optional(),
      command: z.string().optional(),
      params: z.record(z.unknown()).optional(),
    }).parse(req.body);
    const devices = await db.device.findMany({ where: { id: { in: b.ids }, ...deviceScope(c) } });
    if (b.action !== 'command' && c.role !== 'OWNER' && c.role !== 'ADMIN') throw forbidden();
    let done = 0;
    for (const d of devices) {
      if (b.action === 'move') { await db.device.update({ where: { id: d.id }, data: { groupId: b.groupId ?? null } }); done++; }
      else if (b.action === 'add_tag' && b.tag) { if (!d.tags.includes(b.tag)) await db.device.update({ where: { id: d.id }, data: { tags: [...d.tags, b.tag] } }); done++; }
      else if (b.action === 'remove_tag' && b.tag) { await db.device.update({ where: { id: d.id }, data: { tags: d.tags.filter((t) => t !== b.tag) } }); done++; }
      else if (b.action === 'command') {
        const name = b.command as AgentCommandName;
        const need = COMMANDS[name];
        if (!need || (need === 'manage' && c.role !== 'OWNER' && c.role !== 'ADMIN')) throw forbidden('Comando não permitido');
        if (fireCommand(d.id, name, withViewer(c, b.params))) done++;
      }
    }
    audit({ orgId: c.org.id, userId: c.user.id, action: `device.bulk.${b.action}`, meta: { n: devices.length, done, command: b.command ?? null, tag: b.tag ?? null }, ip: req.ip });
    return { ok: true, total: devices.length, done };
  });

  // ───────── Comandos ─────────
  app.post('/api/devices/:id/command', async (req) => {
    const c = requireControl(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    const b = z.object({
      name: z.string(), params: z.record(z.unknown()).optional(), wait: z.boolean().default(true),
      // Senha de acesso do computador (fixa ou variável): só repassada ao aparelho, que confere. Nunca gravada.
      auth: z.object({ password: z.string().max(200) }).optional(),
    }).parse(req.body);
    const name = b.name as AgentCommandName;
    const need = COMMANDS[name];
    if (!need) throw badRequest('Comando desconhecido');
    if (need === 'manage' && c.role !== 'OWNER' && c.role !== 'ADMIN') throw forbidden('Apenas donos e administradores');
    const params = withViewer(c, b.params, b.auth);
    audit({ orgId: c.org.id, userId: c.user.id, deviceId: d.id, action: `device.cmd.${name}`, meta: name === 'shell' ? { cmd: String(b.params?.cmd ?? '').slice(0, 500) } : (publicParams(b.params) as object | undefined), ip: req.ip });
    if (!b.wait) return { ok: fireCommand(d.id, name, params) };
    const timeout = name === 'shell' ? 60000 : name === 'install_apk' ? 120000 : 20000;
    const data = await sendCommand(d.id, name, params, timeout);
    return { ok: true, data };
  });

  // ───────── Miniatura ─────────
  app.get('/api/devices/:id/thumbnail', async (req, reply) => {
    const c = requireCtx(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    const p = thumbPath(d.id);
    if (!fs.existsSync(p)) return reply.code(404).send();
    reply.header('cache-control', 'private, max-age=5').type('image/jpeg');
    return reply.send(fs.createReadStream(p));
  });

  app.post('/api/devices/:id/thumbnail/refresh', async (req) => {
    const c = requireCtx(req);
    const d = await getDevice(c, (req.params as { id: string }).id);
    return { ok: fireCommand(d.id, 'screenshot', { maxSide: 640 }) };
  });

  // ───────── Grupos ─────────
  app.get('/api/groups', async (req) => {
    const c = requireCtx(req);
    const groups = await db.deviceGroup.findMany({ where: { orgId: c.org.id }, orderBy: { name: 'asc' }, include: { _count: { select: { devices: true } } } });
    return { groups: groups.map((g) => ({ id: g.id, name: g.name, color: g.color, devices: g._count.devices })) };
  });
  const Group = z.object({ name: z.string().trim().min(1).max(60), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() });
  app.post('/api/groups', async (req) => {
    const c = requireManage(req);
    const g = await db.deviceGroup.create({ data: { ...Group.parse(req.body), orgId: c.org.id } });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'group.created', meta: { name: g.name }, ip: req.ip });
    return { group: g };
  });
  app.patch('/api/groups/:id', async (req) => {
    const c = requireManage(req);
    const id = (req.params as { id: string }).id;
    const r = await db.deviceGroup.updateMany({ where: { id, orgId: c.org.id }, data: Group.partial().parse(req.body) });
    if (!r.count) throw notFound();
    return { ok: true };
  });
  app.delete('/api/groups/:id', async (req) => {
    const c = requireManage(req);
    const id = (req.params as { id: string }).id;
    const r = await db.deviceGroup.deleteMany({ where: { id, orgId: c.org.id } });
    if (!r.count) throw notFound();
    audit({ orgId: c.org.id, userId: c.user.id, action: 'group.removed', meta: { id }, ip: req.ip });
    return { ok: true };
  });

  // ───────── Vinculação ─────────
  app.post('/api/pairing-codes', async (req) => {
    const c = requireManage(req);
    const { groupId } = z.object({ groupId: z.string().nullable().optional() }).parse(req.body ?? {});
    const count = await db.device.count({ where: { orgId: c.org.id } });
    if (count >= c.org.deviceLimit) throw badRequest(`Seu plano permite ${c.org.deviceLimit} aparelhos. Faça upgrade para adicionar mais.`, 'device_limit');
    const code = readableCode(8);
    const expiresAt = new Date(Date.now() + 24 * 3600_000);
    await db.pairingCode.create({ data: { code, orgId: c.org.id, groupId: groupId ?? null, createdBy: c.user.id, expiresAt } });
    audit({ orgId: c.org.id, userId: c.user.id, action: 'pairing.code_created', ip: req.ip });
    return { code, display: `${code.slice(0, 4)}-${code.slice(4)}`, expiresAt };
  });

  app.get('/api/pairing-codes/:code', async (req) => {
    const c = requireCtx(req);
    const p = await db.pairingCode.findFirst({ where: { code: (req.params as { code: string }).code, orgId: c.org.id } });
    if (!p) throw notFound();
    return { usedAt: p.usedAt, deviceId: p.deviceId, expiresAt: p.expiresAt };
  });
}
