-- The bonus wheel: a spin needs both goals. Someone earns a spin for a day only when they set a calls goal AND a premium
-- goal for it and reached both (reaching only one goal, or setting only one, no longer earns a spin). Same rule in the
-- app (src/lib/bonus.ts spinEarned). Spins already spun stay as they are.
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
  if not (coalesce(g.calls, 0) > 0 and coalesce(g.revenue, 0) > 0 and n_calls >= g.calls and prem >= g.revenue) then
    raise exception 'A spin needs both a calls goal and a premium goal set for that day, and both reached.';
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;

create or replace function public.spin_bonus_wheel_for(p_name text, p_day date)
returns table (prize text, spun_at timestamptz, already boolean)
language plpgsql security definer set search_path = public as $$
declare
  a uuid := public.current_agency_id();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  g record; who text; n_calls bigint; prem numeric; won text;
  prizes text[] := array[chr(36) || '5 cash', chr(36) || '10 cash', chr(36) || '25 cash', 'Lunch on Shannon', 'Surprise gift'];
begin
  if a is null or public.current_staff_role() is distinct from 'owner' then raise exception 'Only the owner spins the bonus wheel.'; end if;
  if p_day >= today then raise exception 'Spins are for goals reached on an earlier day.'; end if;
  if p_day < date '2026-11-30' then raise exception 'The bonus wheel started on 11/30.'; end if;
  select d.name, d.calls, d.revenue into g from public.daily_goals d
   where d.agency_id = a and d.day <= p_day and d.day >= p_day - 14 and lower(trim(d.name)) = lower(trim(p_name))
   order by d.day desc limit 1;
  if g.name is null then raise exception 'No goals were set for % that day.', p_name; end if;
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
  if not (coalesce(g.calls, 0) > 0 and coalesce(g.revenue, 0) > 0 and n_calls >= g.calls and prem >= g.revenue) then
    raise exception '% didn''t set and reach both a calls goal and a premium goal that day.', who;
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;
