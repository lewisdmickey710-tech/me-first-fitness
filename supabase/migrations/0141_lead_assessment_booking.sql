-- Confirming a lead's assessment request only ever flipped a status
-- label -- it never actually put anything on the coach's calendar, and
-- there was nowhere to record the time actually agreed on (often by text,
-- which can differ from whatever the lead originally typed). These two
-- columns are the real booking: set together whenever the coach confirms
-- (or re-confirms, if the agreed time changes again), and what the
-- schedule page now reads to show the appointment.
alter table public.lead_assessment_requests
  add column if not exists confirmed_date date,
  add column if not exists confirmed_time time;
