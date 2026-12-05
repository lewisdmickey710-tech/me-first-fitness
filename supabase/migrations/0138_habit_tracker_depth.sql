-- Deepens the habit tracker, which until now was just a name plus an
-- on/off tap-cycle with no sense of cadence, target, or ownership. All
-- additions are nullable or defaulted so every existing habit/log keeps
-- behaving exactly as it does today (frequency 'daily', tracking_type
-- 'check') -- nothing here requires a data backfill.
alter table public.client_habits
  -- Loose grouping for display, not a hard taxonomy -- "other" covers
  -- anything that doesn't fit.
  add column if not exists category text not null default 'other'
    check (category in ('movement', 'nutrition', 'recovery', 'mindset', 'sleep', 'other')),
  -- 'check' keeps today's tap-cycle (done/not done, or mild-to-severe via
  -- the existing 1-3 level). 'quantity' is new -- logs a number against
  -- target_value/target_unit instead (e.g. "8" / "glasses").
  add column if not exists tracking_type text not null default 'check'
    check (tracking_type in ('check', 'quantity')),
  add column if not exists target_value numeric,
  add column if not exists target_unit text,
  -- How often this habit is actually due -- 'specific_days' uses
  -- frequency_days (0=Sunday..6=Saturday, same convention as
  -- client_schedules.day_of_week); 'weekly_count' uses frequency_count
  -- (e.g. "3x/week") instead of fixed days, so there's no single "due
  -- today" answer for it -- it's tracked as progress against the week
  -- instead of a daily streak.
  add column if not exists frequency text not null default 'daily'
    check (frequency in ('daily', 'weekdays', 'specific_days', 'weekly_count')),
  add column if not exists frequency_days smallint[],
  add column if not exists frequency_count smallint,
  -- Optional coach-written context ("hold for 30 seconds each side"),
  -- distinct from a per-day log note below.
  add column if not exists instructions text,
  -- Display only (not access control -- RLS already lets a client manage
  -- any of their own habits, coach-assigned or not) -- just lets the UI
  -- show "assigned by Mickey" vs the client's own.
  add column if not exists created_by text not null default 'client'
    check (created_by in ('coach', 'client'));

alter table public.client_habit_logs
  -- The quantity logged for a 'quantity' habit (e.g. 6 of a target of 8).
  -- Unused for 'check' habits, which keep using level the same as today.
  add column if not exists value numeric,
  -- Same idea as client_symptom_logs' per-day note -- optional context on
  -- a specific day's log, independent of the habit's own instructions.
  add column if not exists note text;
