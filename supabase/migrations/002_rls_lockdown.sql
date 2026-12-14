-- GlobalTrade CRM phase 1+2 -- step 002: RLS lockdown (run right after 001 verifies)
-- Removes every existing policy on the app tables (incl. allow_all_*),
-- revokes anon entirely, and installs role-based policies.
-- Idempotent / re-runnable.

begin;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and is_active);
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and is_active and role = 'admin');
$$;
revoke all on function public.is_active_user() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- Drop ALL existing policies on app tables (allow_all_* included).
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
           where schemaname = 'public'
             and tablename in ('customers','crm_meta','profiles','transfer_requests')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

alter table public.customers enable row level security;
alter table public.crm_meta enable row level security;
alter table public.profiles enable row level security;
alter table public.transfer_requests enable row level security;
alter table public.migration_log enable row level security;
alter table public.customers_backup_phase12 enable row level security;
alter table public.crm_meta_backup_phase12 enable row level security;

revoke all on public.customers, public.crm_meta, public.profiles,
              public.transfer_requests, public.migration_log,
              public.customers_backup_phase12, public.crm_meta_backup_phase12
  from anon;
revoke all on public.migration_log,
              public.customers_backup_phase12, public.crm_meta_backup_phase12
  from authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.crm_meta to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.transfer_requests to authenticated;

-- profiles: self or admin can read; only admin can update (role/active/region).
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- customers: admin all; sales only own rows; hard delete admin-only.
create policy customers_select on public.customers for select to authenticated
  using (public.is_active_user() and (public.is_admin() or owner_id = auth.uid()));
create policy customers_insert on public.customers for insert to authenticated
  with check (public.is_active_user() and (public.is_admin() or owner_id = auth.uid()));
create policy customers_update on public.customers for update to authenticated
  using (public.is_active_user() and (public.is_admin() or owner_id = auth.uid()))
  with check (public.is_active_user() and (public.is_admin() or owner_id = auth.uid()));
create policy customers_delete_admin on public.customers for delete to authenticated
  using (public.is_admin());

-- crm_meta config: active users read; only admin writes.
create policy crm_meta_select on public.crm_meta for select to authenticated
  using (public.is_active_user());
create policy crm_meta_insert_admin on public.crm_meta for insert to authenticated
  with check (public.is_admin());
create policy crm_meta_update_admin on public.crm_meta for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy crm_meta_delete_admin on public.crm_meta for delete to authenticated
  using (public.is_admin());

-- transfer_requests: involved parties + admin read; active users create
-- their own; only admin approves/rejects (update) or deletes.
create policy transfers_select on public.transfer_requests for select to authenticated
  using (public.is_active_user() and (public.is_admin()
         or requested_by = auth.uid() or from_owner_id = auth.uid() or to_owner_id = auth.uid()));
create policy transfers_insert on public.transfer_requests for insert to authenticated
  with check (public.is_active_user() and requested_by = auth.uid());
create policy transfers_update_admin on public.transfer_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy transfers_delete_admin on public.transfer_requests for delete to authenticated
  using (public.is_admin());

insert into public.migration_log(step, detail)
values ('002', 'RLS lockdown applied: anon revoked, allow_all policies dropped');

commit;

-- Verify: only the new policies, none for anon.
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' order by tablename, policyname;
