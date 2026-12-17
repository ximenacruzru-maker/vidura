-- The bonus wheel, from 12/17/2026:
--   * a life policy sold on a day earns a spin for it on its own, goals or not (reaching both the calls and the premium
--     goal still earns one too);
--   * the owner can spin for anyone, on any day from the wheel's start up to today, when he thinks they deserve it (no
--     goals or sales needed).
-- Still one spin per person per day. Same rules in the app (src/lib/bonus.ts spinEarned / lifeOn).

-- did someone sell a life policy on a day (by producer name or first name, like the calls and premium checks)
create or replace function public.life_sold_on(p_agency uuid, p_who text, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.policies_sold p
    where p.agency_id = p_agency and p.sale_date = p_day
      and (p.line ilike '%life%' or p.carrier ilike '%life%')
      and (lower(trim(p.producer)) = lower(trim(p_who)) or split_part(lower(trim(p.producer)), ' ', 1) = split_part(lower(trim(p_who)), ' ', 1)))
$$;
revoke all on function public.life_sold_on(uuid, text, date) from public, anon, authenticated;

create or replace function public.spin_bonus_wheel(p_day date)
returns table (prize text, spun_at timestamptz, already boolean)
language plpgsql security definer set search_path = public as $$
declare
  a uuid := public.current_agency_id();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  g record; who text; n_calls bigint; prem numeric; won text; goals_ok boolean := false;
  prizes text[] := array[chr(36) || '5 cash', chr(36) || '10 cash', chr(36) || '25 cash', 'Lunch on Shannon', 'Surprise gift'];
begin
  if a is null then raise exception 'Sign in to spin.'; end if;
  if p_day >= today then raise exception 'You spin the day after you earn it.'; end if;
  if p_day < date '2026-11-30' then raise exception 'The bonus wheel started on 11/30.'; end if;
  -- the goals in effect that day: the latest set on or before it
  select d.name, d.calls, d.revenue into g from public.daily_goals d
   where d.agency_id = a and d.day <= p_day and d.day >= p_day - 14 and lower(trim(d.name)) = any (coalesce(public.my_names(), '{}'))
   order by d.day desc limit 1;
  who := coalesce(g.name, (select coalesce(nullif(trim(s.producer_name), ''), s.display_name) from public.staff_accounts s where s.user_id = auth.uid() and s.active));
  if who is null then raise exception 'Your login isn''t set up as a staff account.'; end if;
  if exists (select 1 from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day) then
    return query select s.prize, s.spun_at, true from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day;
    return;
  end if;
  if g.name is not null then
    select coalesce(sum(c.calls), 0) into n_calls from public.calls_by_day(p_day, p_day) c
     where lower(trim(c.agent)) = lower(trim(who)) or split_part(lower(trim(c.agent)), ' ', 1) = split_part(lower(trim(who)), ' ', 1);
    select coalesce(sum(p.premium), 0) into prem from public.policies_sold p
     where p.agency_id = a and p.sale_date = p_day
       and (lower(trim(p.producer)) = lower(trim(who)) or split_part(lower(trim(p.producer)), ' ', 1) = split_part(lower(trim(who)), ' ', 1));
    goals_ok := coalesce(g.calls, 0) > 0 and coalesce(g.revenue, 0) > 0 and n_calls >= g.calls and prem >= g.revenue;
  end if;
  if not goals_ok and not public.life_sold_on(a, who, p_day) then
    raise exception 'A spin needs a life policy sold that day, or both a calls goal and a premium goal reached.';
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;

-- the owner spins for anyone he thinks deserves it: any day from 11/30 through today, no goals needed
create or replace function public.spin_bonus_wheel_for(p_name text, p_day date)
returns table (prize text, spun_at timestamptz, already boolean)
language plpgsql security definer set search_path = public as $$
declare
  a uuid := public.current_agency_id();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  who text; won text;
  prizes text[] := array[chr(36) || '5 cash', chr(36) || '10 cash', chr(36) || '25 cash', 'Lunch on Shannon', 'Surprise gift'];
begin
  if a is null or public.current_staff_role() is distinct from 'owner' then raise exception 'Only the owner spins the bonus wheel for someone.'; end if;
  if p_day > today then raise exception 'That day hasn''t happened yet.'; end if;
  if p_day < date '2026-11-30' then raise exception 'The bonus wheel started on 11/30.'; end if;
  who := nullif(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
  if who is null then raise exception 'Pick who the spin is for.'; end if;
  -- the name as their goals spell it, so the spin lines up with their day
  who := coalesce((select d.name from public.daily_goals d where d.agency_id = a and lower(trim(d.name)) = lower(who) order by d.day desc limit 1), who);
  if exists (select 1 from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day) then
    return query select s.prize, s.spun_at, true from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day;
    return;
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;
