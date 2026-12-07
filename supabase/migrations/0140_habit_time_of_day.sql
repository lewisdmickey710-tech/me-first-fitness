-- A nighttime routine happens before bed, so by the time a client opens
-- the app the next morning, "today" hasn't had a night yet -- the slot
-- that's actually waiting to be logged is last night's. 'anytime' (the
-- default) keeps every existing habit behaving exactly as before; only a
-- habit explicitly marked 'evening' shifts its dashboard due-date back
-- one day (see dashboard's referenceDateForHabit in src/lib/habits.ts).
alter table public.client_habits
  add column if not exists time_of_day text not null default 'anytime'
    check (time_of_day in ('anytime', 'evening'));
