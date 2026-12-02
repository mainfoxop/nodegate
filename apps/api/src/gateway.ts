/**
 * Gateway dos agentes: WebSocket persistente aparelho ⇄ API.
 * - presença (online = conectado aqui)
 * - telemetria periódica
 * - comandos com resposta (cmd → resp, por id)
 */
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import crypto from 'node:crypto';
import type { AgentCommandName, AgentToServer, ServerToAgent, AgentSettings } from '@nodegate/protocol';
import { PROTOCOL_VERSION } from '@nodegate/protocol';
import { db } from './lib/db.js';
import { sha256 } from './lib/crypto.js';
import { relayHost } from './config.js';
import { verifyLicense } from './lib/license-token.js';
import { HttpError } from './lib/http.js';

interface Conn {
  ws: WebSocket;
  deviceId: string;
  orgId: string;
  connectedAt: number;
  alive: boolean;
}

const conns = new Map<string, Conn>();
const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();

export const isOnline = (deviceId: string) => conns.has(deviceId);
export const onlineSince = (deviceId: string) => conns.get(deviceId)?.connectedAt ?? null;
export const onlineCount = () => conns.size;
/** Ids de todos os aparelhos conectados agora (painel do super admin). */
export const onlineIds = () => [...conns.keys()];
/** Aparelhos online por organização. */
export function onlineByOrg(): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of conns.values()) m.set(c.orgId, (m.get(c.orgId) ?? 0) + 1);
  return m;
}

function send(ws: WebSocket, msg: ServerToAgent) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

export function agentSettings(d: { showSessionBanner: boolean }): AgentSettings {
  return { showSessionBanner: d.showSessionBanner, allowedRelayHosts: [relayHost] };
}

export function pushSettings(deviceId: string, settings: AgentSettings) {
  const c = conns.get(deviceId);
  if (c) send(c.ws, { t: 'settings', settings });
}

/** Envia comando e aguarda a resposta do aparelho. */
export function sendCommand<T = unknown>(deviceId: string, name: AgentCommandName, params?: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const c = conns.get(deviceId);
  if (!c) return Promise.reject(new HttpError(409, 'Aparelho offline', 'device_offline'));
  const id = crypto.randomUUID();
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new HttpError(504, 'O aparelho não respondeu a tempo', 'device_timeout'));
    }, timeoutMs);
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
    send(c.ws, { t: 'cmd', id, name, params });
  });
}

/** Envia comando sem esperar resposta. */
export function fireCommand(deviceId: string, name: AgentCommandName, params?: Record<string, unknown>) {
  const c = conns.get(deviceId);
  if (!c) return false;
  send(c.ws, { t: 'cmd', id: crypto.randomUUID(), name, params });
  return true;
}

export function disconnectDevice(deviceId: string, unpaired = false) {
  const c = conns.get(deviceId);
  if (!c) return;
  if (unpaired) send(c.ws, { t: 'unpaired' });
  c.ws.close(4003, unpaired ? 'unpaired' : 'closed');
}

function bearer(h: string | undefined, q: unknown): string | null {
  if (h?.startsWith('Bearer ')) return h.slice(7).trim();
  if (typeof q === 'string' && q) return q;
  return null;
}

export async function authDevice(token: string | null) {
  if (!token) return null;
  return db.device.findUnique({ where: { tokenHash: sha256(token) } });
}

export function registerGateway(app: FastifyInstance) {
  app.get('/agent/v1/ws', { websocket: true }, async (socket, req) => {
    const token = bearer(req.headers.authorization, (req.query as Record<string, unknown>).token);
    const device = await authDevice(token);
    if (!device) {
      send(socket, { t: 'unpaired' });
      socket.close(4001, 'unauthorized');
      return;
    }

    // Uma conexão por aparelho: a nova substitui a antiga.
    const old = conns.get(device.id);
    if (old) { try { old.ws.close(4000, 'replaced'); } catch { /* */ } }

    const conn: Conn = { ws: socket, deviceId: device.id, orgId: device.orgId, connectedAt: Date.now(), alive: true };
    conns.set(device.id, conn);
    const ip = String(req.headers['x-real-ip'] || req.ip);
    await db.device.update({ where: { id: device.id }, data: { lastSeenAt: new Date(), lastIp: ip } }).catch(() => {});

    send(socket, {
      t: 'welcome', deviceId: device.id, name: device.name, serverTime: Date.now(),
      telemetryIntervalSec: 30, settings: agentSettings(device),
    });

    socket.on('pong', () => { conn.alive = true; });

    socket.on('message', async (raw, isBinary) => {
      if (isBinary) return;
      const s = raw.toString();
      if (s.length > 256 * 1024) return;
      let m: AgentToServer;
      try { m = JSON.parse(s); } catch { return; }
      conn.alive = true;
      switch (m.t) {
        case 'hello': {
          const i = m.info;
          const lic = verifyLicense(i.license?.token);
          if (lic) i.license = { ...i.license, key: lic.k };
          await db.device.update({
            where: { id: device.id },
            data: {
              platform: i.platform, manufacturer: i.manufacturer, model: i.model, osVersion: i.osVersion,
              agentVersion: i.agentVersion, hostname: i.hostname, info: i as object, lastSeenAt: new Date(),
              accessPassword: i.access?.password ?? false, accessConsent: i.access?.consent ?? false,
            },
          }).catch(() => {});
          if (m.protocol !== PROTOCOL_VERSION) app.log.warn({ deviceId: device.id, protocol: m.protocol }, 'agente com protocolo diferente');
          break;
        }
        case 'telemetry':
          await db.device.update({ where: { id: device.id }, data: { telemetry: m.data as object, lastSeenAt: new Date() } }).catch(() => {});
          break;
        case 'resp': {
          const p = pending.get(m.id);
          if (!p) break;
          pending.delete(m.id);
          clearTimeout(p.timer);
          if (m.ok) p.resolve(m.data ?? {});
          // Recusa do próprio aparelho (pedir senha, permissão desligada, pasta não liberada…): 403 com o código.
          else p.reject(m.code ? new HttpError(403, m.error || 'O aparelho recusou o comando', m.code)
            : new HttpError(502, m.error || 'O aparelho recusou o comando', 'device_error'));
          break;
        }
        case 'event':
          app.log.info({ deviceId: device.id, ev: m.ev }, 'evento do agente');
          // Autorização da sessão remota decidida no aparelho (senha/consentimento/recusa).
          if (m.ev === 'remote_auth') {
            const d = (m.data ?? {}) as { sid?: string; status?: string };
            if (d.sid && d.status) {
              await db.remoteSession.updateMany({
                where: { id: d.sid, deviceId: device.id, endedAt: null },
                data: { authStatus: d.status },
              }).catch(() => {});
            }
          } else if (m.ev === 'remote_end') {
            // O usuário encerrou a sessão na tela do próprio aparelho.
            const d = (m.data ?? {}) as { sid?: string };
            if (d.sid) {
              await db.remoteSession.updateMany({
                where: { id: d.sid, deviceId: device.id, endedAt: null },
                data: { endedAt: new Date(), endReason: 'device', authStatus: 'denied' },
              }).catch(() => {});
            }
          }
          break;
      }
    });

    socket.on('close', () => {
      if (conns.get(device.id) === conn) conns.delete(device.id);
      db.device.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
    });
  });

  // Mantém conexões vivas e derruba as mortas (NAT/rede caída).
  const t = setInterval(() => {
    for (const c of conns.values()) {
      if (!c.alive) { try { c.ws.terminate(); } catch { /* */ } continue; }
      c.alive = false;
      try { c.ws.ping(); } catch { /* */ }
    }
  }, 25000);
  app.addHook('onClose', async () => clearInterval(t));
}
