-- Correction to 0147: Phase 2's A/B pairing isn't "two different
-- patterns, same body region" (squat+hinge, or two presses together) --
-- it's the SAME pattern twice: a heavy/bilateral strength version (A)
-- paired with a lighter/single-leg-or-arm stability version of that
-- exact same movement (B). A heavy squat pairs with a lunge or split
-- squat; a heavy RDL pairs with a single-leg RDL. This is exactly the
-- convention her own original General Population track already used
-- (Sumo Squat/Bosu Ball Squat, Sumo RDL/Single-Leg RDL, etc.) -- these 4
-- tracks just hadn't matched it yet.
--
-- Rebuilds Phase 2 for every day across the 4 schedule-structure tracks
-- (not the "2-Day Upper/Lower + Class" Class day, which stays as-is):
-- each pattern present gets a strength(A) + stability(B) pair of the
-- same movement where a natural counterpart exists; a pattern with no
-- natural single-leg/arm counterpart (a vertical pull, a loaded carry)
-- stays solo rather than being forced into a pair, same as her own GP
-- track leaves some items solo.
--
-- Each day is a plain delete-then-insert, as two separate statements
-- (not CTEs in one statement) -- a delete and insert sharing one WITH
-- both see the same pre-delete snapshot, so the insert would collide
-- with the (program_day_id, position) unique constraint on rows that
-- hadn't actually been removed yet from its point of view.

-- ============================================================
-- 3-Day PPL
-- ============================================================

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = '3-Day PPL' and pd.phase = '2' and pd.day_number = 1
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Barbell Back Squat', '3', '8', '1A'),
  (1, 'Bulgarian Split Squat', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Single-Leg RDL', '3', '15', '2B'),
  (4, 'Hip Thrust (barbell)', '3', '10', '3A'),
  (5, 'Single-Leg Hip Thrust', '3', '15', '3B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = '3-Day PPL' and pd.phase = '2' and pd.day_number = 1;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = '3-Day PPL' and pd.phase = '2' and pd.day_number = 2
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'DB/Barbell Bench Press', '3', '8', '1A'),
  (1, 'Single-Leg DB Chest Press', '3', '12', '1B'),
  (2, 'Barbell Overhead Press', '3', '10', '2A'),
  (3, 'Half-Kneeling DB Overhead Press', '3', '15', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = '3-Day PPL' and pd.phase = '2' and pd.day_number = 2;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = '3-Day PPL' and pd.phase = '2' and pd.day_number = 3
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Barbell/DB Row', '3', '8', '1A'),
  (1, 'Single-Leg Bent-Over Row', '3', '15', '1B'),
  (2, 'Deadlift (conv./trap bar)', '3', '8', null),
  (3, 'Pull-Up / Lat Pulldown', '3', '8', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = '3-Day PPL' and pd.phase = '2' and pd.day_number = 3;

-- ============================================================
-- 2-Day Upper/Lower + Class (Day 3, Class, is untouched)
-- ============================================================

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = '2-Day Upper/Lower + Class' and pd.phase = '2' and pd.day_number = 1
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'DB/Barbell Bench Press', '3', '8', '1A'),
  (1, 'Single-Leg DB Chest Press', '3', '12', '1B'),
  (2, 'Barbell/DB Row', '3', '8', '2A'),
  (3, 'Single-Leg Bent-Over Row', '3', '15', '2B'),
  (4, 'Standing DB Shoulder Press', '3', '10', '3A'),
  (5, 'Half-Kneeling DB Overhead Press', '3', '15', '3B'),
  (6, 'Pull-Up / Lat Pulldown', '3', '8', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = '2-Day Upper/Lower + Class' and pd.phase = '2' and pd.day_number = 1;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = '2-Day Upper/Lower + Class' and pd.phase = '2' and pd.day_number = 2
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Barbell Back Squat', '3', '8', '1A'),
  (1, 'Bulgarian Split Squat', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Single-Leg RDL', '3', '15', '2B'),
  (4, 'Hip Thrust (barbell)', '3', '10', '3A'),
  (5, 'Single-Leg Hip Thrust', '3', '15', '3B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = '2-Day Upper/Lower + Class' and pd.phase = '2' and pd.day_number = 2;

-- ============================================================
-- Once-Weekly Full Body -- keeping each variant to a reasonable length
-- for a once-a-week session: squat and hinge (the two biggest, most
-- central patterns) get a real strength+stability pair; the other
-- patterns present that visit stay as solid solo heavy work rather
-- than every single pattern getting its own pair, which would push
-- each visit to 12 exercises.
-- ============================================================

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = 'Once-Weekly Full Body' and pd.phase = '2' and pd.day_number = 1
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Barbell Back Squat', '3', '8', '1A'),
  (1, 'Bulgarian Split Squat', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Single-Leg RDL', '3', '15', '2B'),
  (4, 'Barbell Overhead Press', '3', '10', null),
  (5, 'Barbell/DB Row', '3', '10', null),
  (6, 'Hip Thrust (barbell)', '3', '10', null),
  (7, 'DB/Barbell Bench Press', '3', '8', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = 'Once-Weekly Full Body' and pd.phase = '2' and pd.day_number = 1;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = 'Once-Weekly Full Body' and pd.phase = '2' and pd.day_number = 2
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Front/Goblet Squat (heavier)', '3', '8', '1A'),
  (1, 'Lateral Lunge', '3', '12', '1B'),
  (2, 'Sumo RDL', '3', '10', '2A'),
  (3, 'Single-Leg RDL', '3', '15', '2B'),
  (4, 'Standing DB Shoulder Press', '3', '10', null),
  (5, 'Chest-Supported Row', '3', '10', null),
  (6, 'Hip Thrust (heavy)', '3', '8', null),
  (7, 'Incline DB Press', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = 'Once-Weekly Full Body' and pd.phase = '2' and pd.day_number = 2;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = 'Once-Weekly Full Body' and pd.phase = '2' and pd.day_number = 3
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Step-Up (loaded)', '3', '10', '1A'),
  (1, 'Cossack Squat', '3', '12', '1B'),
  (2, 'Deadlift (conv./trap bar)', '3', '8', '2A'),
  (3, 'Single-Leg RDL', '3', '15', '2B'),
  (4, 'Seated DB Shoulder Press', '3', '10', null),
  (5, 'Pull-Up / Lat Pulldown', '3', '8', null),
  (6, 'Glute Bridge (loaded)', '3', '12', null),
  (7, 'Chest Press (DB/Machine)', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = 'Once-Weekly Full Body' and pd.phase = '2' and pd.day_number = 3;

-- ============================================================
-- Virtual-Only (DB/band only -- same strength+stability logic, no
-- barbell/machine-dependent moves)
-- ============================================================

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = 'Virtual-Only' and pd.phase = '2' and pd.day_number = 1
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Sumo Squat', '3', '8', '1A'),
  (1, 'Bulgarian Split Squat', '3', '12', '1B'),
  (2, 'Romanian Deadlift', '3', '10', '2A'),
  (3, 'Single-Leg RDL', '3', '15', '2B'),
  (4, 'Glute Bridge (loaded)', '3', '10', '3A'),
  (5, 'Single-Leg Hip Thrust', '3', '15', '3B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = 'Virtual-Only' and pd.phase = '2' and pd.day_number = 1;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = 'Virtual-Only' and pd.phase = '2' and pd.day_number = 2
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'DB Floor Press', '3', '8', '1A'),
  (1, 'Single-Leg DB Chest Press', '3', '12', '1B'),
  (2, 'Band Overhead Press', '3', '10', '2A'),
  (3, 'Half-Kneeling DB Overhead Press', '3', '15', '2B')
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = 'Virtual-Only' and pd.phase = '2' and pd.day_number = 2;

delete from public.program_day_exercises where program_day_id = (
  select pd.id from public.program_days pd
  join public.care_profiles cp on cp.id = pd.care_profile_id
  where cp.name = 'Virtual-Only' and pd.phase = '2' and pd.day_number = 3
);
insert into public.program_day_exercises (program_day_id, exercise_id, position, sets, reps, superset_group, tempo)
select pd.id, e.id, v.position, v.sets, v.reps, v.grp, '2-0-1'
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
cross join (values
  (0, 'Barbell/DB Row', '3', '8', '1A'),
  (1, 'Single-Leg Bent-Over Row', '3', '15', '1B'),
  (2, 'Band Lat Pulldown / Assisted Pull-Up', '3', '10', null)
) as v(position, name, sets, reps, grp)
join public.exercises e on e.name = v.name
where cp.name = 'Virtual-Only' and pd.phase = '2' and pd.day_number = 3;
