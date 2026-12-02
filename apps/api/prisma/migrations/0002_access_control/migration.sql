-- Controle de acesso por aparelho e estado de autorização da sessão
ALTER TABLE "Device" ADD COLUMN "accessPassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Device" ADD COLUMN "accessConsent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RemoteSession" ADD COLUMN "authStatus" TEXT;
