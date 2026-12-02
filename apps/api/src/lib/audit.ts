import type { Prisma } from '@prisma/client';
import { db } from './db.js';

export function audit(e: { orgId: string; userId?: string | null; deviceId?: string | null; action: string; meta?: Prisma.InputJsonValue; ip?: string | null }) {
  return db.auditLog.create({ data: { ...e, userId: e.userId ?? null, deviceId: e.deviceId ?? null, ip: e.ip ?? null } }).catch(() => {});
}
