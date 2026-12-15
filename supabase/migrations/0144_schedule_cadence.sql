-- Recurring sessions could only ever be "every week on this day" -- no
-- way to set a biweekly or monthly slot. cadence + anchor_date generalize
-- that: a slot occurs on day_of_week when the number of whole weeks
-- between anchor_date and the date in question is a multiple of the
-- cadence's interval (1 for weekly, 2 for biweekly, 4 for monthly --
-- "monthly" here means every 4 weeks on the same weekday, not a
-- calendar-month anchor). anchor_date defaults to created_at's date so
-- every existing weekly row keeps matching every week (interval 1 makes
-- the modulo always 0 regardless of anchor).
alter table public.client_schedules
  add column if not exists cadence text not null default 'weekly'
    check (cadence in ('weekly', 'biweekly', 'monthly')),
  add column if not exists anchor_date date not null default current_date;

update public.client_schedules
  set anchor_date = created_at::date
  where anchor_date = current_date;
