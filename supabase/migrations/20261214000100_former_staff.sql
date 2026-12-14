-- Former staff: the names of people whose Declara login was turned off (staff_accounts.active = false), so live boards
-- (Daily Huddle, Team Space) can list their past calls and transfers under "Archived" instead of by name. Totals are
-- untouched. Full names, plus first names no current teammate shares (AgencyZoom often logs SDRs by first name only).
create or replace function public.former_staff()
returns text[]
language sql
stable
security definer
set search_path to 'public'
as $$
  with gone as (
    select distinct trim(n) as n
      from public.staff_accounts s, unnest(array[s.display_name, s.producer_name]) n
     where s.agency_id = public.current_agency_id() and not s.active and s.role <> 'new_hire' and coalesce(trim(n), '') <> ''),
  here as (
    select distinct lower(trim(n)) as n, lower(split_part(trim(n), ' ', 1)) as f
      from public.staff_accounts s, unnest(array[s.display_name, s.producer_name]) n
     where s.agency_id = public.current_agency_id() and s.active and coalesce(trim(n), '') <> ''),
  names as (
    select n from gone where lower(n) not in (select h.n from here h)
    union
    select split_part(n, ' ', 1) from gone
     where lower(split_part(n, ' ', 1)) not in (select h.f from here h) and lower(n) not in (select h.n from here h))
  select coalesce(array_agg(n order by n), '{}') from names
$$;

revoke all on function public.former_staff() from public, anon;
grant execute on function public.former_staff() to authenticated;
