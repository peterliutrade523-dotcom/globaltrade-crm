-- 006 编号规则（2026-12-23）可选加固，Peter 在 Supabase SQL Editor 手动执行。
-- 前端已实现：自动分配/管理员改号/UN转正式+别名/合并仅管理员/空号不补/
-- 电话WhatsApp邮箱查重拦截。本文件只做数据库层防并发重号。
-- 1) 编号唯一（线上据代码注释已有 customers_customer_code_unique，此句幂等）：
create unique index if not exists customers_customer_code_unique
  on public.customers (customer_code)
  where customer_code is not null and customer_code <> '';
-- 2) 邮箱/电话唯一索引【暂不启用】：payload 内字段，且同公司多联系人可能
--    共用通用邮箱/总机，强加唯一会误拦。先跑下面检查，确认无共用再议：
-- select lower(payload->>'email') e, count(*) from public.customers
--  where coalesce(payload->>'email','')<>'' group by 1 having count(*)>1;
