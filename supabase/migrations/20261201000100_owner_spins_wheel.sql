-- The bonus wheel is Shannon's to spin: whoever reached every goal in effect for them on a day gets one spin, and the
-- owner spins it for them from his Space the day after (two winners yesterday = two spins today). The server still
-- checks the goals against that day's calls and premium and picks the prize; people no longer spin their own.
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
  if not ((g.calls is not null or g.revenue is not null) and (g.calls is null or n_calls >= g.calls) and (g.revenue is null or prem >= g.revenue)) then
    raise exception '% didn''t reach every goal that day.', who;
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;
revoke all on function public.spin_bonus_wheel_for(text, date) from public;
grant execute on function public.spin_bonus_wheel_for(text, date) to authenticated;
-- nobody spins their own wheel any more
revoke execute on function public.spin_bonus_wheel(date) from authenticated;
