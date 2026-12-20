-- ============================================================
-- MyMoney — Phase 4: USD/KHR accounts + Telegram alerts + monthly report
-- Run ONCE in Supabase SQL Editor (after schema.sql and auto_post.sql).
-- Safe to run more than once.
--
-- Needs one secret in Supabase Vault named  telegram_bot_token
-- (the token BotFather gives your bot). Without it, alerts are skipped.
-- ============================================================

create extension if not exists pg_net;

-- ---------- 1) Currencies ----------
alter table accounts  add column if not exists currency text not null default 'USD';
alter table accounts  add column if not exists due_day int;            -- credit-card payment day
alter table debts     add column if not exists currency text not null default 'USD';
alter table debts     add column if not exists due_day int;            -- loan repayment day
alter table transfers add column if not exists to_amount numeric(14,2); -- amount received when currencies differ

alter table profiles add column if not exists khr_per_usd numeric(12,2) not null default 4100;
alter table profiles add column if not exists telegram_chat_id text;
alter table profiles add column if not exists alerts_enabled boolean not null default true;
alter table profiles add column if not exists alert_lang text not null default 'en';
update profiles set base_currency = 'USD' where base_currency not in ('USD', 'KHR');

drop view if exists account_balances;
create view account_balances with (security_invoker = on) as
select
  a.id, a.user_id, a.name, a.type, a.currency, a.due_day, a.opening_balance, a.created_at,
  a.opening_balance
    + coalesce((select sum(t.amount) from transactions t where t.account_id = a.id), 0)
    + coalesce((select sum(coalesce(tr.to_amount, tr.amount)) from transfers tr where tr.to_account_id = a.id), 0)
    - coalesce((select sum(tr.amount) from transfers tr where tr.from_account_id = a.id), 0)
    as balance
from accounts a;
grant select on account_balances to authenticated;

-- ---------- 2) Alert log (each alert is sent once per period) ----------
create table if not exists alert_log (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  ref_id text not null,
  period text not null,
  sent_at timestamptz not null default now(),
  unique (user_id, kind, ref_id, period)
);
alter table alert_log enable row level security;
drop policy if exists "own alerts" on alert_log;
create policy "own alerts" on alert_log for select using (auth.uid() = user_id);
grant select on alert_log to authenticated;

-- ---------- 3) Helpers ----------
create or replace function to_base(amount numeric, cur text, base text, rate numeric)
returns numeric language sql immutable as $$
  select case
    when cur is null or cur = base then amount
    when cur = 'KHR' and base = 'USD' then amount / nullif(rate, 0)
    when cur = 'USD' and base = 'KHR' then amount * rate
    else amount end
$$;

create or replace function fmt_money(amount numeric, cur text)
returns text language sql immutable as $$
  select case when cur = 'KHR'
    then trim(to_char(round(coalesce(amount, 0)), 'FM999,999,999,999,990')) || ' ៛'
    else '$' || trim(to_char(coalesce(amount, 0), 'FM999,999,999,990.00')) end
$$;

create or replace function html_esc(t text)
returns text language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
$$;

create or replace function cat_label(n text, lang text)
returns text language sql immutable as $$
  select case when lang = 'km' then
    case lower(trim(coalesce(n, '')))
      when 'salary' then 'ប្រាក់ខែ' when 'food' then 'អាហារ' when 'transport' then 'ការធ្វើដំណើរ'
      when 'shopping' then 'ការទិញទំនិញ' when 'bills' then 'វិក្កយបត្រ' when 'health' then 'សុខភាព'
      when 'fun' then 'កម្សាន្ត' else n end
  else n end
$$;

create or replace function month_label(d date, lang text)
returns text language sql immutable as $$
  select case when lang = 'km'
    then (array['មករា','កុម្ភៈ','មីនា','មេសា','ឧសភា','មិថុនា','កក្កដា','សីហា','កញ្ញា','តុលា','វិច្ឆិកា','ធ្នូ'])[extract(month from d)::int]
         || ' ' || extract(year from d)::int
    else to_char(d, 'FMMonth YYYY') end
$$;

create or replace function day_label(d date, lang text)
returns text language sql immutable as $$
  select case when lang = 'km'
    then extract(day from d)::int || ' ' ||
         (array['មករា','កុម្ភៈ','មីនា','មេសា','ឧសភា','មិថុនា','កក្កដា','សីហា','កញ្ញា','តុលា','វិច្ឆិកា','ធ្នូ'])[extract(month from d)::int]
    else to_char(d, 'Mon FMDD') end
$$;

-- ---------- 4) Sending ----------
create or replace function tg_send(chat text, msg text)
returns boolean language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'telegram_bot_token' limit 1;
  if tok is null or coalesce(chat, '') = '' then return false; end if;
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || tok || '/sendMessage',
    body := jsonb_build_object('chat_id', chat, 'text', msg, 'parse_mode', 'HTML', 'disable_web_page_preview', true),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return true;
end;
$$;
revoke execute on function tg_send(text, text) from public, anon, authenticated;

create or replace function alert_once(uid uuid, k text, ref text, per text, msg text)
returns void language plpgsql security definer set search_path = public as $$
declare chat text; enabled boolean;
begin
  select telegram_chat_id, alerts_enabled into chat, enabled from profiles where id = uid;
  if not coalesce(enabled, false) or coalesce(chat, '') = '' then return; end if;
  insert into alert_log (user_id, kind, ref_id, period) values (uid, k, ref, per) on conflict do nothing;
  if found then perform tg_send(chat, msg); end if;
end;
$$;
revoke execute on function alert_once(uuid, text, text, text, text) from public, anon, authenticated;

-- ---------- 5) Instant alerts: over budget / near budget ----------
create or replace function trg_budget_check()
returns trigger language plpgsql security definer set search_path = public as $$
declare p record; b numeric; spent numeric; per date; cat text; km boolean; pct int;
begin
  begin
    if new.amount >= 0 or new.category_id is null then return new; end if;
    per := date_trunc('month', new.occurred_on)::date;
    select amount into b from budgets where user_id = new.user_id and category_id = new.category_id and period = per;
    if b is null or b <= 0 then return new; end if;
    select * into p from profiles where id = new.user_id;
    km := p.alert_lang = 'km';
    select coalesce(sum(to_base(-t.amount, coalesce(a.currency, p.base_currency), p.base_currency, p.khr_per_usd)), 0)
      into spent
      from transactions t left join accounts a on a.id = t.account_id
     where t.user_id = new.user_id and t.category_id = new.category_id and t.amount < 0
       and t.occurred_on >= per and t.occurred_on < (per + interval '1 month');
    select html_esc(cat_label(name, p.alert_lang)) into cat from categories where id = new.category_id;
    pct := round(spent / b * 100);
    if spent > b then
      perform alert_once(new.user_id, 'over_budget', new.category_id::text, to_char(per, 'YYYY-MM'),
        case when km
          then '⚠️ <b>លើសថវិកា</b>' || E'\n' || cat || '៖ បានចំណាយ ' || fmt_money(spent, p.base_currency) || ' លើថវិកា ' || fmt_money(b, p.base_currency) || ' (' || month_label(per, 'km') || ')'
          else '⚠️ <b>Over budget</b>' || E'\n' || cat || ': ' || fmt_money(spent, p.base_currency) || ' spent of ' || fmt_money(b, p.base_currency) || ' (' || month_label(per, 'en') || ')'
        end);
    elsif spent >= b * 0.9 then
      perform alert_once(new.user_id, 'near_budget', new.category_id::text, to_char(per, 'YYYY-MM'),
        case when km
          then '🔶 <b>ថវិកាជិតអស់</b>' || E'\n' || cat || '៖ បានប្រើ ' || pct || '% (' || fmt_money(spent, p.base_currency) || ' / ' || fmt_money(b, p.base_currency) || ')'
          else '🔶 <b>Budget almost used</b>' || E'\n' || cat || ': ' || pct || '% used (' || fmt_money(spent, p.base_currency) || ' of ' || fmt_money(b, p.base_currency) || ')'
        end);
    end if;
  exception when others then
    raise warning 'budget alert skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
drop trigger if exists trg_txn_budget on transactions;
create trigger trg_txn_budget
  after insert or update of amount, category_id, occurred_on on transactions
  for each row execute function trg_budget_check();

-- ---------- 6) Instant alerts: savings goal reached ----------
create or replace function trg_goal_check()
returns trigger language plpgsql security definer set search_path = public as $$
declare p record;
begin
  begin
    if new.target_amount > 0 and new.saved_amount >= new.target_amount
       and (tg_op = 'INSERT' or old.saved_amount < old.target_amount) then
      select * into p from profiles where id = new.user_id;
      perform alert_once(new.user_id, 'goal_reached', new.id::text, 'once',
        case when p.alert_lang = 'km'
          then '🎉 <b>សម្រេចគោលដៅសន្សំ!</b>' || E'\n' || html_esc(new.name) || '៖ បានសន្សំ ' || fmt_money(new.saved_amount, p.base_currency)
          else '🎉 <b>Savings goal reached!</b>' || E'\n' || html_esc(new.name) || ': ' || fmt_money(new.saved_amount, p.base_currency) || ' saved'
        end);
    end if;
  exception when others then
    raise warning 'goal alert skipped: %', sqlerrm;
  end;
  return new;
end;
$$;
drop trigger if exists trg_goals_reached on goals;
create trigger trg_goals_reached
  after insert or update of saved_amount, target_amount on goals
  for each row execute function trg_goal_check();

-- ---------- 7) Daily: repayment & bill reminders (3 days before + due day) ----------
create or replace function due_head(kind text, diff int, lang text)
returns text language sql immutable as $$
  select case
    when kind = 'bill' and diff = 0 then case when lang = 'km' then '🧾 <b>វិក្កយបត្រដល់កំណត់ថ្ងៃនេះ</b>' else '🧾 <b>Bill due today</b>' end
    when kind = 'bill' then case when lang = 'km' then '🧾 <b>វិក្កយបត្រដល់កំណត់ក្នុង ' || diff || ' ថ្ងៃ</b>' else '🧾 <b>Bill due in ' || diff || ' day' || case when diff > 1 then 's' else '' end || '</b>' end
    when diff = 0 then case when lang = 'km' then '⏰ <b>ត្រូវសងថ្ងៃនេះ</b>' else '⏰ <b>Repayment due today</b>' end
    else case when lang = 'km' then '⏰ <b>ត្រូវសងក្នុងរយៈពេល ' || diff || ' ថ្ងៃ</b>' else '⏰ <b>Repayment due in ' || diff || ' day' || case when diff > 1 then 's' else '' end || '</b>' end
  end
$$;

create or replace function run_daily_alerts()
returns integer language plpgsql security definer set search_path = public as $$
declare
  p record; r record; n int := 0; diff int; due date; lang text;
  today date := (now() at time zone 'Asia/Phnom_Penh')::date;
  mstart date := date_trunc('month', (now() at time zone 'Asia/Phnom_Penh'))::date;
  last_day int := extract(day from (date_trunc('month', (now() at time zone 'Asia/Phnom_Penh')) + interval '1 month - 1 day'))::int;
  per text := to_char(date_trunc('month', (now() at time zone 'Asia/Phnom_Penh')), 'YYYY-MM');
begin
  for p in select * from profiles where alerts_enabled and coalesce(telegram_chat_id, '') <> '' loop
    lang := p.alert_lang;

    -- loans / debts
    for r in select * from debts where user_id = p.id and due_day is not null and balance > 0 loop
      due := mstart + (least(r.due_day, last_day) - 1); diff := due - today;
      if diff between 0 and 3 then
        perform alert_once(p.id, case when diff = 0 then 'debt_due_today' else 'debt_due_soon' end, r.id::text, per,
          due_head('debt', diff, lang) || E'\n' || html_esc(r.name) || ': ' ||
          case when lang = 'km' then 'អប្បបរមា ' else 'min ' end || fmt_money(r.min_payment, r.currency) || ' · ' ||
          case when lang = 'km' then 'សមតុល្យ ' else 'balance ' end || fmt_money(r.balance, r.currency) || ' · ' ||
          case when lang = 'km' then 'ថ្ងៃកំណត់ ' else 'due ' end || day_label(due, lang));
        n := n + 1;
      end if;
    end loop;

    -- credit-card accounts with a payment day and money owed
    for r in select * from account_balances where user_id = p.id and type = 'card' and due_day is not null and balance < 0 loop
      due := mstart + (least(r.due_day, last_day) - 1); diff := due - today;
      if diff between 0 and 3 then
        perform alert_once(p.id, case when diff = 0 then 'card_due_today' else 'card_due_soon' end, r.id::text, per,
          due_head('card', diff, lang) || E'\n' || html_esc(r.name) || ': ' ||
          case when lang = 'km' then 'ជំពាក់ ' else 'owed ' end || fmt_money(-r.balance, r.currency) || ' · ' ||
          case when lang = 'km' then 'ថ្ងៃកំណត់ ' else 'due ' end || day_label(due, lang));
        n := n + 1;
      end if;
    end loop;

    -- recurring bills not yet logged this month
    for r in
      select b.*, coalesce(a.currency, p.base_currency) as cur
        from bills b left join accounts a on a.id = b.account_id
       where b.user_id = p.id and b.active and b.due_day is not null
         and (b.last_posted is null or b.last_posted < mstart)
    loop
      due := mstart + (least(r.due_day, last_day) - 1); diff := due - today;
      if diff between 0 and 3 then
        perform alert_once(p.id, case when diff = 0 then 'bill_due_today' else 'bill_due_soon' end, r.id::text, per,
          due_head('bill', diff, lang) || E'\n' || html_esc(r.name) || ': ' || fmt_money(r.amount, r.cur) || ' · ' ||
          case when lang = 'km' then 'ថ្ងៃកំណត់ ' else 'due ' end || day_label(due, lang));
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end;
$$;
revoke execute on function run_daily_alerts() from public, anon, authenticated;

-- ---------- 8) Monthly report ----------
create or replace function build_monthly_report(uid uuid, mstart date)
returns text language plpgsql security definer set search_path = public as $$
declare
  p record; km boolean; inc numeric; spend numeric; nw numeric; tops text; overs text; goals_line text; net numeric;
  mend date := (mstart + interval '1 month')::date; base text;
begin
  select * into p from profiles where id = uid;
  km := p.alert_lang = 'km'; base := p.base_currency;

  select coalesce(sum(case when t.amount > 0 then to_base(t.amount, coalesce(a.currency, base), base, p.khr_per_usd) end), 0),
         coalesce(sum(case when t.amount < 0 then to_base(-t.amount, coalesce(a.currency, base), base, p.khr_per_usd) end), 0)
    into inc, spend
    from transactions t left join accounts a on a.id = t.account_id
   where t.user_id = uid and t.occurred_on >= mstart and t.occurred_on < mend;
  net := inc - spend;

  select string_agg(html_esc(x.lbl) || ' ' || fmt_money(x.s, base), ' · ' order by x.s desc) into tops
    from (select cat_label(coalesce(c.name, case when km then 'ផ្សេងៗ' else 'Other' end), p.alert_lang) as lbl,
                 sum(to_base(-t.amount, coalesce(a.currency, base), base, p.khr_per_usd)) as s
            from transactions t
            left join accounts a on a.id = t.account_id
            left join categories c on c.id = t.category_id
           where t.user_id = uid and t.amount < 0 and t.occurred_on >= mstart and t.occurred_on < mend
           group by 1 order by 2 desc limit 3) x;

  select string_agg(html_esc(cat_label(c.name, p.alert_lang)) || ' (' || fmt_money(sp.s, base) || ' / ' || fmt_money(b.amount, base) || ')', ' · ')
    into overs
    from budgets b
    join categories c on c.id = b.category_id
    join lateral (
      select coalesce(sum(to_base(-t.amount, coalesce(a.currency, base), base, p.khr_per_usd)), 0) as s
        from transactions t left join accounts a on a.id = t.account_id
       where t.user_id = uid and t.category_id = b.category_id and t.amount < 0
         and t.occurred_on >= mstart and t.occurred_on < mend) sp on true
   where b.user_id = uid and b.period = mstart and b.amount > 0 and sp.s > b.amount;

  select string_agg(html_esc(g.name) || ' ' || least(100, round(g.saved_amount / nullif(g.target_amount, 0) * 100))::int || '%', ' · ')
    into goals_line from goals g where g.user_id = uid;

  select coalesce(sum(to_base(balance, currency, base, p.khr_per_usd)), 0) into nw from account_balances where user_id = uid;

  if km then
    return '📊 <b>MyMoney — របាយការណ៍ខែ ' || month_label(mstart, 'km') || '</b>' || E'\n\n' ||
      'ចំណូល៖ ' || fmt_money(inc, base) || E'\n' ||
      'ចំណាយ៖ ' || fmt_money(spend, base) || E'\n' ||
      'សុទ្ធ៖ ' || case when net >= 0 then '+' else '-' end || fmt_money(abs(net), base) || E'\n' ||
      coalesce(E'\n' || 'ចំណាយច្រើនបំផុត៖ ' || tops, '') ||
      coalesce(E'\n' || 'លើសថវិកា៖ ' || overs, '') ||
      coalesce(E'\n' || 'គោលដៅ៖ ' || goals_line, '') || E'\n\n' ||
      'ទ្រព្យសម្បត្តិសុទ្ធបច្ចុប្បន្ន៖ <b>' || fmt_money(nw, base) || '</b>';
  end if;
  return '📊 <b>MyMoney — ' || month_label(mstart, 'en') || ' report</b>' || E'\n\n' ||
    'Income: ' || fmt_money(inc, base) || E'\n' ||
    'Spending: ' || fmt_money(spend, base) || E'\n' ||
    'Net: ' || case when net >= 0 then '+' else '-' end || fmt_money(abs(net), base) || E'\n' ||
    coalesce(E'\n' || 'Top spending: ' || tops, '') ||
    coalesce(E'\n' || 'Over budget: ' || overs, '') ||
    coalesce(E'\n' || 'Goals: ' || goals_line, '') || E'\n\n' ||
    'Net worth now: <b>' || fmt_money(nw, base) || '</b>';
end;
$$;
revoke execute on function build_monthly_report(uuid, date) from public, anon, authenticated;

create or replace function send_monthly_reports()
returns integer language plpgsql security definer set search_path = public as $$
declare p record; n int := 0;
  prev date := date_trunc('month', (now() at time zone 'Asia/Phnom_Penh') - interval '1 month')::date;
begin
  for p in select id from profiles where alerts_enabled and coalesce(telegram_chat_id, '') <> '' loop
    perform alert_once(p.id, 'monthly_report', 'report', to_char(prev, 'YYYY-MM'), build_monthly_report(p.id, prev));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function send_monthly_reports() from public, anon, authenticated;

-- ---------- 9) Buttons in the app (signed-in user only, their own chat) ----------
create or replace function send_test_alert()
returns text language plpgsql security definer set search_path = public as $$
declare p record; has_token boolean;
begin
  select * into p from profiles where id = auth.uid();
  if p is null then return 'no_profile'; end if;
  if coalesce(p.telegram_chat_id, '') = '' then return 'no_chat'; end if;
  select exists(select 1 from vault.decrypted_secrets where name = 'telegram_bot_token') into has_token;
  if not has_token then return 'no_token'; end if;
  perform tg_send(p.telegram_chat_id,
    case when p.alert_lang = 'km'
      then '✅ <b>MyMoney</b> បានភ្ជាប់ការជូនដំណឹងរួចរាល់។ អ្នកនឹងទទួលបានការជូនដំណឹងអំពីថវិកា គោលដៅសន្សំ ការសងបំណុល និងរបាយការណ៍ប្រចាំខែនៅទីនេះ។'
      else '✅ <b>MyMoney</b> alerts are connected. Budget, savings goal, repayment alerts and the monthly report will arrive here.'
    end);
  return 'sent';
end;
$$;
grant execute on function send_test_alert() to authenticated;

create or replace function send_my_report()
returns text language plpgsql security definer set search_path = public as $$
declare p record; has_token boolean;
begin
  select * into p from profiles where id = auth.uid();
  if p is null then return 'no_profile'; end if;
  if coalesce(p.telegram_chat_id, '') = '' then return 'no_chat'; end if;
  select exists(select 1 from vault.decrypted_secrets where name = 'telegram_bot_token') into has_token;
  if not has_token then return 'no_token'; end if;
  perform tg_send(p.telegram_chat_id, build_monthly_report(p.id, date_trunc('month', (now() at time zone 'Asia/Phnom_Penh'))::date));
  return 'sent';
end;
$$;
grant execute on function send_my_report() to authenticated;

-- ---------- 10) Schedules (pg_cron, times in UTC) ----------
create extension if not exists pg_cron;
select cron.schedule('mymoney-daily-alerts',   '0 1 * * *',  $$ select public.run_daily_alerts(); $$);     -- 08:00 Cambodia
select cron.schedule('mymoney-monthly-report', '30 1 1 * *', $$ select public.send_monthly_reports(); $$); -- 08:30 on the 1st
