-- 0151's update policy for cached Open Food Facts/USDA rows never checked
-- who was asking, so a request with no signed-in user could change them.
-- Match the insert policy: only a signed-in client can refresh the cache.
drop policy if exists "food_items: client updates cached external lookups" on public.food_items;

create policy "food_items: client updates cached external lookups"
  on public.food_items for update
  using (
    is_shared
    and source in ('openfoodfacts', 'usda')
    and exists (select 1 from public.clients c where c.user_id = auth.uid())
  )
  with check (
    is_shared
    and created_by_client_id is null
    and source in ('openfoodfacts', 'usda')
    and exists (select 1 from public.clients c where c.user_id = auth.uid())
  );
