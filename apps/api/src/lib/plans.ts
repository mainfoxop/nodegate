/**
 * Catálogo de planos do lado do servidor — fonte da verdade dos limites e preços.
 * Espelha apps/web/src/lib/plans.ts (vitrine). Preços em centavos de real.
 * Os três eixos: telas cadastradas, usuários e acessos simultâneos (o que mais pesa).
 */
export type PlanId = 'solo' | 'team' | 'pro';
export type Interval = 'month' | 'year';

export interface Limits { devices: number; seats: number; connections: number }

export const PLANS: Record<PlanId, { name: string; limits: Limits; price: Record<Interval, number> }> = {
  solo: { name: 'Solo', limits: { devices: 10, seats: 1, connections: 1 }, price: { month: 5900, year: 47 * 12 * 100 } },
  team: { name: 'Team', limits: { devices: 50, seats: 5, connections: 2 }, price: { month: 14900, year: 119 * 12 * 100 } },
  pro: { name: 'Pro', limits: { devices: 200, seats: 15, connections: 5 }, price: { month: 29900, year: 239 * 12 * 100 } },
};

/** Teste grátis: limites do Team. */
export const TRIAL_LIMITS: Limits = PLANS.team.limits;

export const isPlanId = (v: string): v is PlanId => v in PLANS;

/** lookup_key do preço no Stripe: nodegate_<plano>_<intervalo>. */
export const lookupKey = (plan: PlanId, interval: Interval) => `nodegate_${plan}_${interval}`;

export function parseLookupKey(key?: string | null): { plan: PlanId; interval: Interval } | null {
  const m = /^nodegate_(solo|team|pro)_(month|year)$/.exec(key || '');
  return m ? { plan: m[1] as PlanId, interval: m[2] as Interval } : null;
}
