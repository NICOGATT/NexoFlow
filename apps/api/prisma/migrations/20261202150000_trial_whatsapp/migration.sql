-- Prueba gratis y WhatsApp conectado por QR (Evolution API).
ALTER TYPE "AccountStatus" ADD VALUE 'TRIALING' BEFORE 'PENDING_PAYMENT';

ALTER TABLE "Organization"
  ADD COLUMN "trialEndsAt" TIMESTAMP(3),
  ADD COLUMN "whatsappInstance" TEXT,
  ADD COLUMN "whatsappNumber" TEXT,
  ADD COLUMN "whatsappConnectedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Organization_whatsappInstance_key" ON "Organization"("whatsappInstance");
