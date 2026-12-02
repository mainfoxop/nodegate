/** Endpoints HTTP usados pelos agentes (vinculação, upload de miniatura). */
import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import { badRequest, unauthorized } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { authDevice } from '../gateway.js';
import { thumbPath } from './devices.js';
import { config } from '../config.js';
import { deviceLicenseIssue, verifyLicense } from '../lib/license-token.js';

const Info = z.object({
  platform: z.enum(['ANDROID_TV', 'ANDROID', 'WINDOWS']),
  manufacturer: z.string().max(80).optional(),
  model: z.string().max(80).optional(),
  osVersion: z.string().max(80).optional(),
  hostname: z.string().max(120).optional(),
  agentVersion: z.string().max(40),
}).passthrough();

const bearer = (h?: string) => (h?.startsWith('Bearer ') ? h.slice(7).trim() : null);

export async function agentRoutes(app: FastifyInstance) {
  app.post('/agent/v1/pair', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.object({ code: z.string().trim(), info: Info }).parse(req.body);
    // Servidor próprio: Android só pareia com licença válida (uma licença = um aparelho).
    const licIssue = deviceLicenseIssue(config.licenseMode, b.info.platform, b.info);
    if (licIssue) throw badRequest(licIssue, 'license_required');
    const code = b.code.toUpperCase().replace(/[^0-9A-Z]/g, '');
    const p = await db.pairingCode.findUnique({ where: { code } });
    if (!p || p.usedAt || p.expiresAt < new Date()) throw badRequest('Código inválido ou expirado', 'invalid_code');
    const org = await db.organization.findUniqueOrThrow({ where: { id: p.orgId } });
    if ((await db.device.count({ where: { orgId: org.id } })) >= org.deviceLimit) throw badRequest('Limite de aparelhos do plano atingido', 'device_limit');

    const lic = config.licenseMode === 'selfhosted' ? verifyLicense((b.info as { license?: { token?: string } }).license?.token) : null;
    if (lic) {
      // A mesma licença não pode estar em dois aparelhos deste servidor.
      const dup = await db.device.findFirst({ where: { info: { path: ['license', 'key'], equals: lic.k } }, select: { id: true, name: true } });
      if (dup) throw badRequest(`Esta licença já está em uso no aparelho "${dup.name}". Remova-o do painel antes.`, 'license_in_use');
      (b.info as Record<string, unknown>).license = { ...((b.info as Record<string, unknown>).license as object), key: lic.k };
    }

    const token = randomToken(32);
    const i = b.info;
    const name = i.hostname || [i.manufacturer, i.model].filter(Boolean).join(' ') || 'Aparelho';
    const device = await db.device.create({
      data: {
        orgId: org.id, groupId: p.groupId, name, platform: i.platform, manufacturer: i.manufacturer, model: i.model,
        osVersion: i.osVersion, hostname: i.hostname, agentVersion: i.agentVersion, info: i as object,
        tokenHash: sha256(token), lastIp: String(req.headers['x-real-ip'] || req.ip),
      },
    });
    await db.pairingCode.update({ where: { code }, data: { usedAt: new Date(), deviceId: device.id } });
    audit({ orgId: org.id, deviceId: device.id, action: 'device.paired', meta: { name, platform: i.platform }, ip: req.ip });
    return { deviceId: device.id, token, name, orgName: org.name, wsUrl: `${config.publicApiUrl.replace(/^http/, 'ws')}/agent/v1/ws` };
  });

  // Miniatura: corpo = JPEG cru
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: 2 * 1024 * 1024 }, (_req, body, done) => done(null, body));
  app.post('/agent/v1/thumbnail', async (req) => {
    const d = await authDevice(bearer(req.headers.authorization));
    if (!d) throw unauthorized();
    const buf = req.body as Buffer;
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8) throw badRequest('JPEG inválido');
    const p = thumbPath(d.id);
    await fs.promises.mkdir(path.dirname(p), { recursive: true });
    await fs.promises.writeFile(p + '.tmp', buf);
    await fs.promises.rename(p + '.tmp', p);
    await db.device.update({ where: { id: d.id }, data: { thumbnailAt: new Date() } });
    return { ok: true };
  });

  /** O agente confere se continua vinculado (antes de abrir o WS). */
  app.get('/agent/v1/me', async (req) => {
    const d = await authDevice(bearer(req.headers.authorization));
    if (!d) throw unauthorized();
    return { deviceId: d.id, name: d.name };
  });
}
