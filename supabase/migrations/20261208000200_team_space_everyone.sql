-- Team Space for everyone on staff: the board (team_day, live Ricochet status, each person's focus and who's out) is on
-- for everyone by default, read-only, except new hires (training only) and anyone set to "My Commissions only". The
-- "team_space" switch in Settings → staff still turns it off (or on, for a new hire) per person.
create or replace function public.staff_sees_team_space()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.role in ('owner', 'admin') or (s.access ->> 'work_manager') = 'true'
        or (not coalesce((s.access ->> 'commissions_only')::boolean, false)
            and case when s.access ? 'team_space' then coalesce((s.access ->> 'team_space')::boolean, false) else s.role <> 'new_hire' end)
    from public.staff_accounts s
    where s.user_id = auth.uid() and s.active and s.agency_id = public.current_agency_id()
    limit 1), false)
$$;
revoke execute on function public.staff_sees_team_space() from public, anon;
grant execute on function public.staff_sees_team_space() to authenticated;

create or replace function public.team_day(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  a uuid := public.current_agency_id();
  tz text := 'America/Los_Angeles';
begin
  if a is null or not public.staff_sees_team_space() then
    raise exception 'Team Space is for the agency''s staff (not new hires or a commissions-only login).';
  end if;
  return jsonb_build_object(
    'day', p_day,
    'owner_email', (select string_agg(email, ',') from public.staff_accounts where agency_id = a and role = 'owner' and active and coalesce(email, '') <> ''),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('display', display_name, 'producer', producer_name, 'role', role) order by display_name), '[]')
                from public.staff_accounts where agency_id = a and active),
    'completed', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'owner', owner, 'by', completed_by, 'priority', priority) order by completed_at), '[]')
                from public.work_items where agency_id = a and completed_at is not null and (completed_at at time zone tz)::date = p_day),
    'logged', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'owner', owner, 'source', source, 'status', status) order by id), '[]')
                from public.work_items where agency_id = a and entered = p_day and source ilike 'logged by %'),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('item', w.name, 'author', n.author, 'body', n.body, 'at', n.created_at) order by n.created_at), '[]')
                from public.work_item_notes n join public.work_items w on w.id = n.item_id
               where n.agency_id = a and (n.created_at at time zone tz)::date = p_day),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'kind', kind, 'client', client, 'spoke', spoke, 'call1', call1, 'call2', call2, 'emailed', emailed,
                  'findings', findings, 'notes', notes) order by name, id), '[]')
                from public.renewal_reviews where agency_id = a and day = p_day),
    'retention', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'kind', kind, 'client', client, 'premium', premium, 'note', note) order by name, id), '[]')
                from public.retention_log where agency_id = a and day = p_day),
    'calls', (select coalesce(jsonb_agg(jsonb_build_object('by', coalesce(called_by, assignee), 'client', trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), 'result', result, 'notes', notes) order by called_at), '[]')
                from public.call_list_items where agency_id = a and called_at is not null and (called_at at time zone tz)::date = p_day),
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('producer', producer, 'client', client_name, 'line', policy_type, 'carrier', carrier, 'premium', premium) order by producer), '[]')
                from public.daily_sales where agency_id = a and sale_date = p_day and confirmed is not false),
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object('producer', producer, 'name', name, 'premium', quoted_premium) order by producer), '[]')
                from public.quote_leads where agency_id = a and quote_day = p_day)
  );
end;
$$;

drop policy if exists "ricochet agents read" on public.ricochet_agents;
create policy "ricochet agents read" on public.ricochet_agents for select to authenticated
  using (agency_id = current_agency_id() and (staff_can('performance') or staff_sees_team_space()));
drop policy if exists "team space read" on public.team_focus;
create policy "team space read" on public.team_focus for select to authenticated
  using (agency_id = current_agency_id() and staff_sees_team_space());
drop policy if exists "team space read" on public.team_day_status;
create policy "team space read" on public.team_day_status for select to authenticated
  using (agency_id = current_agency_id() and staff_sees_team_space());
