-- Limite de acessos simultâneos por organização + configurações do sistema
ALTER TABLE "Organization" ADD COLUMN "connectionLimit" INTEGER NOT NULL DEFAULT 2;

-- Teste grátis passa a ter os limites do plano Team (50 telas · 5 usuários · 2 acessos simultâneos)
UPDATE "Organization" SET "deviceLimit" = GREATEST("deviceLimit", 50), "seatLimit" = GREATEST("seatLimit", 5) WHERE "plan" = 'trial';
-- Contas internas/de teste com limites altos continuam ilimitadas
UPDATE "Organization" SET "connectionLimit" = 1000 WHERE "deviceLimit" >= 10000;

CREATE TABLE "Setting" (
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);
