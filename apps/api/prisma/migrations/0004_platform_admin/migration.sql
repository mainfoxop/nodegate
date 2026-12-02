-- Painel do super admin: sessão aberta "como" um cliente (suporte) guarda quem é o admin por trás.
ALTER TABLE "AuthSession" ADD COLUMN "impersonatorId" TEXT;
CREATE INDEX "Organization_createdAt_idx" ON "Organization"("createdAt");
CREATE INDEX "Device_lastSeenAt_idx" ON "Device"("lastSeenAt");
CREATE INDEX "RemoteSession_startedAt_idx" ON "RemoteSession"("startedAt");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
