-- Phase 3 (Size) and Phase 4 (Speed) for the 4 schedule-structure
-- tracks, following the NASM OPT model mapped onto her 4-phase naming
-- and her own anchor movement patterns (squat, hinge, hip thrust,
-- chest press, overhead press, row):
--
--   Phase 3 "Size" = NASM Phase 3, Muscular Development (hypertrophy):
--   straight sets (no pairing), 4 sets, 8-12 reps, moderate-controlled
--   tempo (2-0-2), short rest. Same anchor patterns as Phase 1-2, at a
--   heavier bilateral load/different specific variant for fresh
--   stimulus, still compound-first per her priority -- no isolation
--   accessories added.
--
--   Phase 4 "Speed" = NASM Phase 5, Power: the same A/B superset
--   structure Phase 2 already uses, just swapping the B-side
--   stabilization movement for a power/plyometric movement of that
--   same pattern. A = heavy strength (4 sets, 4-5 reps, controlled
--   tempo), B = explosive/plyometric version of the exact same pattern
--   (4 sets, 6-10 reps, "explosive" tempo/intent). Mirrors Phase 2's
--   strength+stability logic with power in place of stability.
--   Virtual-Only's power substitutes stay bodyweight/band/DB (broad
--   jump, plyo push-up) rather than needing a kettlebell or med ball.
--
-- As with Phase 1-2, Once-Weekly Full Body keeps squat and hinge as
-- real paired movements (Phase 4) and the rest as solo heavy work, so
-- a once-a-week visit doesn't balloon past 8 exercises.

insert into public.exercises (name) values
  ('Jump Squat'),
  ('Kettlebell Swing'),
  ('Box Jump'),
  ('Broad Jump'),
  ('Medicine Ball Chest Pass'),
  ('Plyo Push-Up'),
  ('Push Press'),
  ('Explosive Band Row'),
  ('Explosive Hip Thrust')
on conflict (name) do nothing;

-- ============================================================
-- PHASE 3 -- Size (straight sets, 4x8-12, tempo 2-0-2)
-- ============================================================

-- ---- 3-Day PPL ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Front/Goblet Squat (heavier)', '8'),
  (1, 'Sumo RDL', '10'),
  (2, 'Hip Thrust (heavy)', '10'),
  (3, 'Step-Up (loaded)', '10')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', '10', '2-0-2'
from d, (values
  (0, 'Incline DB Press'),
  (1, 'Chest Press (DB/Machine)'),
  (2, 'Standing DB Shoulder Press')
) as v(position, name)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Chest-Supported Row', '10'),
  (1, 'Pull-Up / Lat Pulldown', '8'),
  (2, 'Deadlift (conv./trap bar)', '8')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

-- ---- 2-Day Upper/Lower + Class ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 1, 'Upper' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Incline DB Press', '10'),
  (1, 'Chest-Supported Row', '10'),
  (2, 'Standing DB Shoulder Press', '10'),
  (3, 'Pull-Up / Lat Pulldown', '8')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 2, 'Lower' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Front/Goblet Squat (heavier)', '8'),
  (1, 'Sumo RDL', '10'),
  (2, 'Hip Thrust (heavy)', '10'),
  (3, 'Step-Up (loaded)', '10')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 3, 'Class / Group Session' from cp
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

-- ---- Once-Weekly Full Body ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 1, 'Full Body A' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Front/Goblet Squat (heavier)', '8'),
  (1, 'Sumo RDL', '10'),
  (2, 'Incline DB Press', '10'),
  (3, 'Chest-Supported Row', '10'),
  (4, 'Hip Thrust (heavy)', '10')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 2, 'Full Body B' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Step-Up (loaded)', '10'),
  (1, 'Deadlift (conv./trap bar)', '8'),
  (2, 'Chest Press (DB/Machine)', '10'),
  (3, 'Standing DB Shoulder Press', '10'),
  (4, 'Glute Bridge (loaded)', '12')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 3, 'Full Body C' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Bulgarian Split Squat', '10'),
  (1, 'Romanian Deadlift', '10'),
  (2, 'Pull-Up / Lat Pulldown', '8'),
  (3, 'DB/Barbell Bench Press', '8'),
  (4, 'Hip Thrust (barbell)', '10')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

-- ---- Virtual-Only ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Front/Goblet Squat (heavier)', '8'),
  (1, 'Sumo RDL', '10'),
  (2, 'Glute Bridge (loaded)', '12')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'DB Floor Press', '8'),
  (1, 'Push-Up (feet elevated)', '12'),
  (2, 'Band Overhead Press', '10')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '3', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, tempo)
select d.id, e.id, v.position, '4', v.reps, '2-0-2'
from d, (values
  (0, 'Barbell/DB Row', '8'),
  (1, 'Band Lat Pulldown / Assisted Pull-Up', '10')
) as v(position, name, reps)
join public.exercises e on e.name = v.name;

-- ============================================================
-- PHASE 4 -- Speed/Power (strength A + explosive/plyometric B of the
-- same pattern, 4 sets each; A = 4-5 reps controlled, B = 6-10 reps
-- explosive)
-- ============================================================

-- ---- 3-Day PPL ----
with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Barbell Back Squat', '5', '1A', '2-0-1'),
  (1, 'Jump Squat', '8', '1B', 'explosive'),
  (2, 'Romanian Deadlift', '5', '2A', '2-0-1'),
  (3, 'Kettlebell Swing', '10', '2B', 'explosive'),
  (4, 'Hip Thrust (barbell)', '5', '3A', '2-0-1'),
  (5, 'Explosive Hip Thrust', '10', '3B', 'explosive')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'DB/Barbell Bench Press', '5', '1A', '2-0-1'),
  (1, 'Medicine Ball Chest Pass', '10', '1B', 'explosive'),
  (2, 'Barbell Overhead Press', '5', '2A', '2-0-1'),
  (3, 'Push Press', '8', '2B', 'explosive')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '3-Day PPL'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Barbell/DB Row', '5', '1A', '2-0-1'),
  (1, 'Explosive Band Row', '10', '1B', 'explosive'),
  (2, 'Deadlift (conv./trap bar)', '5', null, '2-0-1'),
  (3, 'Pull-Up / Lat Pulldown', '6', null, '2-0-1')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

-- ---- 2-Day Upper/Lower + Class ----
with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 1, 'Upper' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'DB/Barbell Bench Press', '5', '1A', '2-0-1'),
  (1, 'Medicine Ball Chest Pass', '10', '1B', 'explosive'),
  (2, 'Barbell/DB Row', '5', '2A', '2-0-1'),
  (3, 'Explosive Band Row', '10', '2B', 'explosive'),
  (4, 'Standing DB Shoulder Press', '5', '3A', '2-0-1'),
  (5, 'Push Press', '8', '3B', 'explosive'),
  (6, 'Pull-Up / Lat Pulldown', '6', null, '2-0-1')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 2, 'Lower' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Barbell Back Squat', '5', '1A', '2-0-1'),
  (1, 'Jump Squat', '8', '1B', 'explosive'),
  (2, 'Romanian Deadlift', '5', '2A', '2-0-1'),
  (3, 'Kettlebell Swing', '10', '2B', 'explosive'),
  (4, 'Hip Thrust (barbell)', '5', '3A', '2-0-1'),
  (5, 'Explosive Hip Thrust', '10', '3B', 'explosive')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = '2-Day Upper/Lower + Class'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 3, 'Class / Group Session' from cp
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

-- ---- Once-Weekly Full Body ----
with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 1, 'Full Body A' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Barbell Back Squat', '5', '1A', '2-0-1'),
  (1, 'Jump Squat', '8', '1B', 'explosive'),
  (2, 'Romanian Deadlift', '5', '2A', '2-0-1'),
  (3, 'Kettlebell Swing', '10', '2B', 'explosive'),
  (4, 'Barbell Overhead Press', '5', null, '2-0-1'),
  (5, 'Barbell/DB Row', '5', null, '2-0-1'),
  (6, 'Hip Thrust (barbell)', '5', null, '2-0-1'),
  (7, 'DB/Barbell Bench Press', '5', null, '2-0-1')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 2, 'Full Body B' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Front/Goblet Squat (heavier)', '5', '1A', '2-0-1'),
  (1, 'Jump Squat', '8', '1B', 'explosive'),
  (2, 'Sumo RDL', '5', '2A', '2-0-1'),
  (3, 'Kettlebell Swing', '10', '2B', 'explosive'),
  (4, 'Standing DB Shoulder Press', '5', null, '2-0-1'),
  (5, 'Chest-Supported Row', '5', null, '2-0-1'),
  (6, 'Hip Thrust (heavy)', '5', null, '2-0-1'),
  (7, 'Incline DB Press', '5', null, '2-0-1')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Once-Weekly Full Body'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 3, 'Full Body C' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Step-Up (loaded)', '5', '1A', '2-0-1'),
  (1, 'Box Jump', '6', '1B', 'explosive'),
  (2, 'Deadlift (conv./trap bar)', '5', '2A', '2-0-1'),
  (3, 'Kettlebell Swing', '10', '2B', 'explosive'),
  (4, 'Seated DB Shoulder Press', '5', null, '2-0-1'),
  (5, 'Pull-Up / Lat Pulldown', '6', null, '2-0-1'),
  (6, 'Glute Bridge (loaded)', '8', null, '2-0-1'),
  (7, 'Chest Press (DB/Machine)', '5', null, '2-0-1')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

-- ---- Virtual-Only (bodyweight/band/DB power substitutes -- no
-- kettlebell or med ball assumed) ----
with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 1, 'Legs & Glutes' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Bulgarian Split Squat', '6', '1A', '2-0-1'),
  (1, 'Jump Squat', '8', '1B', 'explosive'),
  (2, 'Romanian Deadlift', '6', '2A', '2-0-1'),
  (3, 'Broad Jump', '8', '2B', 'explosive')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 2, 'Push' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'DB Floor Press', '6', '1A', '2-0-1'),
  (1, 'Plyo Push-Up', '8', '1B', 'explosive'),
  (2, 'Band Overhead Press', '6', '2A', '2-0-1'),
  (3, 'Push Press', '8', '2B', 'explosive')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;

with cp as (select id from public.care_profiles where name = 'Virtual-Only'),
d as (
  insert into public.program_days (care_profile_id, phase, day_number, day_label)
  select id, '4', 3, 'Pull' from cp
  on conflict (care_profile_id, phase, day_number) do update set day_label = excluded.day_label
  returning id
)
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select d.id, e.id, v.position, '4', v.reps, v.grp, v.tempo
from d, (values
  (0, 'Barbell/DB Row', '6', '1A', '2-0-1'),
  (1, 'Explosive Band Row', '10', '1B', 'explosive'),
  (2, 'Band Lat Pulldown / Assisted Pull-Up', '6', null, '2-0-1')
) as v(position, name, reps, grp, tempo)
join public.exercises e on e.name = v.name;
