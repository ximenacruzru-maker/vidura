-- The bonus wheel: whoever reaches every daily goal in effect for them on a day (the goals they set, or Shannon set for
-- them; goals carry over from the last day they were set) spins the wheel once, any day after: 5, 10 or 25 dollars
-- cash, lunch on Shannon or a surprise gift, each as likely as the others. The spin happens on the server (it checks
-- the goals against the calls and premium written that day and picks the prize), so nobody can choose their own prize.
-- Everyone sees who won what (it's a game); the owner and admins mark prizes paid.
create table if not exists public.bonus_spins (
  id bigint generated always as identity primary key,
  agency_id uuid not null default public.current_agency_id(),
  name text not null,
  day date not null,
  prize text not null,
  spun_at timestamptz not null default now(),
  paid boolean not null default false,
  paid_at timestamptz,
  unique (agency_id, name, day)
);
alter table public.bonus_spins enable row level security;
drop policy if exists "see the wheel" on public.bonus_spins;
create policy "see the wheel" on public.bonus_spins for select to authenticated using (agency_id = public.current_agency_id());
drop policy if exists "pay out the wheel" on public.bonus_spins;
create policy "pay out the wheel" on public.bonus_spins for update to authenticated
  using (agency_id = public.current_agency_id() and public.staff_is_admin())
  with check (agency_id = public.current_agency_id() and public.staff_is_admin());
grant select, update on public.bonus_spins to authenticated;

create or replace function public.spin_bonus_wheel(p_day date)
returns table (prize text, spun_at timestamptz, already boolean)
language plpgsql security definer set search_path = public as $$
declare
  a uuid := public.current_agency_id();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  g record; who text; n_calls bigint; prem numeric; won text;
  prizes text[] := array[chr(36) || '5 cash', chr(36) || '10 cash', chr(36) || '25 cash', 'Lunch on Shannon', 'Surprise gift'];
begin
  if a is null then raise exception 'Sign in to spin.'; end if;
  if p_day >= today then raise exception 'You spin the day after you reach your goals.'; end if;
  if p_day < date '2026-11-30' then raise exception 'The bonus wheel started on 11/30.'; end if;
  -- the goals in effect that day: the latest set on or before it
  select d.name, d.calls, d.revenue into g from public.daily_goals d
   where d.agency_id = a and d.day <= p_day and d.day >= p_day - 14 and lower(trim(d.name)) = any (coalesce(public.my_names(), '{}'))
   order by d.day desc limit 1;
  if g.name is null then raise exception 'No goals were set for that day.'; end if;
  who := g.name;
  if exists (select 1 from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day) then
    return query select s.prize, s.spun_at, true from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day;
    return;
  end if;
  select coalesce(sum(c.calls), 0) into n_calls from public.calls_by_day(p_day, p_day) c
   where lower(trim(c.agent)) = lower(trim(who)) or split_part(lower(trim(c.agent)), ' ', 1) = split_part(lower(trim(who)), ' ', 1);
  select coalesce(sum(p.premium), 0) into prem from public.policies_sold p
   where p.agency_id = a and p.sale_date = p_day
     and (lower(trim(p.producer)) = lower(trim(who)) or split_part(lower(trim(p.producer)), ' ', 1) = split_part(lower(trim(who)), ' ', 1));
  if not ((g.calls is not null or g.revenue is not null) and (g.calls is null or n_calls >= g.calls) and (g.revenue is null or prem >= g.revenue)) then
    raise exception 'Every goal has to be reached that day to spin.';
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;
revoke all on function public.spin_bonus_wheel(date) from public;
grant execute on function public.spin_bonus_wheel(date) to authenticated;
