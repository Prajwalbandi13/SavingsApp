/*
# Personal Finance App — Core Schema (single-tenant, no auth)

This migration creates the complete data model for a mobile-first personal finance app
that helps users track money, understand what they can safely spend, and monitor
investments and goals. The app is single-tenant (no sign-in screen), so all tables
use anon+authenticated CRUD policies with `USING (true)` because the data is
intentionally shared/public within this single-user app.

## New Tables

1. **app_user** — the single user's profile (name, currency, salary frequency/day).
2. **transactions** — every money event: expenses, income, investments, money lent/returned.
3. **recurring_payments** — repeating commitments (rent, SIP, subscriptions, bills).
4. **investments** — manual investment holdings (mutual funds, SIPs, stocks, FD, gold, etc.).
5. **goals** — savings goals (emergency fund, vacation, laptop, etc.).
6. **debts** — money lent to / borrowed from people (track who owes you).

## Security

- RLS enabled on every table.
- 4 policies (SELECT/INSERT/UPDATE/DELETE) per table, scoped to `anon, authenticated`
  with `USING (true)` / `WITH CHECK (true)` because this is a single-tenant no-auth app
  where the anon-key frontend must read and write its own data.

## Notes

1. All money amounts stored as `numeric(14,2)` for precise INR calculations.
2. Dates stored as `date` (not timestamp) for transaction/recurring dates; `created_at`
   as `timestamptz` for audit.
3. Enum-like columns use `text` with a CHECK constraint for flexibility.
4. `debts.direction` = 'lent' (you lent money out) or 'borrowed' (you owe someone).
5. `debts.status` = 'open' or 'settled'.
*/

-- ============================================================
-- app_user: single user profile
-- ============================================================
CREATE TABLE IF NOT EXISTS app_user (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Prajwal',
  currency text NOT NULL DEFAULT 'INR',
  salary_frequency text NOT NULL DEFAULT 'monthly'
    CHECK (salary_frequency IN ('monthly','twice_monthly','weekly','irregular','student')),
  salary_day integer CHECK (salary_day IS NULL OR (salary_day BETWEEN 1 AND 31)),
  monthly_income numeric(14,2) NOT NULL DEFAULT 0,
  current_balance numeric(14,2) NOT NULL DEFAULT 0,
  onboarded boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE app_user ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_app_user" ON app_user;
CREATE POLICY "anon_select_app_user" ON app_user FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_app_user" ON app_user;
CREATE POLICY "anon_insert_app_user" ON app_user FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_app_user" ON app_user;
CREATE POLICY "anon_update_app_user" ON app_user FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_app_user" ON app_user;
CREATE POLICY "anon_delete_app_user" ON app_user FOR DELETE
  TO anon, authenticated USING (true);

-- ============================================================
-- transactions: every money event
-- ============================================================
CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('expense','income','investment','lent','returned')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  category text NOT NULL DEFAULT 'Other',
  description text NOT NULL DEFAULT '',
  date date NOT NULL DEFAULT CURRENT_DATE,
  recurring boolean NOT NULL DEFAULT false,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_transactions" ON transactions;
CREATE POLICY "anon_select_transactions" ON transactions FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_transactions" ON transactions;
CREATE POLICY "anon_insert_transactions" ON transactions FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_transactions" ON transactions;
CREATE POLICY "anon_update_transactions" ON transactions FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_transactions" ON transactions;
CREATE POLICY "anon_delete_transactions" ON transactions FOR DELETE
  TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions (type);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (category);

-- ============================================================
-- recurring_payments: repeating commitments
-- ============================================================
CREATE TABLE IF NOT EXISTS recurring_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  frequency text NOT NULL DEFAULT 'monthly'
    CHECK (frequency IN ('weekly','monthly','quarterly','yearly')),
  next_date date NOT NULL,
  category text NOT NULL DEFAULT 'Bills',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE recurring_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_recurring" ON recurring_payments;
CREATE POLICY "anon_select_recurring" ON recurring_payments FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_recurring" ON recurring_payments;
CREATE POLICY "anon_insert_recurring" ON recurring_payments FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_recurring" ON recurring_payments;
CREATE POLICY "anon_update_recurring" ON recurring_payments FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_recurring" ON recurring_payments;
CREATE POLICY "anon_delete_recurring" ON recurring_payments FOR DELETE
  TO anon, authenticated USING (true);

-- ============================================================
-- investments: manual holdings
-- ============================================================
CREATE TABLE IF NOT EXISTS investments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL DEFAULT 'mutual_fund'
    CHECK (type IN ('mutual_fund','sip','stock','fd','gold','nps','other')),
  amount_invested numeric(14,2) NOT NULL DEFAULT 0,
  current_value numeric(14,2) NOT NULL DEFAULT 0,
  sip_amount numeric(14,2) DEFAULT 0,
  sip_frequency text DEFAULT 'monthly'
    CHECK (sip_frequency IS NULL OR sip_frequency IN ('weekly','monthly','quarterly','yearly')),
  next_sip_date date,
  started_date date,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE investments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_investments" ON investments;
CREATE POLICY "anon_select_investments" ON investments FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_investments" ON investments;
CREATE POLICY "anon_insert_investments" ON investments FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_investments" ON investments;
CREATE POLICY "anon_update_investments" ON investments FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_investments" ON investments;
CREATE POLICY "anon_delete_investments" ON investments FOR DELETE
  TO anon, authenticated USING (true);

-- ============================================================
-- goals: savings goals
-- ============================================================
CREATE TABLE IF NOT EXISTS goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  target_amount numeric(14,2) NOT NULL CHECK (target_amount > 0),
  current_amount numeric(14,2) NOT NULL DEFAULT 0,
  target_date date,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_goals" ON goals;
CREATE POLICY "anon_select_goals" ON goals FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_goals" ON goals;
CREATE POLICY "anon_insert_goals" ON goals FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_goals" ON goals;
CREATE POLICY "anon_update_goals" ON goals FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_goals" ON goals;
CREATE POLICY "anon_delete_goals" ON goals FOR DELETE
  TO anon, authenticated USING (true);

-- ============================================================
-- debts: money lent / borrowed from people
-- ============================================================
CREATE TABLE IF NOT EXISTS debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  direction text NOT NULL CHECK (direction IN ('lent','borrowed')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','settled')),
  date date NOT NULL DEFAULT CURRENT_DATE,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE debts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_debts" ON debts;
CREATE POLICY "anon_select_debts" ON debts FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_debts" ON debts;
CREATE POLICY "anon_insert_debts" ON debts FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_debts" ON debts;
CREATE POLICY "anon_update_debts" ON debts FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_debts" ON debts;
CREATE POLICY "anon_delete_debts" ON debts FOR DELETE
  TO anon, authenticated USING (true);