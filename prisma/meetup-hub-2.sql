-- Meetup hub: the group chat's join link, shown to signed in members on the hub page.
-- Additive and safe to run more than once.
ALTER TABLE "MeetupGroup" ADD COLUMN IF NOT EXISTS "chatUrl" TEXT;
