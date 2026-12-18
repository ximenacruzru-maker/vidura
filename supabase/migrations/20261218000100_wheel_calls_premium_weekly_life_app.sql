-- The bonus wheel, from Monday 12/21/2026:
--   * a day earns a spin when the producer makes 100 calls AND writes $1,000 in premium that day (no life-sale spin, no
--     commercial quote requirement);
--   * each week (Monday to Sunday) every producer needs 1 completed life app (an app done, not an issued policy). The
--     owner or an admin marks it (life_apps_done, one row per app, on the day it was done). A week without one locks new
--     spins the next week until that week's app is done (from its day on). Spins already earned are never taken away.
--     No cash for the app itself.
-- Days before 12/21 keep the old rule (a life policy sold, or both personal goals reached), so spins earned then stand.
-- The owner's spin for anyone (spin_bonus_wheel_for) is unchanged. Same rules in the app (src/lib/bonus.ts).

create table if not exists public.life_apps_done (
  id bigserial primary key,
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  name text not null,
  day date not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists life_apps_done_day on public.life_apps_done (agency_id, day);
alter table public.life_apps_done enable row level security;
drop policy if exists "read life apps done" on public.life_apps_done;
create policy "read life apps done" on public.life_apps_done for select to authenticated
  using (agency_id = public.current_agency_id() and public.current_staff_role() is not null);
drop policy if exists "mark life apps done" on public.life_apps_done;
create policy "mark life apps done" on public.life_apps_done for all to authenticated
  using (agency_id = public.current_agency_id() and public.staff_is_admin())
  with check (agency_id = public.current_agency_id() and public.staff_is_admin());
grant select, insert, delete on public.life_apps_done to authenticated;
grant usage on sequence public.life_apps_done_id_seq to authenticated;

-- is someone's new spin locked on a day: the week before was a rule week with no life app, and this week's isn't done
-- yet by that day
create or replace function public.wheel_locked(p_agency uuid, p_who text, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  with w as (select (p_day - ((extract(isodow from p_day)::int) - 1))::date as ws),
  mine as (select l.day from public.life_apps_done l
    where l.agency_id = p_agency
      and (lower(trim(l.name)) = lower(trim(p_who)) or split_part(lower(trim(l.name)), ' ', 1) = split_part(lower(trim(p_who)), ' ', 1)))
  select (w.ws - 7) >= date '2026-12-21'
     and not exists (select 1 from mine where mine.day >= w.ws - 7 and mine.day < w.ws)
     and not exists (select 1 from mine where mine.day >= w.ws and mine.day <= p_day)
  from w
$$;
revoke all on function public.wheel_locked(uuid, text, date) from public, anon, authenticated;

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
  -- the name as their goals spell it (the latest set on or before the day), else their staff name
  select d.name, d.calls, d.revenue into g from public.daily_goals d
   where d.agency_id = a and d.day <= p_day and d.day >= p_day - 14 and lower(trim(d.name)) = any (coalesce(public.my_names(), '{}'))
   order by d.day desc limit 1;
  who := coalesce(g.name, (select coalesce(nullif(trim(s.producer_name), ''), s.display_name) from public.staff_accounts s where s.user_id = auth.uid() and s.active));
  if who is null then raise exception 'Your login isn''t set up as a staff account.'; end if;
  if exists (select 1 from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day) then
    return query select s.prize, s.spun_at, true from public.bonus_spins s where s.agency_id = a and s.name = who and s.day = p_day;
    return;
  end if;
  select coalesce(sum(c.calls), 0) into n_calls from public.calls_by_day(p_day, p_day) c
   where lower(trim(c.agent)) = lower(trim(who)) or split_part(lower(trim(c.agent)), ' ', 1) = split_part(lower(trim(who)), ' ', 1);
  select coalesce(sum(p.premium), 0) into prem from public.policies_sold p
   where p.agency_id = a and p.sale_date = p_day
     and (lower(trim(p.producer)) = lower(trim(who)) or split_part(lower(trim(p.producer)), ' ', 1) = split_part(lower(trim(who)), ' ', 1));
  if p_day >= date '2026-12-21' then
    if n_calls < 100 or prem < 1000 then
      raise exception 'A spin needs 100 calls and % in premium on the same day.', chr(36) || '1,000';
    end if;
    if public.wheel_locked(a, who, p_day) then
      raise exception 'Spins are locked: last week''s life app was missed, and this week''s wasn''t done yet that day.';
    end if;
  else
    -- before 12/21: the old rule (a life policy sold, or both personal goals reached)
    if g.name is not null then
      goals_ok := coalesce(g.calls, 0) > 0 and coalesce(g.revenue, 0) > 0 and n_calls >= g.calls and prem >= g.revenue;
    end if;
    if not goals_ok and not public.life_sold_on(a, who, p_day) then
      raise exception 'A spin needs a life policy sold that day, or both a calls goal and a premium goal reached.';
    end if;
  end if;
  won := prizes[1 + floor(random() * array_length(prizes, 1))::int];
  insert into public.bonus_spins (agency_id, name, day, prize) values (a, who, p_day, won);
  return query select won, now(), false;
end $$;
