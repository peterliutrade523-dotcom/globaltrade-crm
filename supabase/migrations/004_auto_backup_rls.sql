-- 004: 自动备份快照仅管理员可读
-- 背景：crm_meta_select 原允许所有活跃用户读全部配置行；
-- auto_backup_latest 含全部客户数据，非管理员读到会绕过客户表行级隔离。
-- 本脚本将 auto_backup_latest 的读取收紧为仅管理员，其他配置行不变。

begin;

drop policy if exists crm_meta_select on public.crm_meta;
create policy crm_meta_select on public.crm_meta for select to authenticated
  using (
    public.is_active_user()
    and (meta_key <> 'auto_backup_latest' or public.is_admin())
  );

commit;

-- 验证：应显示 crm_meta_select 策略含 auto_backup_latest 条件
select policyname, qual from pg_policies
 where schemaname = 'public' and tablename = 'crm_meta' and policyname = 'crm_meta_select';
