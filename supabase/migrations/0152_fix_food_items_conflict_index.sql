-- Bug fix: the unique index from 0151 was partial
-- (`where external_id is not null`), but the app's upsert resolves
-- conflicts on plain `(source, external_id)` with no predicate --
-- Postgres requires an exact match (including the predicate) between an
-- ON CONFLICT target and the index it's meant to hit, so every upsert
-- (every barcode scan or search result that needed caching) was failing
-- with "there is no unique or exclusion constraint matching the ON
-- CONFLICT specification". A plain (non-partial) unique index fixes
-- this and loses nothing: Postgres never treats two NULLs as equal for
-- uniqueness purposes, so custom foods (which always have a null
-- external_id) still coexist freely, exactly as before.
drop index if exists public.food_items_source_external_id_key;

create unique index if not exists food_items_source_external_id_key
  on public.food_items (source, external_id);
