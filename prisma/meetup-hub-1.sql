-- Meetup hub, phase 1: groups, members with host approval, sign in links and session recaps.
-- Matches what `prisma migrate diff` produces for these models in prisma/schema.prisma, plus
-- two things Prisma cannot express: the unique index on lower(email) and row level security.
-- Additive and safe to run more than once. Holds no rows about people.
--
-- Run it with the same role the app connects as (neondb_owner), so that role owns the tables.
-- Row level security is enabled with a deny policy and is not forced, so the owner (Prisma on
-- the server) is unaffected while any other role, such as the Neon Data API's, reads nothing.

BEGIN;

CREATE TABLE IF NOT EXISTS "MeetupGroup" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "blurb" TEXT,
  "hostMemberId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MeetupGroup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupGroup_slug_key" ON "MeetupGroup"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupGroup_hostMemberId_key" ON "MeetupGroup"("hostMemberId");

ALTER TABLE "GroupPoll" ADD COLUMN IF NOT EXISTS "groupId" TEXT;
CREATE INDEX IF NOT EXISTS "GroupPoll_groupId_idx" ON "GroupPoll"("groupId");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupPoll_groupId_fkey') THEN
    ALTER TABLE "GroupPoll" ADD CONSTRAINT "GroupPoll_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "MeetupGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "MeetupMember" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "handle" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "building" TEXT,
  "links" JSONB NOT NULL DEFAULT '[]',
  "timezone" TEXT,
  "digest" TEXT NOT NULL DEFAULT 'weekly',
  "digestCursorAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedAt" TIMESTAMPTZ(3),
  "removedAt" TIMESTAMPTZ(3),
  "verifiedAt" TIMESTAMPTZ(3),
  "sessionVersion" INTEGER NOT NULL DEFAULT 1,
  "welcomeSentAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MeetupMember_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MeetupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "MeetupGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupMember_groupId_handle_key" ON "MeetupMember"("groupId", "handle");
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupMember_groupId_email_key" ON "MeetupMember"("groupId", "email");
-- Not expressible in Prisma. The app stores email lower case, this holds it if anything else writes a row.
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupMember_groupId_email_lower_key" ON "MeetupMember"("groupId", lower("email"));

CREATE TABLE IF NOT EXISTS "MeetupLoginToken" (
  "id" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "usedAt" TIMESTAMPTZ(3),
  "ipHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MeetupLoginToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MeetupLoginToken_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "MeetupMember"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupLoginToken_tokenHash_key" ON "MeetupLoginToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "MeetupLoginToken_memberId_createdAt_idx" ON "MeetupLoginToken"("memberId", "createdAt");
CREATE INDEX IF NOT EXISTS "MeetupLoginToken_ipHash_createdAt_idx" ON "MeetupLoginToken"("ipHash", "createdAt");

CREATE TABLE IF NOT EXISTS "MeetupRecap" (
  "id" TEXT NOT NULL,
  "pollId" TEXT NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "attendees" JSONB NOT NULL DEFAULT '[]',
  "visibility" TEXT NOT NULL DEFAULT 'members',
  "publicConfirmedAt" TIMESTAMPTZ(3),
  "publishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MeetupRecap_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MeetupRecap_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "GroupPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MeetupRecap_pollId_key" ON "MeetupRecap"("pollId");

CREATE TABLE IF NOT EXISTS "MeetupRecapItem" (
  "id" TEXT NOT NULL,
  "recapId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "memberId" TEXT,
  "title" TEXT NOT NULL,
  "body" TEXT,
  "links" JSONB NOT NULL DEFAULT '[]',
  "minutes" INTEGER,
  "imagePath" TEXT,
  "imageWidth" INTEGER,
  "imageHeight" INTEGER,
  "caption" TEXT,
  "membersOnly" BOOLEAN NOT NULL DEFAULT false,
  "imageMembersOnly" BOOLEAN NOT NULL DEFAULT false,
  "heldBack" BOOLEAN NOT NULL DEFAULT false,
  "closeCall" BOOLEAN NOT NULL DEFAULT false,
  "checkedAt" TIMESTAMPTZ(3),
  "position" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "MeetupRecapItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MeetupRecapItem_recapId_fkey" FOREIGN KEY ("recapId") REFERENCES "MeetupRecap"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MeetupRecapItem_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "MeetupMember"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "MeetupRecapItem_recapId_position_idx" ON "MeetupRecapItem"("recapId", "position");

ALTER TABLE "MeetupGroup" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MeetupMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MeetupLoginToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MeetupRecap" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MeetupRecapItem" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "MeetupGroup_server_only" ON "MeetupGroup";
CREATE POLICY "MeetupGroup_server_only" ON "MeetupGroup" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "MeetupMember_server_only" ON "MeetupMember";
CREATE POLICY "MeetupMember_server_only" ON "MeetupMember" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "MeetupLoginToken_server_only" ON "MeetupLoginToken";
CREATE POLICY "MeetupLoginToken_server_only" ON "MeetupLoginToken" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "MeetupRecap_server_only" ON "MeetupRecap";
CREATE POLICY "MeetupRecap_server_only" ON "MeetupRecap" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "MeetupRecapItem_server_only" ON "MeetupRecapItem";
CREATE POLICY "MeetupRecapItem_server_only" ON "MeetupRecapItem" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

-- The first group, and every existing poll attached to it. Polls made later get their group from the dashboard.
INSERT INTO "MeetupGroup" ("id", "slug", "name", "blurb")
VALUES (gen_random_uuid()::text, 'claude-and-such', 'Claude and Such', NULL)
ON CONFLICT ("slug") DO NOTHING;

UPDATE "GroupPoll" SET "groupId" = (SELECT "id" FROM "MeetupGroup" WHERE "slug" = 'claude-and-such')
WHERE "groupId" IS NULL;

COMMIT;
