-- ============================================================
-- MyMoney — automatic bill posting (Phase 3)
-- Run this ONCE in Supabase SQL Editor, after schema.sql
-- (or after migration_phase2.sql on an older database).
-- Safe to run more than once.
--
-- What it does: every day, any active bill marked "auto-post" whose due
-- date this month has arrived, and that hasn't been logged this month,
-- is posted as an expense transaction from its pay-from account.
-- Bills with no pay-from account are skipped.
-- ============================================================

-- 1) Column (already in a fresh schema.sql; added here for older databases)
alter table bills add column if not exists auto_post boolean not null default false;

-- 2) The posting function (runs server-side, for all users)
create or replace function post_due_bills()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  b record;
  month_start date := date_trunc('month', current_date)::date;
  last_day int := extract(day from (date_trunc('month', current_date) + interval '1 month - 1 day'))::int;
  due date;
begin
  for b in
    select * from bills
    where active
      and auto_post
      and account_id is not null
      and (last_posted is null or last_posted < month_start)
  loop
    due := month_start + (least(coalesce(b.due_day, 1), last_day) - 1);
    if due <= current_date then
      insert into transactions (user_id, account_id, category_id, name, amount, occurred_on, note)
      values (b.user_id, b.account_id, b.category_id, b.name, -abs(b.amount), due, 'Recurring bill (auto)');

      update bills set last_posted = month_start where id = b.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Only the scheduler (database owner) may run it — not app users.
revoke execute on function post_due_bills() from public, anon, authenticated;

-- 3) Schedule it daily with pg_cron.
--    00:05 UTC = 07:05 in Cambodia / Thailand.
--    If this line errors, enable pg_cron first:
--    Dashboard -> Database -> Extensions -> search "pg_cron" -> enable.
create extension if not exists pg_cron;

select cron.schedule(
  'mymoney-post-due-bills',
  '5 0 * * *',
  $$ select public.post_due_bills(); $$
);

-- Useful checks:
--   select public.post_due_bills();                 -- run it once now, returns how many were posted
--   select * from cron.job;                          -- see the schedule
--   select * from cron.job_run_details order by start_time desc limit 10;  -- recent runs
--   select cron.unschedule('mymoney-post-due-bills'); -- turn it off
