-- Meal suggestions: one-off food ideas the coach sends a client. Not a meal
-- plan on purpose -- no dates, no order, nothing to complete.
create table if not exists public.meal_suggestions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null,
  meal_type text check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  details text,
  note text,
  calories numeric,
  protein_g numeric,
  carbs_g numeric,
  fat_g numeric,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists meal_suggestions_client_id_idx
  on public.meal_suggestions (client_id, created_at desc);

alter table public.meal_suggestions enable row level security;

drop policy if exists "meal_suggestions: coach full access" on public.meal_suggestions;
create policy "meal_suggestions: coach full access"
  on public.meal_suggestions for all
  using (public.is_coach())
  with check (public.is_coach());

-- Read-only for clients, so nobody can reword what the coach sent. Hiding
-- one goes through dismiss_meal_suggestion below.
drop policy if exists "meal_suggestions: client reads own" on public.meal_suggestions;
create policy "meal_suggestions: client reads own"
  on public.meal_suggestions for select
  using (
    exists (
      select 1 from public.clients c
      where c.id = meal_suggestions.client_id and c.user_id = auth.uid()
    )
  );

create or replace function public.dismiss_meal_suggestion(suggestion_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.meal_suggestions s
  set dismissed_at = now()
  where s.id = suggestion_id
    and exists (
      select 1 from public.clients c
      where c.id = s.client_id and c.user_id = auth.uid()
    );
$$;

-- Lets the coach see which ideas actually got eaten. The log keeps its own
-- snapshot, so removing a suggestion never touches what was logged.
alter table public.client_nutrition_logs
  add column if not exists meal_suggestion_id uuid
    references public.meal_suggestions (id) on delete set null;
