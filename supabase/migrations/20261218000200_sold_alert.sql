-- SOLD alert: during business hours (Mon–Fri, 8am–6pm Pacific) every signed-in screen pops up a full-screen "SOLD!"
-- with confetti and a loud fanfare when a new sale lands.
--
-- 1) sale_wins(since): the sales recorded since `since` (the last one a screen has shown), at most 2 hours back, only
--    ones recorded during business hours and sold today or yesterday (a policy entered late for an old sold date is not
--    news). Life sales are left out: they already get the life-sale celebration (life_wins).
-- 2) agencyzoom-sold-5min: during business hours, AgencyZoom's new policies are read about every 5 minutes (sales only,
--    today), between the hourly full sync at :00. It skips :30 and :45, when the pipeline and lead syncs use AgencyZoom
--    (runs at :31 and :48 instead), so the shared AgencyZoom limit (120 calls a minute) isn't crowded.
create or replace function public.sale_wins(since timestamptz)
returns table (id bigint, producer text, line text, carrier text, premium numeric, client text, recorded_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select d.id, d.producer, d.policy_type, d.carrier, d.premium, d.client_name, d.created_at
    from public.daily_sales d
   where d.agency_id = public.current_agency_id()
     and d.confirmed is not false
     and not (coalesce(d.policy_type, '') ilike '%life%' or coalesce(d.carrier, '') ilike '%life%')
     and d.created_at > greatest(since, now() - interval '2 hours')
     and d.sale_date >= (d.created_at at time zone 'America/Los_Angeles')::date - 1
     and extract(isodow from d.created_at at time zone 'America/Los_Angeles') between 1 and 5
     and extract(hour from d.created_at at time zone 'America/Los_Angeles') between 8 and 17
   order by d.created_at, d.id
$$;
revoke all on function public.sale_wins(timestamptz) from public, anon;
grant execute on function public.sale_wins(timestamptz) to authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'agencyzoom-sold-5min';
select cron.schedule('agencyzoom-sold-5min', '5,10,15,20,25,31,35,40,48,55 * * * *', $$
  select net.http_post(
    url := 'https://sikgwlhwsezrhiylfmnx.supabase.co/functions/v1/agencyzoom-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agencyzoom_cron_secret')),
    body := jsonb_build_object('parts', jsonb_build_array('sold'),
      'start', to_char(now() at time zone 'America/Los_Angeles', 'YYYY-MM-DD'),
      'end', to_char(now() at time zone 'America/Los_Angeles', 'YYYY-MM-DD')),
    timeout_milliseconds := 150000
  )
  where extract(isodow from now() at time zone 'America/Los_Angeles') between 1 and 5
    and extract(hour from now() at time zone 'America/Los_Angeles') between 8 and 17;
$$);
