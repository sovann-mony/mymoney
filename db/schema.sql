-- ============================================================
-- MyMoney — personal finance control
-- Supabase database schema
-- Run this in: Supabase Dashboard -> SQL Editor -> New query
-- ============================================================

-- ---------- TABLES ----------

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  base_currency text not null default 'USD',
  created_at timestamptz not null default now()
);

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null default 'bank',          -- bank | card | cash | ewallet
  opening_balance numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#3D5AF1',
  kind text not null default 'expense',        -- expense | income
  created_at timestamptz not null default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references accounts(id) on delete set null,
  category_id uuid references categories(id) on delete set null,
  name text not null,
  amount numeric(14,2) not null,               -- positive = income, negative = expense
  occurred_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  period date not null,                        -- first day of the month, e.g. 2026-12-01
  amount numeric(14,2) not null default 0,
  unique (user_id, category_id, period)
);

create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(14,2) not null,
  saved_amount numeric(14,2) not null default 0,
  target_date date,
  color text not null default '#3D5AF1',
  created_at timestamptz not null default now()
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount numeric(14,2) not null,
  due_day int,                                 -- day of month 1-31
  category_id uuid references categories(id) on delete set null,
  account_id uuid references accounts(id) on delete set null,
  last_posted date,                            -- last month this bill was logged as a transaction
  auto_post boolean not null default false,    -- post automatically on the due date (see post_due_bills)
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  balance numeric(14,2) not null default 0,
  apr numeric(6,2) not null default 0,
  min_payment numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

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

-- ---------- VIEW: account balances (opening balance + transactions + transfers) ----------

create or replace view account_balances with (security_invoker = on) as
select
  a.id, a.user_id, a.name, a.type, a.opening_balance, a.created_at,
  a.opening_balance
    + coalesce((select sum(t.amount)  from transactions t where t.account_id = a.id), 0)
    + coalesce((select sum(tr.amount) from transfers tr where tr.to_account_id = a.id), 0)
    - coalesce((select sum(tr.amount) from transfers tr where tr.from_account_id = a.id), 0)
    as balance
from accounts a;

-- ---------- ROW LEVEL SECURITY ----------
-- Each person can only read and write their own rows.

alter table profiles     enable row level security;
alter table accounts     enable row level security;
alter table categories   enable row level security;
alter table transactions enable row level security;
alter table budgets      enable row level security;
alter table goals        enable row level security;
alter table bills        enable row level security;
alter table debts        enable row level security;
alter table transfers    enable row level security;

create policy "own profile"      on profiles     for all using (auth.uid() = id)      with check (auth.uid() = id);
create policy "own accounts"     on accounts     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own categories"   on categories   for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own transactions" on transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own budgets"      on budgets      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own goals"        on goals        for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own bills"        on bills        for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own debts"        on debts        for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own transfers"    on transfers    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- API ACCESS ----------
-- Signed-in users can reach the tables/view through the API; RLS above
-- still limits each person to their own rows. Anonymous visitors get nothing.

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  profiles, accounts, categories, transactions, budgets, goals, bills, debts, transfers
  to authenticated;
grant select on account_balances to authenticated;

-- ---------- NEW USER: create profile + default categories ----------

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));

  insert into categories (user_id, name, color, kind) values
    (new.id, 'Salary',    '#15A26B', 'income'),
    (new.id, 'Food',      '#E8912B', 'expense'),
    (new.id, 'Transport', '#3D5AF1', 'expense'),
    (new.id, 'Shopping',  '#9B51C7', 'expense'),
    (new.id, 'Bills',     '#15A26B', 'expense'),
    (new.id, 'Health',    '#E5484D', 'expense'),
    (new.id, 'Fun',       '#C77D14', 'expense');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- INDEXES ----------

create index if not exists idx_txn_user_date on transactions (user_id, occurred_on desc);
create index if not exists idx_txn_account   on transactions (account_id);
create index if not exists idx_budget_period on budgets (user_id, period);
create index if not exists idx_transfer_user on transfers (user_id, occurred_on desc);
