-- Notes on a policy (renewal follow-up and anything else worth keeping), shown on the policy in Books. Everyone on staff
-- (not new hires) reads and adds them; a note can be removed by whoever wrote it, or by the owner and admins.
create table if not exists public.policy_notes (
  id bigint generated always as identity primary key,
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  policy_id text not null,
  account_id text,
  body text not null check (length(trim(body)) > 0 and length(body) <= 4000),
  author text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists policy_notes_policy on public.policy_notes (agency_id, policy_id, created_at desc);
alter table public.policy_notes enable row level security;
drop policy if exists "staff read policy notes" on public.policy_notes;
create policy "staff read policy notes" on public.policy_notes for select to authenticated
  using (agency_id = public.current_agency_id() and public.current_staff_role() is not null and public.current_staff_role() <> 'new_hire');
drop policy if exists "staff add policy notes" on public.policy_notes;
create policy "staff add policy notes" on public.policy_notes for insert to authenticated
  with check (agency_id = public.current_agency_id() and public.current_staff_role() is not null and public.current_staff_role() <> 'new_hire' and created_by = auth.uid());
drop policy if exists "remove own policy notes" on public.policy_notes;
create policy "remove own policy notes" on public.policy_notes for delete to authenticated
  using (agency_id = public.current_agency_id() and (created_by = auth.uid() or public.staff_is_admin()));
grant select, insert, delete on public.policy_notes to authenticated;
