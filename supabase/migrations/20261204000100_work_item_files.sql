-- Images (screenshots as proof) on a work item, shown in its notes thread. Whoever can see the item sees its images;
-- staff add them to items they can see; the uploader or an admin removes one. The files live in the documents bucket
-- under <agency>/work/<item id>/.
create table if not exists public.work_item_files (
  id bigserial primary key,
  agency_id uuid not null default public.current_agency_id(),
  item_id bigint not null references public.work_items(id) on delete cascade,
  storage_path text not null unique,
  file_name text,
  mime text,
  size_bytes bigint,
  caption text,
  author text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists work_item_files_item on public.work_item_files(item_id);
alter table public.work_item_files enable row level security;

create or replace function public.work_item_files_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.agency_id := public.current_agency_id();
  new.created_by := auth.uid();
  if new.author is null then
    select coalesce(s.display_name, 'Staff') into new.author from public.staff_accounts s where s.user_id = auth.uid() limit 1;
  end if;
  return new;
end $$;
drop trigger if exists work_item_files_stamp on public.work_item_files;
create trigger work_item_files_stamp before insert on public.work_item_files for each row execute function public.work_item_files_stamp();

drop policy if exists "see the item" on public.work_item_files;
create policy "see the item" on public.work_item_files for select to authenticated
  using (agency_id = public.current_agency_id() and exists (select 1 from public.work_items w where w.id = work_item_files.item_id));
drop policy if exists "add to an item you see" on public.work_item_files;
create policy "add to an item you see" on public.work_item_files for insert to authenticated
  with check (agency_id = public.current_agency_id() and public.current_staff_role() is not null and created_by = auth.uid()
    and exists (select 1 from public.work_items w where w.id = work_item_files.item_id)
    and storage_path like public.current_agency_id()::text || '/work/' || work_item_files.item_id::text || '/%');
drop policy if exists "uploader or admin delete" on public.work_item_files;
create policy "uploader or admin delete" on public.work_item_files for delete to authenticated
  using (agency_id = public.current_agency_id() and (created_by = auth.uid() or public.staff_is_admin()));

-- storage: upload under the item's folder (an item you can see), read what's filed, delete your own (or any, as admin)
drop policy if exists "work item images upload" on storage.objects;
create policy "work item images upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.current_staff_role() is not null
    -- CASE so the item number is only read from names that are work-image paths (policies run on every upload)
    and case when objects.name ~ ('^' || public.current_agency_id()::text || '/work/[0-9]{1,18}/[^/]+$')
      then exists (select 1 from public.work_items w where w.id = (split_part(objects.name, '/', 3))::bigint) else false end);
drop policy if exists "work item images read" on storage.objects;
create policy "work item images read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and name like public.current_agency_id()::text || '/work/%'
    and exists (select 1 from public.work_item_files f where f.storage_path = objects.name));
drop policy if exists "work item images delete" on storage.objects;
create policy "work item images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and name like public.current_agency_id()::text || '/work/%'
    and exists (select 1 from public.work_item_files f where f.storage_path = objects.name and (f.created_by = auth.uid() or public.staff_is_admin())));

-- The owner or an admin opens a screenshot and marks it verified (or takes that back): who and when are kept on the image.
alter table public.work_item_files add column if not exists verified_by text, add column if not exists verified_at timestamptz;

create or replace function public.verify_work_file(p_id bigint, p_on boolean) returns public.work_item_files
language plpgsql security definer set search_path = public as $$
declare r public.work_item_files; v_who text;
begin
  if not public.staff_is_admin() then raise exception 'Only the owner or an admin can verify work'; end if;
  select display_name into v_who from public.staff_accounts where user_id = auth.uid();
  update public.work_item_files set verified_by = case when p_on then coalesce(v_who, 'Admin') end, verified_at = case when p_on then now() end
   where id = p_id and agency_id = public.current_agency_id() returning * into r;
  if r.id is null then raise exception 'Image not found'; end if;
  return r;
end $$;
revoke all on function public.verify_work_file(bigint, boolean) from public, anon;
grant execute on function public.verify_work_file(bigint, boolean) to authenticated;
