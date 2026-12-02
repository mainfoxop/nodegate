-- Licenças vitalícias do app Android (servidores próprios) e versões publicadas do APK.
CREATE TYPE "LicenseStatus" AS ENUM ('ACTIVE', 'REVOKED');

CREATE TABLE "License" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "LicenseStatus" NOT NULL DEFAULT 'ACTIVE',
    "updatesUntil" TIMESTAMP(3) NOT NULL,
    "deviceFingerprint" TEXT,
    "deviceLabel" TEXT,
    "activatedAt" TIMESTAMP(3),
    "lastCheckAt" TIMESTAMP(3),
    "lastIp" TEXT,
    "releasedAt" TIMESTAMP(3),
    "transfers" INTEGER NOT NULL DEFAULT 0,
    "stripePaymentIntent" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "License_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "License_key_key" ON "License"("key");
CREATE INDEX "License_userId_idx" ON "License"("userId");
CREATE INDEX "License_stripePaymentIntent_idx" ON "License"("stripePaymentIntent");
CREATE INDEX "License_deviceFingerprint_idx" ON "License"("deviceFingerprint");

CREATE TABLE "LicenseEvent" (
    "id" TEXT NOT NULL,
    "licenseId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "meta" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LicenseEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LicenseEvent_licenseId_createdAt_idx" ON "LicenseEvent"("licenseId", "createdAt");
ALTER TABLE "LicenseEvent" ADD CONSTRAINT "LicenseEvent_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "License"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AppRelease" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "versionCode" INTEGER NOT NULL,
    "buildTime" TIMESTAMP(3) NOT NULL,
    "file" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppRelease_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AppRelease_version_key" ON "AppRelease"("version");
