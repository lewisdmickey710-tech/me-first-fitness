-- Narrows the track list down to the 5 she's actually using going
-- forward: the 4 schedule-structure tracks from 0077 (3-Day PPL,
-- 2-Day Upper/Lower + Class, Once-Weekly Full Body, Virtual-Only) plus
-- Medically Conservative. Drops General Population, Chronic Illness
-- Support, Postpartum/Pelvic-Health, Senior/Fall-Prevention, and
-- Rehab-Forward.
--
-- No client should still be assigned to any of these five (confirmed
-- before writing this) -- clients.care_profile_id has no ON DELETE
-- cascade/set null, so if one still is, this fails loudly with a
-- foreign-key violation naming the client, rather than silently
-- orphaning them. lead_packet_requests.care_profile_id is ON DELETE
-- RESTRICT too, so an old packet request for one of these tracks would
-- also block this -- if the delete fails on that table instead of
-- clients, it's safe to just delete the stale lead_packet_requests row
-- (it's only a "did I send this PDF" status flag) before re-running.
--
-- program_days, program_day_exercises (via program_days), and
-- care_profile_packets all cascade -- every bit of these tracks'
-- program content is gone for good once this runs. leads.preview_
-- care_profile_id is ON DELETE SET NULL -- a lead currently previewing
-- one of these tracks just has that preview silently cleared, not
-- blocked.
delete from public.care_profiles
where name in (
  'General Population',
  'Chronic Illness Support',
  'Postpartum/Pelvic-Health',
  'Senior/Fall-Prevention',
  'Rehab-Forward'
);
