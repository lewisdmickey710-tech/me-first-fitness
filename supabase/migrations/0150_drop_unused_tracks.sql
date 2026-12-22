-- Originally written to drop 5 unused tracks (General Population,
-- Chronic Illness Support, Postpartum/Pelvic-Health, Senior/Fall-
-- Prevention, Rehab-Forward) down to the 5 she's keeping (the 4
-- schedule-structure tracks from 0077 plus Medically Conservative).
-- Running it against the real database hit the safety net it was
-- designed to rely on: clients.care_profile_id has no ON DELETE
-- cascade/set null, so the delete failed with a foreign-key violation
-- rather than orphaning anyone -- and it turned out 23 real clients
-- were still spread across General Population (18), Senior/Fall-
-- Prevention (5), and Rehab-Forward (2). Moving that many people to a
-- new track is a real per-client decision, not something to force
-- through here, so this migration now only drops the two tracks that
-- genuinely have zero clients on them. General Population, Senior/
-- Fall-Prevention, and Rehab-Forward stay until their clients are
-- deliberately reassigned.
--
-- lead_packet_requests.care_profile_id is ON DELETE RESTRICT too, so an
-- old packet request for one of these two tracks would also block this
-- -- if the delete fails on that table instead of clients, it's safe to
-- just delete the stale lead_packet_requests row (it's only a "did I
-- send this PDF" status flag) before re-running.
--
-- program_days, program_day_exercises (via program_days), and
-- care_profile_packets all cascade -- every bit of these two tracks'
-- program content is gone for good once this runs. leads.preview_
-- care_profile_id is ON DELETE SET NULL -- a lead currently previewing
-- one of these tracks just has that preview silently cleared, not
-- blocked.
delete from public.care_profiles
where name in (
  'Chronic Illness Support',
  'Postpartum/Pelvic-Health'
);
