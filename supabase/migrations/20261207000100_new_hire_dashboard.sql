-- A new hire who's been given the Executive Dashboard (staff_accounts.access.dashboard) reads the same numbers an SDR
-- does; every other new hire still sees none. Same rules otherwise: owners/admins always, staff unless commissions-only.
create or replace function public.staff_sees_numbers() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select s.role in ('owner', 'admin')
        or (s.role <> 'new_hire' and coalesce((s.access ->> 'commissions_only')::boolean, false) = false)
        or (s.role = 'new_hire' and coalesce((s.access ->> 'dashboard')::boolean, false))
    from public.staff_accounts s
    where s.user_id = auth.uid() and s.active and s.agency_id = public.current_agency_id()
    limit 1), false)
$$;
