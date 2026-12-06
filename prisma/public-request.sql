-- Public AI requests (the homepage Ask assistant and the free site report): one row per request,
-- used for rate limits and so Alex can read what visitors asked. Matches what `prisma migrate diff`
-- produces for PublicRequest in prisma/schema.prisma, plus row level security, which Prisma cannot
-- express. Additive and safe to run more than once.
--
-- Run it with the same role the app connects as (neondb_owner), so that role owns the table.
-- Row level security is enabled with a deny policy and is not forced, so the owner (Prisma on
-- the server) is unaffected while any other role, such as the Neon Data API's, reads nothing.

BEGIN;

CREATE TABLE IF NOT EXISTS "PublicRequest" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "ipHash" TEXT,
  "input" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PublicRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PublicRequest_kind_createdAt_idx" ON "PublicRequest"("kind", "createdAt");
CREATE INDEX IF NOT EXISTS "PublicRequest_ipHash_createdAt_idx" ON "PublicRequest"("ipHash", "createdAt");

ALTER TABLE "PublicRequest" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "PublicRequest_server_only" ON "PublicRequest";
CREATE POLICY "PublicRequest_server_only" ON "PublicRequest" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

COMMIT;
