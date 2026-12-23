-- A searchable/scannable food & macro library, like MyFitnessPal's: barcode
-- scans and name searches hit Open Food Facts / USDA FoodData Central
-- (see src/lib/food-lookup.ts), get cached here on first use so repeat
-- lookups of the same food don't re-hit either API, and also holds
-- hand-entered custom foods -- the coach's own shared library (visible to
-- every client, e.g. her go-to meal-prep recipes) plus each client's own
-- private foods (their go-to protein shake, etc).
--
-- Two parallel nutrition bases are stored because the two external
-- sources report data differently and custom entries are typically
-- described one way or the other, not both:
--   - per-100g (calories_per_100g etc.) -- how Open Food Facts and most
--     USDA entries report data, used to scale by a gram quantity (e.g. a
--     barcode scan: "how many grams did you eat?").
--   - per-serving (calories_per_serving etc.) -- how a hand-entered
--     custom food is described (same "whole amount, however it's known"
--     idea as client_recipes already uses), used to scale by a servings
--     quantity (e.g. "how many servings/scoops/bars?").
-- A food item can have either basis, or both (e.g. a branded product with
-- a known per-100g value AND a known serving weight in grams -- see
-- default_serving_grams) -- see src/lib/food-items.ts for how a caller
-- picks whichever basis is available.
create table if not exists public.food_items (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('openfoodfacts', 'usda', 'custom')),
  external_id text,
  barcode text,
  name text not null,
  brand text,
  default_serving_label text,
  default_serving_grams numeric,
  calories_per_100g numeric,
  protein_g_per_100g numeric,
  carbs_g_per_100g numeric,
  fat_g_per_100g numeric,
  calories_per_serving numeric,
  protein_g_per_serving numeric,
  carbs_g_per_serving numeric,
  fat_g_per_serving numeric,
  is_shared boolean not null default true,
  created_by_client_id uuid references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Caching the same external product twice should update the one row, not
-- create a duplicate.
create unique index if not exists food_items_source_external_id_key
  on public.food_items (source, external_id)
  where external_id is not null;

create index if not exists food_items_barcode_idx
  on public.food_items (barcode)
  where barcode is not null;

create index if not exists food_items_name_idx on public.food_items (lower(name));

-- A personal (not shared) food must belong to whoever created it --
-- otherwise it'd be a private row nobody could ever see again.
alter table public.food_items
  add constraint food_items_personal_has_owner
  check (is_shared or created_by_client_id is not null);

alter table public.food_items enable row level security;

create policy "food_items: coach full access"
  on public.food_items for all
  using (public.is_coach())
  with check (public.is_coach());

create policy "food_items: anyone reads shared items"
  on public.food_items for select
  using (is_shared);

create policy "food_items: client manages own personal items"
  on public.food_items for all
  using (
    not is_shared
    and exists (
      select 1 from public.clients c
      where c.id = food_items.created_by_client_id and c.user_id = auth.uid()
    )
  )
  with check (
    not is_shared
    and exists (
      select 1 from public.clients c
      where c.id = food_items.created_by_client_id and c.user_id = auth.uid()
    )
  );

-- Any signed-in client can cache a fresh Open Food Facts/USDA lookup into
-- the shared library -- this is just public nutrition-facts data, not
-- anything sensitive, and caching it lets every other client benefit from
-- the same lookup without re-hitting the API.
create policy "food_items: client caches external lookups"
  on public.food_items for insert
  with check (
    is_shared
    and created_by_client_id is null
    and source in ('openfoodfacts', 'usda')
    and exists (select 1 from public.clients c where c.user_id = auth.uid())
  );

create policy "food_items: client updates cached external lookups"
  on public.food_items for update
  using (is_shared and source in ('openfoodfacts', 'usda'))
  with check (is_shared and source in ('openfoodfacts', 'usda'));

-- A nutrition log entry can optionally say it was logged from a food
-- library item (and how much), same pattern as recipe_id/servings_logged
-- above -- the log's own calories/protein_g/carbs_g/fat_g stay the
-- source-of-truth snapshot of what was actually eaten, this is just the
-- "logged from this, this much" link for a one-tap re-log later.
alter table public.client_nutrition_logs
  add column if not exists food_item_id uuid references public.food_items (id) on delete set null,
  add column if not exists food_quantity numeric,
  add column if not exists food_quantity_unit text check (food_quantity_unit in ('g', 'serving'));
