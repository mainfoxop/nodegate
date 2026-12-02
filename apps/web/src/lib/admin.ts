/** Tipos e hooks do painel do super admin (/admin). Espelham apps/api/src/routes/admin.ts. */
'use client';
import useSWR from 'swr';
import { fetcher } from './api';

export interface Daily { day: string; n: number }
export interface OrgRef { id: string; name: string }

export interface Overview {
  totals: {
    orgs: number; users: number; devices: number; online: number; offline: number; orgs7d: number; orgs30d: number;
    sessionsActive: number; sessions24h: number; sessions7d: number; trialsActive: number; trialsExpired: number; paying: number; mrr: number;
  };
  byPlan: Record<string, number>;
  byPlatform: Record<string, number>;
  agentVersions: { version: string; n: number }[];
  series: { signups: Daily[]; pairings: Daily[]; sessions: Daily[] };
  trialsExpiring: { id: string; name: string; trialEndsAt: string }[];
  pastDue: { id: string; name: string; plan: string }[];
  relay: { ok: boolean; rooms: number; viewers: number; mbTotal: number };
  recent: { id: string; action: string; createdAt: string; org: OrgRef; userName: string | null; meta: Record<string, unknown> | null }[];
}

export interface Limits { devices: number; seats: number; connections: number }

export interface OrgRow {
  id: string; name: string; plan: string; subscriptionStatus: string | null; trialEndsAt: string | null; createdAt: string;
  limits: Limits; devices: number; online: number; members: number;
  owner: { id: string; name: string; email: string; lastLoginAt: string | null } | null;
  lastSessionAt: string | null; hasStripe: boolean;
}

export interface OrgDetail {
  org: OrgRow & { stripeCustomerId: string | null; stripeSubscriptionId: string | null; stripeCustomerUrl: string | null };
  stripe: { status: string; cancelAtPeriodEnd: boolean; amount: number; currency: string; interval: string; periodEnd: number | null; startedAt: number; url: string } | null;
  members: { id: string; role: string; groupIds: string[]; createdAt: string; user: { id: string; name: string; email: string; lastLoginAt: string | null; totpEnabled: boolean; isPlatformAdmin: boolean; createdAt: string } }[];
  invitations: { id: string; email: string; role: string; expiresAt: string }[];
  groups: { id: string; name: string; color: string; devices: number }[];
  devices: AdminDevice[];
  sessions: AdminSessionLite[];
  audit: { id: string; action: string; createdAt: string; userName: string | null; deviceId: string | null; meta: Record<string, unknown> | null; ip: string | null }[];
  usage: { sessions30d: number; daily: Daily[] };
}

export interface AdminDevice {
  id: string; name: string; platform: string; manufacturer?: string | null; model: string | null; osVersion: string | null; agentVersion: string | null; hostname: string | null;
  online: boolean; onlineSince: number | null; lastSeenAt: string | null; lastIp: string | null; createdAt: string;
  group?: { name: string; color: string } | null; org?: { id: string; name: string; plan: string }; tags?: string[];
  access?: { password: boolean; consent: boolean };
  telemetry?: { cpu?: number; memUsed?: number; memTotal?: number; uptime?: number; ipLocal?: string } | null;
}

export interface AdminSessionLite {
  id: string; startedAt: string; endedAt: string | null; endReason: string | null; kind: string; ip: string | null; authStatus: string | null;
  userName: string | null; device: { id: string; name: string; platform: string };
}

export interface AdminSession extends Omit<AdminSessionLite, 'userName'> {
  orgId: string; org: OrgRef; user: { id: string; name: string; email: string } | null;
  live: { viewers: number; device: boolean } | null;
}

export interface AdminUser {
  id: string; name: string; email: string; totpEnabled: boolean; isPlatformAdmin: boolean; createdAt: string; lastLoginAt: string | null; sessions: number;
  orgs: { id: string; name: string; plan: string; role: string }[];
}

export interface AdminAudit {
  id: string; action: string; createdAt: string; ip: string | null; deviceId: string | null; deviceName: string | null;
  org: OrgRef; user: { id: string; name: string; email: string } | null; meta: Record<string, unknown> | null;
}

export interface Billing {
  enabled: boolean; stripeUrl: string | null; mrr: number; arr: number; paying: number; canceled: number;
  pastDue: { id: string; name: string; plan: string }[];
  trials: { active: number; ended30d: number; converted30d: number };
  byPlan: Record<string, { n: number; mrr: number }>; byStatus: Record<string, number>; failedInvoices: number;
  invoices: { id: string; number: string | null; date: number; total: number; paid: number; status: string | null; url: string | null; org: OrgRef | null }[];
  plans: Record<string, { name: string; limits: Limits; price: { month: number; year: number } }>;
  subscriptions: { id: string; name: string; plan: string; status: string | null; devices: number; createdAt: string }[];
}

export interface SystemInfo {
  api: { node: string; uptimeSec: number; pid: number; env: string; rssMb: number; heapMb: number; agents: number };
  relay: { ok: boolean; rooms: number; viewers: number; mbTotal: number; url: string };
  db: { sizeMb: number; orgs: number; users: number; devices: number; sessions: number; audit: number; authSessions: number };
  config: { appUrl: string; publicApiUrl: string; cookieDomain: string | null; trialDays: number; sessionDays: number; billing: boolean; stripeMode: 'test' | 'live' | null; webhook: boolean; conversionWebhook: boolean; adminEmails: string[] };
  settings: { key: string; value: string; updatedAt: string; secret: boolean }[];
  announcement: { text: string; tone: 'info' | 'warn' | 'err'; url?: string; until?: string | null } | null;
}

/** Monta a query string ignorando valores vazios. */
export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const useOverview = () => useSWR<Overview>('/api/admin/overview', fetcher, { refreshInterval: 15000 });
export const useSystem = () => useSWR<SystemInfo>('/api/admin/system', fetcher, { refreshInterval: 10000 });
export const useBilling = () => useSWR<Billing>('/api/admin/billing', fetcher);
export const useOrg = (id: string) => useSWR<OrgDetail>(`/api/admin/orgs/${id}`, fetcher, { refreshInterval: 10000 });

/** Situação comercial da empresa, resumida num rótulo e num tom. */
export function orgStatus(o: { plan: string; subscriptionStatus: string | null; trialEndsAt: string | null }): { label: string; tone: 'ok' | 'warn' | 'err' | 'neutral' | 'brand' } {
  if (o.plan === 'trial') {
    const left = o.trialEndsAt ? Math.ceil((new Date(o.trialEndsAt).getTime() - Date.now()) / 86400_000) : null;
    if (left === null) return { label: 'Teste', tone: 'brand' };
    if (left <= 0) return { label: 'Teste vencido', tone: 'err' };
    return { label: `Teste · ${left} d`, tone: left <= 2 ? 'warn' : 'brand' };
  }
  if (o.plan === 'canceled') return { label: 'Cancelado', tone: 'neutral' };
  if (o.subscriptionStatus === 'past_due') return { label: 'Pagamento atrasado', tone: 'warn' };
  if (o.subscriptionStatus === 'trialing') return { label: 'Assinatura em teste', tone: 'brand' };
  if (o.subscriptionStatus && o.subscriptionStatus !== 'active') return { label: o.subscriptionStatus, tone: 'warn' };
  return { label: 'Ativa', tone: 'ok' };
}

export const SUB_STATUS_LABEL: Record<string, string> = {
  active: 'Ativa', trialing: 'Em teste', past_due: 'Atrasada', canceled: 'Cancelada', unpaid: 'Não paga', incomplete: 'Incompleta', incomplete_expired: 'Expirada',
  paused: 'Pausada', trial: 'Teste grátis', trial_expired: 'Teste vencido', none: 'Sem assinatura',
};
