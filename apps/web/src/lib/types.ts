import type { Platform, Role, Telemetry, DeviceInfo } from '@nodegate/protocol';

export interface Announcement { text: string; tone: 'info' | 'warn' | 'err'; url?: string; until?: string | null }

export interface Me {
  user: { id: string; name: string; email: string; totpEnabled: boolean; isPlatformAdmin: boolean };
  /** Super admin que está "entrando como" este usuário (modo suporte). */
  impersonator: { id: string; name: string; email: string } | null;
  /** Aviso global definido pela administração da plataforma. */
  announcement: Announcement | null;
  org: { id: string; name: string; plan: string; deviceLimit: number; seatLimit: number; connectionLimit: number; trialEndsAt: string | null; subscriptionStatus: string | null };
  role: Role;
  orgs: { id: string; name: string; role: Role }[];
}

export interface Device {
  id: string;
  name: string;
  platform: Platform;
  manufacturer: string | null;
  model: string | null;
  osVersion: string | null;
  agentVersion: string | null;
  hostname: string | null;
  tags: string[];
  notes: string | null;
  group: { id: string; name: string; color: string } | null;
  online: boolean;
  onlineSince: number | null;
  lastSeenAt: string | null;
  lastIp: string | null;
  telemetry: Telemetry | null;
  info: DeviceInfo | null;
  thumbnailAt: string | null;
  showSessionBanner: boolean;
  createdAt: string;
}

export interface Group { id: string; name: string; color: string; devices: number }

export interface AuditEntry {
  id: string; action: string; meta: Record<string, unknown> | null; ip: string | null; createdAt: string;
  userName: string | null; deviceName: string | null; deviceId: string | null;
}
