-- Where to actually show up -- nothing in the app told a client or a
-- newly-confirmed lead where the session physically happens. Optional
-- extra context (parking, buzzer code, what to bring) rides alongside it,
-- separate from the address itself so each can be left blank
-- independently.
alter table public.business_settings
  add column if not exists session_address text,
  add column if not exists session_location_notes text;
