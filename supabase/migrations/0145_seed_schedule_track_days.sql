-- Real Phase 1-2 day content for the 4 schedule-structure tracks added in
-- 0077 (3-Day PPL, 2-Day Upper/Lower + Class, Once-Weekly Full Body,
-- Virtual-Only), which have never had any program_days/exercises content
-- -- they were created as empty shells. Draft content for Mickey's
-- review/editing via the Programs screen.
--
-- Built compound/functional-first per her actual current template: a
-- squat pattern, a hinge pattern, hip thrust, and chest press as the
-- anchors, done single-leg for Phase 1 stability work and bilateral/
-- loaded for Phase 2, with tempo (3-1-1 vs 2-0-1) and equipment as the
-- variables that change rather than swapping to isolation accessories.
-- Each day stays organized by its own split focus (a Legs day leans
-- squat/hinge/hip-thrust, a Push day leans chest-press/overhead-press, a
-- Pull day leans row/hinge, Upper combines both, Full Body covers all of
-- it each visit) rather than every day using all four patterns.
--
-- Phase 3-4 are deliberately NOT seeded -- no track anywhere in the app
-- has that content yet, so it's its own separate follow-up rather than
-- invented as a one-off for just these 4.
--
-- "2-Day Upper/Lower + Class" still needs exactly 3 program_days per the
-- schema (day_number 1-3) even though only 2 are real strength days --
-- Day 3 is a light, non-progressive placeholder for whatever group class
-- she's already attending/adding; the real stimulus for that slot comes
-- from the class itself, not written progression here.

insert into public.exercises (name) values
  ('Cossack Squat'),
  ('Barbell Back Squat'),
  ('Half-Kneeling DB Overhead Press'),
  ('Single-Arm DB Overhead Press'),
  ('Standing DB Shoulder Press'),
  ('Seated DB Shoulder Press'),
  ('Barbell Overhead Press'),
  ('Band Overhead Press'),
  ('Chest-Supported Row'),
  ('Single-Leg DB Chest Press'),
  ('Incline Push-Up'),
  ('Plank'),
  ('Band Row (seated)'),
  ('Bodyweight Squat'),
  ('DB Floor Press')
on conflict (name) do nothing;

-- ============================================================
-- 3-Day PPL
-- ============================================================

-- ---- Phase 1, Day 1: Legs & Glutes (squat + hinge + hip thrust, single-leg) ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Goblet Squat (Bosu Ball)'),
  (1, 'Single-Leg RDL'),
  (2, 'Single-Leg Hip Thrust'),
  (3, 'Lateral Lunge'),
  (4, 'Ab/Core: Bird Dog + Glute Bridge March')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 2: Push (chest press + overhead press, single-arm) ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Single-Leg DB Chest Press'),
  (1, 'Half-Kneeling DB Overhead Press'),
  (2, 'Push-Up w/ Leg Lift (or Light DB Bench Press)'),
  (3, 'Ab/Core: Dead Bug + Leg Raise')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 3: Pull (row + hinge + vertical pull, single-leg/arm) ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Single-Leg Band Row'),
  (1, 'Single-Leg RDL'),
  (2, 'Band Lat Pulldown / Assisted Pull-Up'),
  (3, 'Ab/Core: 90/90 Breathing + Bird Dog')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 1: Legs & Glutes (bilateral, loaded, superset) ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Barbell Back Squat', '3', '8', '1A'),
  (1, 'Suitcase Carry', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Ab/Core: Bird Dog + Glute Bridge March', '3', '12', '2B'),
  (4, 'Hip Thrust (barbell)', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 2: Push (bilateral, loaded, superset) ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'DB/Barbell Bench Press', '3', '8', '1A'),
  (1, 'Push-Up (feet elevated)', '3', '12', '1B'),
  (2, 'Barbell Overhead Press', '3', '10', '2A'),
  (3, 'Ab/Core: Dead Bug + Leg Raise', '3', '12', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 3: Pull (bilateral, loaded, superset) ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Barbell/DB Row', '3', '8', '1A'),
  (1, 'Pull-Up / Lat Pulldown', '3', '8', '1B'),
  (2, 'Deadlift (conv./trap bar)', '3', '8', '2A'),
  (3, 'Ab/Core: 90/90 Breathing + Bird Dog', '3', '12', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ============================================================
-- 2-Day Upper/Lower + Class
-- ============================================================

-- ---- Phase 1, Day 1: Upper (chest press + overhead press + row, single-arm) ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 1, 'Upper' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Incline Push-Up'),
  (1, 'Single-Leg DB Shoulder Press'),
  (2, 'Single-Leg Band Row'),
  (3, 'Band Lat Pulldown / Assisted Pull-Up'),
  (4, 'Ab/Core: Dead Bug + Leg Raise')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 2: Lower (squat + hinge + hip thrust, single-leg) ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 2, 'Lower' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Goblet Squat (Bosu Ball)'),
  (1, 'Single-Leg RDL'),
  (2, 'Single-Leg Hip Thrust'),
  (3, 'Lateral Band Walk'),
  (4, 'Ab/Core: Bird Dog + Glute Bridge March')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 3: Class ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 3, 'Class / Group Session' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps)
select d.id, e.id, v.position, v.sets, v.reps
from d, (values
  (0, 'Bodyweight Squat', '2', '15'),
  (1, 'Band Row (seated)', '2', '15'),
  (2, 'Plank', '2', '12')
) as v(position, name, sets, reps)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 1: Upper (bilateral, loaded, superset) ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 1, 'Upper' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'DB/Barbell Bench Press', '3', '8', '1A'),
  (1, 'Barbell/DB Row', '3', '8', '1B'),
  (2, 'Standing DB Shoulder Press', '3', '10', '2A'),
  (3, 'Pull-Up / Lat Pulldown', '3', '8', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 2: Lower (bilateral, loaded, superset) ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 2, 'Lower' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Barbell Back Squat', '3', '8', '1A'),
  (1, 'Suitcase Carry', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Ab/Core: Bird Dog + Glute Bridge March', '3', '12', '2B'),
  (4, 'Hip Thrust (barbell)', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 3: Class (kept light/non-progressive -- the class
-- itself carries the real stimulus for this slot) ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 3, 'Class / Group Session' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps)
select d.id, e.id, v.position, v.sets, v.reps
from d, (values
  (0, 'Bodyweight Squat', '2', '15'),
  (1, 'Band Row (seated)', '2', '15'),
  (2, 'Plank', '2', '12')
) as v(position, name, sets, reps)
join public.exercises e on e.name = v.name;

-- ============================================================
-- Once-Weekly Full Body (3 rotating variants -- a client on this
-- track trains once a week, cycling A -> B -> C -> A..., so each
-- visit needs all 4 anchor patterns rather than splitting by body
-- part across visits.)
-- ============================================================

-- ---- Phase 1, Day 1: Full Body A ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 1, 'Full Body A' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '2', '12', v.grp, '3-1-1'
from d, (values
  (0, 'Goblet Squat (Bosu Ball)', '1A'),
  (1, 'Half-Kneeling DB Overhead Press', '1B'),
  (2, 'Single-Leg RDL', '2A'),
  (3, 'Single-Leg Band Row', '2B'),
  (4, 'Single-Leg Hip Thrust', null),
  (5, 'Single-Leg DB Chest Press', null)
) as v(position, name, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 2: Full Body B ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 2, 'Full Body B' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '2', '12', v.grp, '3-1-1'
from d, (values
  (0, 'Bulgarian Split Squat', '1A'),
  (1, 'Single-Arm DB Overhead Press', '1B'),
  (2, 'Single-Leg RDL', '2A'),
  (3, 'Single-Leg Bent-Over Row', '2B'),
  (4, 'Single-Leg Hip Thrust', null),
  (5, 'Push-Up w/ Leg Lift (or Light DB Bench Press)', null)
) as v(position, name, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 3: Full Body C ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 3, 'Full Body C' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '2', '12', v.grp, '3-1-1'
from d, (values
  (0, 'Cossack Squat', '1A'),
  (1, 'Seated DB Shoulder Press', '1B'),
  (2, 'Single-Leg RDL', '2A'),
  (3, 'Band Lat Pulldown / Assisted Pull-Up', '2B'),
  (4, 'Single-Leg Hip Thrust', null),
  (5, 'Single-Leg DB Chest Fly (standing)', null)
) as v(position, name, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 1: Full Body A (bilateral, loaded) ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 1, 'Full Body A' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Barbell Back Squat', '3', '8', '1A'),
  (1, 'Barbell Overhead Press', '3', '10', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Barbell/DB Row', '3', '10', '2B'),
  (4, 'Hip Thrust (barbell)', '3', '10', null),
  (5, 'DB/Barbell Bench Press', '3', '8', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 2: Full Body B (bilateral, loaded) ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 2, 'Full Body B' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Front/Goblet Squat (heavier)', '3', '8', '1A'),
  (1, 'Standing DB Shoulder Press', '3', '10', '1B'),
  (2, 'Sumo RDL', '3', '10', '2A'),
  (3, 'Chest-Supported Row', '3', '10', '2B'),
  (4, 'Hip Thrust (heavy)', '3', '8', null),
  (5, 'Incline DB Press', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 3: Full Body C (bilateral, loaded) ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 3, 'Full Body C' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Step-Up (loaded)', '3', '10', '1A'),
  (1, 'Seated DB Shoulder Press', '3', '10', '1B'),
  (2, 'Deadlift (conv./trap bar)', '3', '8', '2A'),
  (3, 'Pull-Up / Lat Pulldown', '3', '8', '2B'),
  (4, 'Glute Bridge (loaded)', '3', '12', null),
  (5, 'Chest Press (DB/Machine)', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ============================================================
-- Virtual-Only (same 3-day Legs/Push/Pull structure as 3-Day PPL,
-- but DB/band/bodyweight only -- no barbell, no machine, nothing
-- assuming a bench or rack.)
-- ============================================================

-- ---- Phase 1, Day 1: Legs & Glutes (single-leg) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Goblet Squat (Bosu Ball)'),
  (1, 'Single-Leg RDL'),
  (2, 'Single-Leg Hip Thrust'),
  (3, 'Lateral Band Walk'),
  (4, 'Ab/Core: Bird Dog + Glute Bridge March')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 2: Push (single-arm) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Single-Leg DB Chest Press'),
  (1, 'Half-Kneeling DB Overhead Press'),
  (2, 'Push-Up w/ Leg Lift (or Light DB Bench Press)'),
  (3, 'Ab/Core: Dead Bug + Leg Raise')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 1, Day 3: Pull (single-leg/arm) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '1', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '2', '12', '3-1-1'
from d, (values
  (0, 'Single-Leg Band Row'),
  (1, 'Single-Leg RDL'),
  (2, 'Band Lat Pulldown / Assisted Pull-Up'),
  (3, 'Ab/Core: 90/90 Breathing + Bird Dog')
) as v(position, name)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 1: Legs & Glutes (bilateral, DB/band only, superset) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Bulgarian Split Squat', '3', '10', '1A'),
  (1, 'Suitcase Carry', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Ab/Core: Bird Dog + Glute Bridge March', '3', '12', '2B'),
  (4, 'Glute Bridge (loaded)', '3', '12', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 2: Push (bilateral, DB/band only, superset) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'DB Floor Press', '3', '10', '1A'),
  (1, 'Push-Up (feet elevated)', '3', '12', '1B'),
  (2, 'Band Overhead Press', '3', '12', '2A'),
  (3, 'Ab/Core: Dead Bug + Leg Raise', '3', '12', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;

-- ---- Phase 2, Day 3: Pull (bilateral, DB/band only, superset) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '2', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from d, (values
  (0, 'Barbell/DB Row', '3', '10', '1A'),
  (1, 'Band Lat Pulldown / Assisted Pull-Up', '3', '10', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Ab/Core: 90/90 Breathing + Bird Dog', '3', '12', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name;
