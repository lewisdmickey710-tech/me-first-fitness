-- Food allergies on the intake. Null means "never answered", which is not
-- the same as "none" -- the forms ask people to write "none" explicitly.
-- On both tables because converting a lead copies every intake column.
alter table public.client_intake add column if not exists food_allergies text;
alter table public.lead_intake add column if not exists food_allergies text;
