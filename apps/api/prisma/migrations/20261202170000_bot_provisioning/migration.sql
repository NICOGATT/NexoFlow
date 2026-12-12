-- Bot de turnos por cliente: datos del negocio, webhook de su workflow y su calendario.
ALTER TABLE "Organization"
  ADD COLUMN "businessProfile" JSONB,
  ADD COLUMN "botWorkflowId" TEXT,
  ADD COLUMN "botWebhookPath" TEXT,
  ADD COLUMN "botTokenHash" TEXT,
  ADD COLUMN "calendarId" TEXT;

CREATE UNIQUE INDEX "Organization_botWorkflowId_key" ON "Organization"("botWorkflowId");
CREATE UNIQUE INDEX "Organization_botWebhookPath_key" ON "Organization"("botWebhookPath");
