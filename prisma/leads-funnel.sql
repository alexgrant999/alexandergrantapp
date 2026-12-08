-- Fields for the leads funnel: who asked, what happened to the email, which report a lead or a
-- booking came from, and the browser's own id for a report still being written. Matches
-- prisma/schema.prisma. Additive, every column nullable, safe to run more than once. Run after
-- prisma/public-request-report.sql, as the role the app connects as.

BEGIN;

ALTER TABLE "PublicRequest" ADD COLUMN IF NOT EXISTS "email" TEXT;
ALTER TABLE "PublicRequest" ADD COLUMN IF NOT EXISTS "name" TEXT;
ALTER TABLE "PublicRequest" ADD COLUMN IF NOT EXISTS "status" TEXT;
ALTER TABLE "PublicRequest" ADD COLUMN IF NOT EXISTS "reportRef" TEXT;
ALTER TABLE "PublicRequest" ADD COLUMN IF NOT EXISTS "clientRef" TEXT;
CREATE INDEX IF NOT EXISTS "PublicRequest_reportRef_idx" ON "PublicRequest"("reportRef");
CREATE INDEX IF NOT EXISTS "PublicRequest_clientRef_idx" ON "PublicRequest"("clientRef");
CREATE INDEX IF NOT EXISTS "PublicRequest_email_createdAt_idx" ON "PublicRequest"("email", "createdAt");

ALTER TABLE "CallBooking" ADD COLUMN IF NOT EXISTS "reportRef" TEXT;

COMMIT;
