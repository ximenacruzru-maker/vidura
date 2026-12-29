-- Producer folio goals, and who is in active production.
--
-- producer_settings: per person, the premium they aim to write in a folio, and whether they're in active production.
-- Someone switched off (active = false) leaves the live boards from inactive_from on: the Daily Huddle, Team Space, goal
-- races, the leaderboard and the wheel. Their sales, commissions, reports and their login are untouched.
-- folio_goal_windows: the folio dates the goals run over, for when they differ from (or come before) the commission folio
-- on file. Days no window covers use the commission folio. Commissions and payroll never read this table.
create table if not exists public.producer_settings (
  id bigserial primary key,
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  name text not null check (trim(name) <> ''),
  folio_goal numeric(12, 2) check (folio_goal is null or folio_goal > 0),
  active boolean not null default true,
  inactive_from date,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  unique (agency_id, name),
  check (active or inactive_from is not null)
);
create table if not exists public.folio_goal_windows (
  id bigserial primary key,
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  unique (agency_id, start_date),
  check (end_date > start_date and end_date - start_date <= 62)
);
alter table public.producer_settings enable row level security;
alter table public.folio_goal_windows enable row level security;

-- read: everyone who sees the agency's numbers (the huddle shows them all), and anyone their own; write: owner and admins
drop policy if exists "read producer settings" on public.producer_settings;
create policy "read producer settings" on public.producer_settings for select to authenticated
  using (agency_id = public.current_agency_id() and (public.staff_sees_numbers() or lower(trim(name)) = any (coalesce(public.my_names(), '{}'))));
drop policy if exists "admins set producer settings" on public.producer_settings;
create policy "admins set producer settings" on public.producer_settings for all to authenticated
  using (agency_id = public.current_agency_id() and public.staff_is_admin())
  with check (agency_id = public.current_agency_id() and public.staff_is_admin());
drop policy if exists "read goal windows" on public.folio_goal_windows;
create policy "read goal windows" on public.folio_goal_windows for select to authenticated
  using (agency_id = public.current_agency_id() and public.current_staff_role() is not null);
drop policy if exists "admins set goal windows" on public.folio_goal_windows;
create policy "admins set goal windows" on public.folio_goal_windows for all to authenticated
  using (agency_id = public.current_agency_id() and public.staff_is_admin())
  with check (agency_id = public.current_agency_id() and public.staff_is_admin());
revoke all on public.producer_settings, public.folio_goal_windows from anon;
grant select, insert, update, delete on public.producer_settings, public.folio_goal_windows to authenticated;
grant usage on sequence public.producer_settings_id_seq, public.folio_goal_windows_id_seq to authenticated;

-- Ironwood's starting goals and folio, and Samuel Sweet out of active production from this folio on (a re-run keeps edits)
insert into public.producer_settings (agency_id, name, folio_goal, active, inactive_from)
select a.id, v.name, v.goal, v.active, v.off
  from public.agencies a,
       (values ('Cindy Ruiz', 12000::numeric, true, null::date), ('Deija Olson', 10000, true, null), ('Katty Trevizo', 8000, true, null),
               ('Samuel Sweet', null, false, date '2026-12-18')) v(name, goal, active, off)
 where a.slug = 'ironwood'
on conflict (agency_id, name) do nothing;
insert into public.folio_goal_windows (agency_id, start_date, end_date)
select id, date '2026-12-18', date '2027-01-20' from public.agencies where slug = 'ironwood'
on conflict (agency_id, start_date) do nothing;
