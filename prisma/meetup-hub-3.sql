-- Meetup hub: the resources list. Additive and safe to run more than once.
-- Run it as the role the app connects as (neondb_owner), like meetup-hub-1.sql.
-- Row level security: deny policy, not forced, so only the owner (Prisma on the server) reads it.

BEGIN;

CREATE TABLE IF NOT EXISTS "MeetupResource" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "url" TEXT,
  "layer" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "stack" TEXT,
  "addedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MeetupResource_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MeetupResource_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "MeetupGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MeetupResource_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "MeetupMember"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "MeetupResource_groupId_layer_idx" ON "MeetupResource"("groupId", "layer");

ALTER TABLE "MeetupResource" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "MeetupResource_server_only" ON "MeetupResource";
CREATE POLICY "MeetupResource_server_only" ON "MeetupResource" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

COMMIT;
