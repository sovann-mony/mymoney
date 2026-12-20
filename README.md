# MyMoney — personal finance control

A personal finance web app: accounts, transactions, budgets, goals, bills and debts.
Static front-end (HTML/CSS/vanilla JS) + Supabase (Postgres, Auth, Row Level Security).
Same stack as Credit Card Hub — runs on localhost first, then deploys free to GitHub Pages.

---

## What's inside

```
mymoney-app/
├─ index.html            # app shell (auth + screens + nav)
├─ css/styles.css        # styling
├─ js/
│  ├─ config.js          # ← put your Supabase URL + anon key here
│  ├─ supabaseClient.js  # creates the Supabase client
│  ├─ auth.js            # sign up / sign in / sign out
│  ├─ api.js             # all database reads/writes
│  └─ app.js             # router + screens + modals
├─ db/
│  └─ schema.sql         # run this once in Supabase
└─ README.md
```

---

## Setup (about 10 minutes)

### 1. Create a Supabase project
1. Go to https://supabase.com → **New project**.
2. Pick a name and a strong database password, choose the nearest region (Singapore is closest to Cambodia), create it.

### 2. Create the database
1. In your project: **SQL Editor → New query**.
2. Paste the whole contents of `db/schema.sql` and click **Run**.
   This creates all tables, security rules, and a trigger that gives every new
   user a profile and a starter set of categories.
   *(If you already ran an earlier `schema.sql` from before the transfers and
   bill-posting features, run `db/migration_phase2.sql` once instead of recreating.)*

#### Optional — automatic bill posting
1. **Database → Extensions** → search **pg_cron** → enable it.
2. SQL Editor → paste `db/auto_post.sql` → **Run**.
   This schedules a daily job (07:05 Cambodia time) that logs every bill with
   **Auto-post: on** as a transaction once its due date arrives. Turn auto-post
   on per bill in the app (it needs a "Pay from" account).

#### USD + KHR accounts and Telegram alerts
Run these after `auto_post.sql`:
1. SQL Editor → paste `db/alerts_multicurrency.sql` → **Run**. This adds:
   - a currency (USD/KHR) on accounts and debts
   - payment due days for credit cards and loans
   - a KHR-per-USD rate, 4,100 by default, which you can change in **Settings**
   - the alert engine
2. Create a bot with **@BotFather** and add it to your Telegram group.
3. Store the bot token in Supabase: **Project Settings → Vault → Add new secret**.
   Name it exactly `telegram_bot_token` and paste the token as the value. The token
   stays on the server and is never put in the app's code.
4. In the app: **More → Settings → Telegram alerts**. Enter the group chat ID
   (it starts with `-`), switch alerts on, click **Save**, then click **Send test alert**.

What gets sent to the group:
- **Over budget**, plus a heads-up at 90% of a budget. Sent right away.
- **Goal reached**. Sent right away.
- **Card, loan and bill due dates**, 3 days before and on the day. Sent daily at 08:00 Cambodia time.
- **Monthly report** on the 1st at 08:30: income, spending, top categories, budgets, goals and net worth.

Alerts are written in the app's current language (English or Khmer).

### 3. Turn on email sign-in
1. **Authentication → Providers → Email** — make sure it's enabled.
2. For quick local testing, **Authentication → Sign In / Providers → Email**:
   turn **"Confirm email" OFF** so you can sign up and log in instantly.
   (Turn it back on before real use if you want email confirmation.)

### 4. Add your keys
1. **Project Settings → API**.
2. Copy **Project URL** and the **anon / public** key.
3. Open `js/config.js` and paste them in:
   ```js
   SUPABASE_URL: "https://xxxxx.supabase.co",
   SUPABASE_ANON_KEY: "eyJ...your-anon-key..."
   ```
   The anon key is meant to be public — Row Level Security (in `schema.sql`)
   is what keeps each user's data private.

### 5. Run it locally
The app must be served over http (not opened as a file), so Auth works:
```bash
cd mymoney-app
python3 -m http.server 5500
```
Open http://localhost:5500 — create an account, and start adding data.

---

## Deploy to GitHub Pages (free)

1. Create a public repo, e.g. `sovann-mony/mymoney`.
2. Push these files to it:
   ```bash
   git init
   git add .
   git commit -m "MyMoney: initial"
   git branch -M main
   git remote add origin https://github.com/sovann-mony/mymoney.git
   git push -u origin main
   ```
3. Repo **Settings → Pages → Source: `main` / root** → Save.
4. Your app is live at `https://sovann-mony.github.io/mymoney/`.
5. Back in Supabase, add that URL under **Authentication → URL Configuration →
   Site URL / Redirect URLs**.

---

## Open it as a Telegram Mini App

The app already includes Telegram's Mini App script (`js/telegram.js`), so inside
Telegram it goes full-screen, uses Telegram's Back button and confirm dialogs,
and opens CSV export in your normal browser.

1. In Telegram, open **@BotFather**.
2. New bot: send `/newbot`, choose a name (e.g. *MyMoney*) and a username ending in `bot`.
   (Or use an existing bot of yours.)
3. Send `/mybots` → pick the bot → **Bot Settings** → **Configure Mini App** →
   **Enable Mini App** → send `https://sovann-mony.github.io/mymoney/`.
4. Optional button in the chat: **Bot Settings → Menu Button** → URL
   `https://sovann-mony.github.io/mymoney/`, title `MyMoney`.
5. Open the bot and tap **Open** (or the menu button). Sign in once — the session is remembered.

## Features

- **Auth** — email + password, each person sees only their own data.
- **Dashboard** — net worth, income/spending this month, budget snapshot, recent activity.
- **Accounts** — bank, card, cash, e-wallet; balances update from transactions and transfers; move money between accounts with **Transfer**.
- **Transactions** — add income/expense, grouped by date, delete.
- **Budgets** — set a monthly limit per category, tracked against actual spend.
- **Goals** — savings goals with progress rings and "add funds".
- **Bills** — recurring bills with due dates, status badges (due soon / overdue / logged), one-tap "log payment", and **auto-post**: bills marked auto-post are logged for you on their due date by a daily server job (see below).
- **Dashboard chart** — daily spending for the current month with average per day.
- **Debts** — balances, APR, minimum payments.
- **Reports** — spending by category (donut) with **date-range filters** (this month / last month / 3M / 6M / this year), a 6-month income-vs-expense trend, and CSV export.
- **Settings** — name, base currency (USD, KHR, …), categories.
- **Language** — English / ខ្មែរ (Khmer), switchable on the sign-in screen and under More → Display. Default category names and dates are shown in Khmer too.
- **Theme** — Light / Dark / Auto (follows the phone, or Telegram's theme inside the Mini App). Saved per device.
- **Forgot password** — sends a reset link by email (Supabase Auth).

## Notes & next steps

- Account balance = opening balance + all its transactions (computed by the
  `account_balances` view).
- Ideas for later: multi-currency accounts, shared/household budgets,
  editing existing bills/transactions, and a PWA install (home-screen app).
