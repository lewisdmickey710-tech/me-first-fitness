-- The coach's own personal library of named freestyle workouts she's
-- built -- a reusable catalog spanning her whole roster, separate from
-- any one client's program. Populated automatically whenever she logs a
-- named freestyle session (see saveFreestyleWorkoutToLibrary in
-- coach/actions.ts) -- there's no separate "save to library" step.
-- Entirely coach-private: no client ever reads this.
create table if not exists public.coach_workout_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  entries jsonb not null default '[]'::jsonb,
  -- Which logged session this was last refreshed from, if any -- purely
  -- informational (e.g. "last used with Jane on 12/3"), never read back
  -- to reconstruct entries. Survives that session being deleted.
  source_session_id uuid references public.sessions (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.coach_workout_templates enable row level security;

create policy "coach_workout_templates: coach full access"
  on public.coach_workout_templates for all
  using (public.is_coach())
  with check (public.is_coach());
