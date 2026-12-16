-- Team Space is for everyone on staff (staff_sees_team_space), so everyone who sees it gets the big incoming-call alert
-- (ricochet_live_calls) and the day's calls with "Who everyone dialed" (ricochet_calls: who called whom, the number,
-- when, how long). The earlier policies stay for the screens that already used them.
drop policy if exists "ricochet live calls team space" on public.ricochet_live_calls;
create policy "ricochet live calls team space" on public.ricochet_live_calls for select to authenticated
  using (agency_id = public.current_agency_id() and public.staff_sees_team_space());

drop policy if exists "ricochet calls team space" on public.ricochet_calls;
create policy "ricochet calls team space" on public.ricochet_calls for select to authenticated
  using (agency_id = public.current_agency_id() and public.staff_sees_team_space());

-- the caller's number on a ringing call, shown on the alert under the client's name
alter table public.ricochet_live_calls add column if not exists phone text;
