-- GlobalTrade CRM phase 1+2 -- step 003: post-migration verification (read-only)
select count(*) as customers_total,
       count(*) filter (where coalesce(payload->>'isDeleted','false') = 'true') as recycle_bin,
       count(*) filter (where coalesce(payload->>'isDeleted','false') <> 'true') as visible
from public.customers;
select email, phone, name, role, is_active from public.profiles order by created_at;
select meta_key, version from public.crm_meta order by meta_key;
select status, count(*) from public.transfer_requests group by status;
select customer_code, count(*) from public.customers
where coalesce(customer_code,'') <> '' group by customer_code having count(*) > 1;
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' order by tablename, policyname;
select step, detail, created_at from public.migration_log order by id;
