-- Correction to 0146: Phase 2 isn't actually a straight-sets default --
-- it's a superset phase, just never crossing an upper movement with a
-- lower one (that cross-pairing is the "complex" she runs deliberately
-- on occasion, not the Phase 2 baseline). The real rule: Phase 2 pairs
-- upper+upper and lower+lower; Phase 1 stays straight sets by default,
-- with supersetting as something she turns on for a given day on the
-- fly rather than something baked into the template.
--
-- Re-pairs every Phase 2 exercise across the 4 schedule-structure
-- tracks by its position within each day (set in 0145), same-category
-- only -- an exercise with no same-category partner that day (an odd
-- one out, like a single hinge on an otherwise-upper Pull day) is left
-- solo rather than forced into a cross-category pair.

-- ============================================================
-- 3-Day PPL
-- ============================================================
update public.program_day_exercises pde
set superset_group = v.grp
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
join (values
  -- Legs & Glutes: Squat+RDL (lower+lower), Hip Thrust+Carry (lower+lower), Core solo
  ('3-Day PPL', '2', 1, 0, '1A'), ('3-Day PPL', '2', 1, 2, '1B'),
  ('3-Day PPL', '2', 1, 4, '2A'), ('3-Day PPL', '2', 1, 1, '2B'),
  ('3-Day PPL', '2', 1, 3, null),
  -- Push: Bench+OHP (upper+upper), Push-Up solo, Core solo
  ('3-Day PPL', '2', 2, 0, '1A'), ('3-Day PPL', '2', 2, 2, '1B'),
  ('3-Day PPL', '2', 2, 1, null), ('3-Day PPL', '2', 2, 3, null),
  -- Pull: Row+Pull-Up (upper+upper), Deadlift solo, Core solo
  ('3-Day PPL', '2', 3, 0, '1A'), ('3-Day PPL', '2', 3, 1, '1B'),
  ('3-Day PPL', '2', 3, 2, null), ('3-Day PPL', '2', 3, 3, null)
) as v(track, phase, day_number, position, grp) on v.track = cp.name
where pde.program_day_id = pd.id
  and pd.phase = v.phase
  and pd.day_number = v.day_number
  and pde.position = v.position;

-- ============================================================
-- 2-Day Upper/Lower + Class
-- ============================================================
update public.program_day_exercises pde
set superset_group = v.grp
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
join (values
  -- Upper: Bench+Row (upper+upper), Shoulder Press+Pull-Up (upper+upper)
  ('2-Day Upper/Lower + Class', '2', 1, 0, '1A'), ('2-Day Upper/Lower + Class', '2', 1, 1, '1B'),
  ('2-Day Upper/Lower + Class', '2', 1, 2, '2A'), ('2-Day Upper/Lower + Class', '2', 1, 3, '2B'),
  -- Lower: Squat+RDL (lower+lower), Hip Thrust+Carry (lower+lower), Core solo
  ('2-Day Upper/Lower + Class', '2', 2, 0, '1A'), ('2-Day Upper/Lower + Class', '2', 2, 2, '1B'),
  ('2-Day Upper/Lower + Class', '2', 2, 4, '2A'), ('2-Day Upper/Lower + Class', '2', 2, 1, '2B'),
  ('2-Day Upper/Lower + Class', '2', 2, 3, null)
) as v(track, phase, day_number, position, grp) on v.track = cp.name
where pde.program_day_id = pd.id
  and pd.phase = v.phase
  and pd.day_number = v.day_number
  and pde.position = v.position;

-- ============================================================
-- Once-Weekly Full Body -- each variant already mixes upper and lower
-- movements in one visit, so the squat pairs with the hinge (lower+
-- lower) and the two presses pair with each other (upper+upper)
-- instead of crossing squat with overhead press the way 0145 had it.
-- ============================================================
update public.program_day_exercises pde
set superset_group = v.grp
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
join (values
  -- Full Body A: Squat+RDL (lower+lower), OHP+Bench (upper+upper), Hip Thrust solo, Row solo
  ('Once-Weekly Full Body', '2', 1, 0, '1A'), ('Once-Weekly Full Body', '2', 1, 2, '1B'),
  ('Once-Weekly Full Body', '2', 1, 1, '2A'), ('Once-Weekly Full Body', '2', 1, 5, '2B'),
  ('Once-Weekly Full Body', '2', 1, 4, null), ('Once-Weekly Full Body', '2', 1, 3, null),
  -- Full Body B: Squat+Sumo RDL (lower+lower), OHP+Incline Press (upper+upper), Hip Thrust solo, Row solo
  ('Once-Weekly Full Body', '2', 2, 0, '1A'), ('Once-Weekly Full Body', '2', 2, 2, '1B'),
  ('Once-Weekly Full Body', '2', 2, 1, '2A'), ('Once-Weekly Full Body', '2', 2, 5, '2B'),
  ('Once-Weekly Full Body', '2', 2, 4, null), ('Once-Weekly Full Body', '2', 2, 3, null),
  -- Full Body C: Step-Up+Deadlift (lower+lower), OHP+Chest Press (upper+upper), Glute Bridge solo, Pull-Up solo
  ('Once-Weekly Full Body', '2', 3, 0, '1A'), ('Once-Weekly Full Body', '2', 3, 2, '1B'),
  ('Once-Weekly Full Body', '2', 3, 1, '2A'), ('Once-Weekly Full Body', '2', 3, 5, '2B'),
  ('Once-Weekly Full Body', '2', 3, 4, null), ('Once-Weekly Full Body', '2', 3, 3, null)
) as v(track, phase, day_number, position, grp) on v.track = cp.name
where pde.program_day_id = pd.id
  and pd.phase = v.phase
  and pd.day_number = v.day_number
  and pde.position = v.position;

-- ============================================================
-- Virtual-Only
-- ============================================================
update public.program_day_exercises pde
set superset_group = v.grp
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
join (values
  -- Legs & Glutes: Split Squat+RDL (lower+lower), Glute Bridge+Carry (lower+lower), Core solo
  ('Virtual-Only', '2', 1, 0, '1A'), ('Virtual-Only', '2', 1, 2, '1B'),
  ('Virtual-Only', '2', 1, 4, '2A'), ('Virtual-Only', '2', 1, 1, '2B'),
  ('Virtual-Only', '2', 1, 3, null),
  -- Push: Floor Press+Band OHP (upper+upper), Push-Up solo, Core solo
  ('Virtual-Only', '2', 2, 0, '1A'), ('Virtual-Only', '2', 2, 2, '1B'),
  ('Virtual-Only', '2', 2, 1, null), ('Virtual-Only', '2', 2, 3, null),
  -- Pull: Row+Band Lat Pulldown (upper+upper), RDL solo, Core solo
  ('Virtual-Only', '2', 3, 0, '1A'), ('Virtual-Only', '2', 3, 1, '1B'),
  ('Virtual-Only', '2', 3, 2, null), ('Virtual-Only', '2', 3, 3, null)
) as v(track, phase, day_number, position, grp) on v.track = cp.name
where pde.program_day_id = pd.id
  and pd.phase = v.phase
  and pd.day_number = v.day_number
  and pde.position = v.position;
