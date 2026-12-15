-- 0145 paired several days into A/B supersets by default, including
-- combining a lower-body movement with an upper-body one (squat+overhead
-- press, hinge+row) on the Full Body track, in both phases. That
-- cross-pattern pairing is actually a "complex" -- something Mickey does
-- deliberately on specific days, not her default. The default is
-- straight sets, one movement at a time. Clears superset_group for every
-- exercise seeded in 0145 for the 4 schedule-structure tracks; a real
-- complex day, if/when she wants one, is a deliberate choice to make
-- later, not the baseline.
--
-- ============================================================
-- Movement-pattern progression across all 4 phases (reference for
-- building Phase 3-4 later -- not seeded as program_days yet, just the
-- plan so Phase 1-2 above reads as the first two steps of a coherent
-- arc rather than independently-chosen exercises per phase):
--
--   Pattern       Phase 1 (Stability)        Phase 2 (Strength)         Phase 3 (Size)                          Phase 4 (Speed)
--   -----------   -------------------------   -------------------------  ---------------------------------------  --------------------------------
--   Squat         Single-leg (Goblet/         Bilateral, loaded          Bilateral, higher volume (3-4x10-12),     Explosive (Jump Squat / fast-tempo
--                 Bulgarian/Cossack), light,  (Front/Goblet heavier,     slower eccentric tempo for time under     loaded squat), low reps, long rest,
--                 controlled tempo 3-1-1      Barbell Back Squat), 2-0-1 tension, moderate load                   power-focused
--   Hinge         Single-Leg RDL, light,      Bilateral RDL/Deadlift,    Higher-volume hinge (3-4x10-12), pause/   Explosive hinge (KB Swing, speed-pull
--                 controlled                 moderate-heavy             deficit variations for extra TUT          deadlift), power-focused
--   Hip Thrust    Single-Leg Hip Thrust,      Loaded Hip Thrust          Higher-volume/banded Hip Thrust,          Explosive drive (paused-bottom then
--                 light                       (barbell), moderate-heavy  hypertrophy focus                        fast concentric), power-focused
--   Chest Press   Single-leg/single-arm DB    Bilateral DB/Barbell       Higher-volume press variation (Incline/  Explosive press (plyo push-up, med
--                 press, light, unilateral    Bench Press, moderate-     machine), 3-4x10-12, slower tempo         ball chest pass), power-focused
--                                             heavy
--   Overhead      Single-arm/half-kneeling    Bilateral standing DB/     Higher-volume OHP (seated variation),    Push Press (leg drive), power-focused
--   Press         DB OHP, light, unilateral   Barbell OHP, moderate-     3-4x10-12
--                                             heavy
--   Row           Single-leg/single-arm       Bilateral Barbell/DB Row,  Higher-volume row (chest-supported/      Explosive row (renegade row, fast
--                 band/DB row, light          moderate-heavy            seated cable), 3-4x10-12                 band pull), power-focused
--
-- Shorthand across every pattern: Phase 1 = unilateral + light + slow
-- controlled tempo (motor learning/stability). Phase 2 = bilateral +
-- moderate-heavy load, standard tempo (strength). Phase 3 = same
-- bilateral movement, more volume + slower eccentric (hypertrophy).
-- Phase 4 = the same movement pattern's explosive/plyometric cousin,
-- low reps, long rest (power/speed). Already-seeded Phase 1-2 content
-- matches this; Phase 3-4 still need actual program_days written
-- against it.
-- ============================================================

update public.program_day_exercises pde
set superset_group = null
from public.program_days pd
join public.care_profiles cp on cp.id = pd.care_profile_id
where pde.program_day_id = pd.id
  and cp.name in (
    '3-Day PPL',
    '2-Day Upper/Lower + Class',
    'Once-Weekly Full Body',
    'Virtual-Only'
  )
  and pde.superset_group is not null;
