-- A folio's own last day. Until now an open folio's end was always its start + 29 days, until the next one opened.
-- commission_folios.end_date sets it; once the next folio opens, the day before that one still wins, so folios never
-- overlap. Folios with no end_date (every one so far) keep the dates they had.
alter table public.commission_folios add column if not exists end_date date;
alter table public.commission_folios drop constraint if exists commission_folios_end_after_start;
alter table public.commission_folios add constraint commission_folios_end_after_start check (end_date is null or end_date > folio_key);
create or replace view public.folios with (security_invoker=true) as
  select folio_key as start_date,
    coalesce(lead(folio_key) over (partition by agency_id order by folio_key) - 1, end_date, folio_key + 29) as end_date,
    period as label, in_progress, agency_id
  from public.commission_folios;

-- Ironwood: open Dec 18, 2026 – Jan 17, 2027, and close Nov 18 – Dec 17 (its dates, sales and commissions don't change)
insert into public.commission_folios (agency_id, folio_key, end_date, generated_at, period, period_label, in_progress)
select id, date '2026-12-18', date '2027-01-17', date '2026-12-29', 'Dec 18, 2026 – (in progress)', 'Folio', true from public.agencies where slug = 'ironwood'
on conflict (agency_id, folio_key) do nothing;
update public.commission_folios f set in_progress = false, period = 'Nov 18 – Dec 17, 2026'
  from public.agencies a where a.id = f.agency_id and a.slug = 'ironwood' and f.folio_key = date '2026-11-18' and f.in_progress;
-- the producer goals follow that folio now: drop the separate Dec 18 – Jan 20 dates they started with
delete from public.folio_goal_windows w using public.agencies a
 where a.id = w.agency_id and a.slug = 'ironwood' and w.start_date = date '2026-12-18' and w.end_date = date '2027-01-20';
