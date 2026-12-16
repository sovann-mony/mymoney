-- ============================================================
-- MyMoney — Phase 2 migration
-- Run this ONCE in Supabase SQL Editor if you already created the
-- database with the original schema.sql. (A fresh schema.sql already
-- includes everything here — skip this file in that case.)
-- Safe to run more than once.
-- ============================================================

-- 1) Transfers between accounts
create table if not exists transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  from_account_id uuid references accounts(id) on delete set null,
  to_account_id uuid references accounts(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  occurred_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

alter table transfers enable row level security;
drop policy if exists "own transfers" on transfers;
create policy "own transfers" on transfers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists idx_transfer_user on transfers (user_id, occurred_on desc);

-- 2) Bills gain a pay-from account and a last-posted marker (recurring posting)
alter table bills add column if not exists account_id uuid references accounts(id) on delete set null;
alter table bills add column if not exists last_posted date;

-- 3) Account balances now include transfers in and out
create or replace view account_balances with (security_invoker = on) as
select
  a.id, a.user_id, a.name, a.type, a.opening_balance, a.created_at,
  a.opening_balance
    + coalesce((select sum(t.amount)  from transactions t where t.account_id = a.id), 0)
    + coalesce((select sum(tr.amount) from transfers tr where tr.to_account_id = a.id), 0)
    - coalesce((select sum(tr.amount) from transfers tr where tr.from_account_id = a.id), 0)
    as balance
from accounts a;
