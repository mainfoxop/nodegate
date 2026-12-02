/** Configurações da plataforma guardadas na tabela Setting (chave → JSON/texto). */
import { db } from './db.js';

export interface Announcement {
  text: string;
  tone: 'info' | 'warn' | 'err';
  /** Link opcional ("Saiba mais"). */
  url?: string;
  /** ISO. Depois disso o aviso some sozinho. */
  until?: string | null;
}

export const ANNOUNCEMENT_KEY = 'announcement';

/** Chaves que nunca saem da API (segredos). */
export const SECRET_KEYS = new Set(['stripe_webhook_secret']);

export async function getSetting(key: string): Promise<string | null> {
  return (await db.setting.findUnique({ where: { key } }))?.value ?? null;
}
export async function setSetting(key: string, value: string | null) {
  if (value === null) { await db.setting.deleteMany({ where: { key } }); return; }
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

let annCache: { at: number; value: Announcement | null } | null = null;
/** Aviso global exibido no topo do painel de todos os clientes (cache de 30 s). */
export async function getAnnouncement(): Promise<Announcement | null> {
  if (annCache && annCache.at > Date.now() - 30_000) return annCache.value;
  let value: Announcement | null = null;
  try {
    const raw = await getSetting(ANNOUNCEMENT_KEY);
    if (raw) {
      const a = JSON.parse(raw) as Announcement;
      if (a.text && (!a.until || new Date(a.until).getTime() > Date.now())) value = a;
    }
  } catch { value = null; }
  annCache = { at: Date.now(), value };
  return value;
}
export function invalidateAnnouncement() { annCache = null; }
