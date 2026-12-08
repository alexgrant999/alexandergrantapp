-- The site report a request produced or asked for by email, kept so Alex can read it in the
-- dashboard. Null on requests from before this, on ask box questions, and on reports that failed.
-- Safe to run twice.
ALTER TABLE "PublicRequest" ADD COLUMN IF NOT EXISTS "report" JSONB;
