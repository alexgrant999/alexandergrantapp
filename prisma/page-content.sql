-- The page editor (/edit): edited landing page content, its published versions, and uploaded
-- pictures. Matches what `prisma migrate diff --from-empty --to-schema-datamodel` produces for
-- PageContent, PageContentVersion and PageImage in prisma/schema.prisma, plus row level security,
-- which Prisma cannot express. Additive and safe to run more than once.
--
-- The code ships before this runs: until it does, landing pages show the version in code and the
-- editor refuses to save with a message saying this file has not been run.
--
-- Run it with the same role the app connects as (neondb_owner), so that role owns the tables.
-- Row level security is enabled with a deny policy and is not forced, so the owner (Prisma on
-- the server) is unaffected while any other role, such as the Neon Data API's, reads nothing.

BEGIN;

CREATE TABLE IF NOT EXISTS "PageContent" (
  "path" TEXT NOT NULL,
  "draft" JSONB,
  "published" JSONB,
  "draftSavedAt" TIMESTAMPTZ(3),
  "publishedAt" TIMESTAMPTZ(3),
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PageContent_pkey" PRIMARY KEY ("path")
);

CREATE TABLE IF NOT EXISTS "PageContentVersion" (
  "id" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "content" JSONB NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PageContentVersion_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PageContentVersion_path_createdAt_idx" ON "PageContentVersion"("path", "createdAt");

CREATE TABLE IF NOT EXISTS "PageImage" (
  "key" TEXT NOT NULL,
  "contentType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PageImage_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "PageContent" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "PageContent_server_only" ON "PageContent";
CREATE POLICY "PageContent_server_only" ON "PageContent" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

ALTER TABLE "PageContentVersion" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "PageContentVersion_server_only" ON "PageContentVersion";
CREATE POLICY "PageContentVersion_server_only" ON "PageContentVersion" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

ALTER TABLE "PageImage" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "PageImage_server_only" ON "PageImage";
CREATE POLICY "PageImage_server_only" ON "PageImage" AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

COMMIT;
