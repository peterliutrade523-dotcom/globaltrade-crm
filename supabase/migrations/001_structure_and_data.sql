-- GlobalTrade CRM phase 1+2 -- step 001: structure + data migration
-- Prerequisites: new frontend deployed; Peter's Auth account created
-- (phone-mapped internal email 86<手机号>@phone.gangchuang-crm.local);
-- backup exported. Idempotent / re-runnable. Does NOT tighten RLS yet
-- (that is 002, run immediately after verifying this step).

begin;

-- 1) Backup tables (first run wins; re-runs keep the original backup)
create table if not exists public.customers_backup_phase12 as table public.customers;
create table if not exists public.crm_meta_backup_phase12 as table public.crm_meta;
create table if not exists public.migration_log (
  id bigint generated always as identity primary key,
  step text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

-- 2) profiles + auto-create trigger
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  phone text not null default '',
  name text not null default '',
  role text not null default 'sales' check (role in ('admin','sales')),
  region text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, phone, name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'phone',
      case when new.email like '86%@phone.gangchuang-crm.local'
        then '+' || split_part(new.email, '@', 1) else '' end),
    coalesce(new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create unique index if not exists profiles_phone_unique
  on public.profiles (phone) where phone <> '';

-- Backfill profiles for existing auth users, then promote Peter to admin.
insert into public.profiles (id, email, phone, name)
select id, coalesce(email,''),
  case when email like '86%@phone.gangchuang-crm.local'
    then '+' || split_part(email, '@', 1) else '' end,
  coalesce(raw_user_meta_data->>'name', split_part(coalesce(email,''), '@', 1))
from auth.users
on conflict (id) do nothing;

do $$
declare admin_id uuid;
begin
  select id into admin_id from auth.users
  where email like '86%@phone.gangchuang-crm.local'
  order by created_at limit 1;
  if admin_id is null then
    raise exception 'Peter 的 Auth 账号不存在：请先按手册用手机号映射邮箱在 Authentication 里创建账号再执行本脚本';
  end if;
  update public.profiles
     set role = 'admin', name = 'Peter Liu', is_active = true, updated_at = now()
   where id = admin_id;
  insert into public.migration_log(step, detail)
  values ('001', 'admin profile promoted: ' || admin_id::text);
end $$;

-- 3) transfer_requests table + migrate from crm_meta package.
-- Pending requests from the removed salespeople are closed as REJECTED.
create table if not exists public.transfer_requests (
  id text primary key,
  customer_id text not null,
  from_owner_id uuid references public.profiles(id),
  to_owner_id uuid references public.profiles(id),
  requested_by uuid references public.profiles(id),
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  payload jsonb not null default '{}'::jsonb,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare admin_id uuid;
begin
  select id into admin_id from public.profiles where role = 'admin' order by created_at limit 1;
  if exists (select 1 from public.crm_meta where meta_key = 'transfer_requests') then
    insert into public.transfer_requests (id, customer_id, from_owner_id, to_owner_id, requested_by, status, payload)
    select
      coalesce(elem->>'id', 'tr_migrated_' || md5(elem::text)),
      coalesce(elem->>'customerId', ''),
      null,
      case when (elem->>'toOwnerId') ~ '^[0-9a-f-]{36}$'
             and exists (select 1 from public.profiles p where p.id = (elem->>'toOwnerId')::uuid)
           then (elem->>'toOwnerId')::uuid else admin_id end,
      null,
      case when coalesce(elem->>'status','PENDING') = 'PENDING' then 'REJECTED'
           else coalesce(elem->>'status','REJECTED') end,
      elem || jsonb_build_object('status',
        case when coalesce(elem->>'status','PENDING') = 'PENDING' then 'REJECTED'
             else coalesce(elem->>'status','REJECTED') end,
        'migrationNote', 'phase12: legacy request closed/migrated')
    from public.crm_meta m,
         jsonb_array_elements(case when jsonb_typeof(m.payload) = 'array' then m.payload else '[]'::jsonb end) elem
    where m.meta_key = 'transfer_requests'
    on conflict (id) do nothing;
    insert into public.migration_log(step, detail)
    values ('001', 'transfer_requests migrated from crm_meta; legacy PENDING closed as REJECTED');
  end if;
end $$;

-- 4) customers: version + owner_id uuid + dedupe codes + unique index
alter table public.customers add column if not exists version int not null default 1;

do $$
declare admin_id uuid; owner_type text;
begin
  select id into admin_id from public.profiles where role = 'admin' order by created_at limit 1;
  select data_type into owner_type from information_schema.columns
   where table_schema='public' and table_name='customers' and column_name='owner_id';
  if owner_type is distinct from 'uuid' then
    alter table public.customers add column if not exists owner_uuid uuid;
    -- All legacy owners (u_admin + removed salespeople) map to Peter:
    -- no customer is lost, removed accounts keep nothing.
    update public.customers set owner_uuid = admin_id where owner_uuid is null;
    alter table public.customers drop column if exists owner_id;
    alter table public.customers rename column owner_uuid to owner_id;
  end if;
  update public.customers set owner_id = admin_id where owner_id is null;
end $$;

alter table public.customers alter column owner_id set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'customers_owner_fk') then
    alter table public.customers
      add constraint customers_owner_fk foreign key (owner_id) references public.profiles(id);
  end if;
end $$;
create index if not exists customers_owner_idx on public.customers(owner_id);

-- Sync payload owner fields with the migrated owner.
update public.customers c
   set payload = jsonb_set(jsonb_set(coalesce(c.payload,'{}'::jsonb),
                     '{ownerId}', to_jsonb(c.owner_id::text)),
                     '{ownerName}', to_jsonb(p.name))
  from public.profiles p where p.id = c.owner_id;

-- Duplicate customer codes: keep the earliest, suffix the rest, log each.
do $$
declare r record;
begin
  for r in
    select id, customer_code, rn from (
      select id, customer_code,
             row_number() over (partition by upper(customer_code)
                                order by updated_at asc nulls last, id) as rn
      from public.customers where coalesce(customer_code,'') <> ''
    ) t where rn > 1
  loop
    update public.customers
       set customer_code = r.customer_code || '-D' || r.rn,
           payload = jsonb_set(coalesce(payload,'{}'::jsonb), '{customerCode}',
                               to_jsonb(r.customer_code || '-D' || r.rn))
     where id = r.id;
    insert into public.migration_log(step, detail)
    values ('001', 'duplicate code renamed: ' || r.id || ' ' || r.customer_code
                   || ' -> ' || r.customer_code || '-D' || r.rn);
  end loop;
end $$;

-- Full-table unique (recycle bin included): codes are never reused.
create unique index if not exists customers_customer_code_unique
  on public.customers (upper(customer_code))
  where coalesce(customer_code,'') <> '';

-- 5) crm_meta version + remove member/transfer packages (clears plaintext passwords)
alter table public.crm_meta add column if not exists version int not null default 1;
delete from public.crm_meta where meta_key in ('team_members','transfer_requests');
insert into public.migration_log(step, detail)
values ('001', 'team_members/transfer_requests removed from crm_meta (plaintext passwords cleared)');

-- 6) updated_at + version triggers
create or replace function public.touch_versioned_row()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  new.version = coalesce(old.version, 1) + 1;
  return new;
end $$;

drop trigger if exists customers_touch on public.customers;
create trigger customers_touch before update on public.customers
  for each row execute function public.touch_versioned_row();
drop trigger if exists crm_meta_touch on public.crm_meta;
create trigger crm_meta_touch before update on public.crm_meta
  for each row execute function public.touch_versioned_row();
drop trigger if exists transfer_requests_touch on public.transfer_requests;
create trigger transfer_requests_touch before update on public.transfer_requests
  for each row execute function public.touch_versioned_row();

commit;

-- Verify (expect: customers count unchanged, 1 admin profile, no team_members)
select count(*) as customers from public.customers;
select email, phone, name, role, is_active from public.profiles;
select meta_key, version from public.crm_meta order by meta_key;
select step, detail from public.migration_log order by id;
