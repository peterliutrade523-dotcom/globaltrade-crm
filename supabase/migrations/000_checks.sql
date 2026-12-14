-- GlobalTrade CRM phase 1+2 -- step 000: read-only checks (safe to re-run)
-- Run in Supabase SQL Editor BEFORE anything else. Screenshot / save results.
select 'customers_rows' as item, count(*)::text as value from public.customers
union all select 'crm_meta_rows', count(*)::text from public.crm_meta
union all select 'auth_users', count(*)::text from auth.users
union all select 'duplicate_customer_codes', count(*)::text from (
  select upper(customer_code) from public.customers
  where coalesce(customer_code,'') <> '' group by 1 having count(*) > 1
) d;
select id, email, created_at from auth.users order by created_at;
select meta_key, updated_at from public.crm_meta order by meta_key;
select customer_code, count(*) from public.customers
where coalesce(customer_code,'') <> '' group by customer_code having count(*) > 1;
select id, customer_code, company_name from public.customers
where id in ('cust_101','cust_102','cust_103','cust_104');
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' order by tablename, policyname;
