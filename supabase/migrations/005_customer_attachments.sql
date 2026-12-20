-- GlobalTrade CRM: customer attachments (2026-12-20)
-- 在 Supabase 后台 SQL Editor 里整段执行一次即可（可重复执行，幂等）。
-- 作用：建私有存储桶 customer-attachments + 元数据表 customer_attachments + RLS。
-- 权限：管理员看全部；销售只能看自己负责客户的附件。文件不公开，下载走签名链接。
-- 前端只用 anon key + 登录会话，不需要、也不要把 service_role key 放进前端。

begin;

-- 1) 私有 bucket（单文件上限 20MB，与前端提示一致）
insert into storage.buckets (id, name, public, file_size_limit)
values ('customer-attachments', 'customer-attachments', false, 20971520)
on conflict (id) do update
  set public = false, file_size_limit = 20971520;

-- 2) 元数据表（独立表，不进客户 payload，同步不会覆盖丢附件记录）
create table if not exists public.customer_attachments (
  id uuid primary key default gen_random_uuid(),
  customer_id text not null references public.customers(id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  file_size bigint not null default 0,
  mime_type text not null default '',
  uploaded_by uuid references public.profiles(id),
  uploaded_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists customer_attachments_customer_idx
  on public.customer_attachments (customer_id, created_at desc);

alter table public.customer_attachments enable row level security;
revoke all on public.customer_attachments from anon;
grant select, insert, delete on public.customer_attachments to authenticated;

-- 3) 元数据表 RLS：管理员全部；销售仅自己客户
drop policy if exists customer_attachments_select on public.customer_attachments;
drop policy if exists customer_attachments_insert on public.customer_attachments;
drop policy if exists customer_attachments_delete on public.customer_attachments;

create policy customer_attachments_select on public.customer_attachments
  for select to authenticated
  using (
    public.is_active_user() and (
      public.is_admin() or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = auth.uid()
      )
    )
  );

create policy customer_attachments_insert on public.customer_attachments
  for insert to authenticated
  with check (
    public.is_active_user() and uploaded_by = auth.uid() and (
      public.is_admin() or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = auth.uid()
      )
    )
  );

create policy customer_attachments_delete on public.customer_attachments
  for delete to authenticated
  using (
    public.is_active_user() and (
      public.is_admin() or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.owner_id = auth.uid()
      )
    )
  );

-- 4) Storage 对象 RLS：路径格式 <customer_id>/<文件>，按客户归属判断
drop policy if exists customer_attachments_storage_select on storage.objects;
drop policy if exists customer_attachments_storage_insert on storage.objects;
drop policy if exists customer_attachments_storage_delete on storage.objects;

create policy customer_attachments_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'customer-attachments' and public.is_active_user() and (
      public.is_admin() or exists (
        select 1 from public.customers c
        where c.id = split_part(name, '/', 1) and c.owner_id = auth.uid()
      )
    )
  );

create policy customer_attachments_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'customer-attachments' and public.is_active_user() and (
      public.is_admin() or exists (
        select 1 from public.customers c
        where c.id = split_part(name, '/', 1) and c.owner_id = auth.uid()
      )
    )
  );

create policy customer_attachments_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'customer-attachments' and public.is_active_user() and (
      public.is_admin() or exists (
        select 1 from public.customers c
        where c.id = split_part(name, '/', 1) and c.owner_id = auth.uid()
      )
    )
  );

insert into public.migration_log(step, detail)
values ('005', 'customer attachments: private bucket + metadata table + RLS');

commit;

-- 验证：应看到 3 条表策略 + bucket 为 private
select policyname, cmd from pg_policies
where schemaname = 'public' and tablename = 'customer_attachments'
order by policyname;
select id, public, file_size_limit from storage.buckets where id = 'customer-attachments';
