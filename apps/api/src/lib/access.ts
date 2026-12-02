import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config.js';
import { db } from './db.js';
import { HttpError } from './http.js';

type Room = { sid: string; viewers: number; device: boolean };

/** Salas vivas no relay (quem está assistindo agora). null = relay inacessível. */
async function liveRooms(log?: FastifyBaseLogger): Promise<Room[] | null> {
  try {
    const r = await fetch(`${config.relayInternalUrl}/internal/rooms`, {
      headers: { 'x-relay-secret': config.relaySecret }, signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return ((await r.json()) as { rooms: Room[] }).rooms;
  } catch (e) {
    log?.warn({ err: (e as Error).message }, 'relay: lista de salas indisponível');
    return null;
  }
}

/**
 * Acessos simultâneos em uso pela organização: sessões dela com alguém assistindo agora.
 * Vários técnicos no MESMO aparelho contam como 1 acesso. `exceptDevice` ignora o aparelho
 * que está sendo aberto (reabrir/reconectar a mesma sessão não consome outro acesso).
 */
export async function activeAccesses(orgId: string, exceptDevice?: string, log?: FastifyBaseLogger): Promise<number | null> {
  const rooms = await liveRooms(log);
  if (!rooms) return null;
  const sids = rooms.filter((r) => r.viewers > 0).map((r) => r.sid);
  if (!sids.length) return 0;
  const sessions = await db.remoteSession.findMany({
    where: { orgId, id: { in: sids }, endedAt: null, ...(exceptDevice ? { deviceId: { not: exceptDevice } } : {}) },
    select: { deviceId: true },
  });
  return new Set(sessions.map((s) => s.deviceId)).size;
}

/** Barra o acesso se o teste acabou, a assinatura não está ativa ou os acessos simultâneos esgotaram. */
export async function assertCanAccess(orgId: string, deviceId: string, log?: FastifyBaseLogger) {
  const org = await db.organization.findUniqueOrThrow({ where: { id: orgId } });
  if (org.plan === 'trial' && org.trialEndsAt && org.trialEndsAt.getTime() < Date.now()) {
    throw new HttpError(402, 'Seu teste grátis terminou. Escolha um plano para continuar acessando seus aparelhos.', 'trial_expired');
  }
  if (org.connectionLimit <= 0) {
    throw new HttpError(402, 'Sua assinatura não está ativa. Escolha um plano para voltar a acessar seus aparelhos.', 'subscription_required');
  }
  const inUse = await activeAccesses(orgId, deviceId, log);
  // Relay fora do ar: não bloqueia o técnico por falha nossa.
  if (inUse !== null && inUse >= org.connectionLimit) {
    const n = org.connectionLimit;
    throw new HttpError(409,
      `Seu plano permite ${n} acesso${n > 1 ? 's' : ''} simultâneo${n > 1 ? 's' : ''} e ${n > 1 ? 'todos estão' : 'ele está'} em uso. Encerre outra sessão ou faça upgrade do plano.`,
      'concurrent_limit');
  }
}
