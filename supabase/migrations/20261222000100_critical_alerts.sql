-- Critical Alerts on the Daily Huddle Report: a read-only copy of AgencyZoom's Service Center tickets, which is the
-- system of record. The agencyzoom-tickets function fills it (service role); nobody can add, change or delete a row from
-- the app. alert_category is null for everyday service work (renewals, policy changes, claims, ...).
-- Read by everyone who sees the Daily Huddle Report's numbers (staff_sees_numbers).
--
-- Deploy the agencyzoom-tickets function before running this, so the schedule at the bottom has something to call.
create table if not exists public.az_service_tickets (
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  ticket_id text not null,
  customer_id text,
  client text not null default '',
  subject text,
  description text,
  az_category text,
  alert_category text,
  pipeline text,
  stage text,
  status text not null check (status in ('New', 'In Progress', 'Resolved')),
  owner text,
  owner_active boolean,
  priority text,
  due_date date,
  amount_due numeric,
  opened_at timestamptz,
  resolved_at timestamptz,
  resolution text,          -- AgencyZoom's resolution name (Completed, Shot Clock Expired, ...)
  outcome text,             -- what was written on the ticket
  outcome_confirmed boolean not null default false, -- the outcome is a result, not an attempt (see map.js)
  next_step text,
  modified_at timestamptz,
  seen_at timestamptz not null default now(),
  primary key (agency_id, ticket_id)
);
create index if not exists az_service_tickets_alerts on public.az_service_tickets (agency_id, status, resolved_at) where alert_category is not null;
alter table public.az_service_tickets enable row level security;
revoke all on public.az_service_tickets from anon, authenticated;
grant select on public.az_service_tickets to authenticated;
drop policy if exists az_service_tickets_read on public.az_service_tickets;
create policy az_service_tickets_read on public.az_service_tickets for select to authenticated
  using (agency_id = public.current_agency_id() and public.staff_sees_numbers());

-- hourly at :52, weekdays 8 AM – 5 PM Pacific: 9:52 is the read before the 10 AM huddle, and :52 is clear of the other syncs
select cron.unschedule(jobid) from cron.job where jobname = 'agencyzoom-tickets';
select cron.schedule('agencyzoom-tickets', '52 * * * *', $$
  select net.http_post(
    url := 'https://sikgwlhwsezrhiylfmnx.supabase.co/functions/v1/agencyzoom-tickets',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agencyzoom_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 150000)
  where extract(isodow from now() at time zone 'America/Los_Angeles') between 1 and 5
    and extract(hour from now() at time zone 'America/Los_Angeles') between 8 and 17;
$$);
