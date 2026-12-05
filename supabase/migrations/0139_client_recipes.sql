-- Lets a client build their own "cookbook" of saved recipes -- a meal
-- prepped once (a big batch of bean salad, say) gets its nutrition info
-- entered a single time, then called back on any day it's eaten instead
-- of re-typing all the macros every time. Nutrition for the whole batch
-- (however it's actually measured -- a recipe calculator, a label, a
-- guess) plus how many servings it makes, rather than asking the client
-- to pre-divide into per-serving numbers themselves; per-serving and
-- scaled-by-servings-eaten math happens in the app (see src/lib/recipes.ts).
create table if not exists public.client_recipes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  servings numeric not null default 1 check (servings > 0),
  calories numeric,
  protein_g numeric,
  carbs_g numeric,
  fat_g numeric,
  ingredients text,
  instructions text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.client_recipes enable row level security;

-- Same shape as client_habits -- part of the client's own tracking
-- toolkit, coach gets full visibility (useful nutrition-coaching
-- context), client manages their own fully.
create policy "client_recipes: coach full access"
  on public.client_recipes for all
  using (public.is_coach())
  with check (public.is_coach());

create policy "client_recipes: client manages own"
  on public.client_recipes for all
  using (
    exists (
      select 1 from public.clients c
      where c.id = client_recipes.client_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.clients c
      where c.id = client_recipes.client_id and c.user_id = auth.uid()
    )
  );

-- A nutrition log entry can optionally say it was logged from a recipe
-- (and how many servings) so the log can show "Bean salad -- 1.5
-- servings" and so re-logging the same recipe is a one-tap action. The
-- log's own calories/protein_g/carbs_g/fat_g columns stay the source of
-- truth for what was actually eaten -- they're a snapshot computed at
-- log time, not a live reference, so editing or deleting the recipe
-- later never changes a past day's numbers. set null on delete for the
-- same reason: the log survives, it just loses the "from this recipe"
-- link.
alter table public.client_nutrition_logs
  add column if not exists recipe_id uuid references public.client_recipes (id) on delete set null,
  add column if not exists servings_logged numeric;
