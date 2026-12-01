-- The weekly bonus counts life apps, and a life app that hasn't been issued and paid yet isn't in AgencyZoom (only
-- issued policies are). So the owner and admins record each person's life apps submitted in a week (Monday to Sunday)
-- that aren't issued yet; issued-and-paid life policies are counted from AgencyZoom on top. Everyone on staff can read
-- them (the bonus board shows each week's result with its reasons).
create table if not exists public.bonus_life_apps (
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  name text not null,
  week_start date not null,
  apps integer not null default 0 check (apps >= 0 and apps <= 50),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (agency_id, name, week_start)
);
alter table public.bonus_life_apps enable row level security;
drop policy if exists "read life apps" on public.bonus_life_apps;
create policy "read life apps" on public.bonus_life_apps for select to authenticated
  using (agency_id = public.current_agency_id() and public.current_staff_role() is not null);
drop policy if exists "record life apps" on public.bonus_life_apps;
create policy "record life apps" on public.bonus_life_apps for all to authenticated
  using (agency_id = public.current_agency_id() and public.staff_is_admin())
  with check (agency_id = public.current_agency_id() and public.staff_is_admin());
grant select, insert, update, delete on public.bonus_life_apps to authenticated;
