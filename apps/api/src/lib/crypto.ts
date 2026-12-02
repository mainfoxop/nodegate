import crypto from 'node:crypto';
import { ticketPayload, type RelayRole } from '@nodegate/protocol';
import { config } from '../config.js';

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Código legível sem caracteres ambíguos (0/O, 1/I/L). */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function readableCode(len = 8): string {
  const b = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALFABETO[b[i] % ALFABETO.length];
  return s;
}

export function signTicket(role: RelayRole, sid: string, deviceId: string, ttlSec: number) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = crypto.createHmac('sha256', config.relaySecret).update(ticketPayload(role, sid, deviceId, exp)).digest('hex');
  return { sid, dev: deviceId, exp, sig };
}

export function relayUrl(role: RelayRole, sid: string, deviceId: string, ttlSec: number) {
  const t = signTicket(role, sid, deviceId, ttlSec);
  const q = new URLSearchParams({ sid: t.sid, dev: t.dev, exp: String(t.exp), sig: t.sig });
  return `${config.relayPublicUrl}/${role}?${q}`;
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
