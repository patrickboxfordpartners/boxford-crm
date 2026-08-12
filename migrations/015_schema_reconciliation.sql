-- Schema reconciliation: add missing tables, columns, and indexes
-- Safe to run multiple times (all statements are idempotent)

-- ── Missing columns on contacts ───────────────────────────────────
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS mercury_customer_id TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;

-- ── Missing columns on invoices (replace dead stripe_invoice_id) ──
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mercury_invoice_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mercury_customer_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mercury_slug TEXT;

-- ── Missing tables: stripe_payments ───────────────────────────────
CREATE TABLE IF NOT EXISTS stripe_payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id        UUID REFERENCES contacts(id) ON DELETE SET NULL,
  stripe_id         TEXT UNIQUE NOT NULL,
  type              TEXT NOT NULL CHECK (type IN ('charge', 'refund')),
  status            TEXT NOT NULL,
  amount_cents      INTEGER NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'usd',
  description       TEXT,
  stripe_created_at TIMESTAMPTZ,
  synced_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Missing tables: stripe_subscriptions ──────────────────────────
CREATE TABLE IF NOT EXISTS stripe_subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id            UUID REFERENCES contacts(id) ON DELETE SET NULL,
  stripe_id             TEXT UNIQUE NOT NULL,
  status                TEXT NOT NULL,
  amount_cents          INTEGER NOT NULL DEFAULT 0,
  currency              TEXT NOT NULL DEFAULT 'usd',
  interval              TEXT NOT NULL DEFAULT 'month',
  current_period_start  TIMESTAMPTZ,
  current_period_end    TIMESTAMPTZ,
  synced_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Missing indexes ───────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_contacts_email_lower     ON contacts(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_contacts_mercury_cust    ON contacts(mercury_customer_id);
CREATE INDEX IF NOT EXISTS idx_contacts_stripe_cust     ON contacts(stripe_customer_id);

CREATE INDEX IF NOT EXISTS idx_tasks_completed          ON tasks(due_date) WHERE completed = false;

CREATE INDEX IF NOT EXISTS idx_pipeline_stage_log_item  ON pipeline_stage_log(pipeline_item_id);
CREATE INDEX IF NOT EXISTS idx_deal_contacts_item       ON deal_contacts(pipeline_item_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer       ON referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referred       ON referrals(referred_id);
CREATE INDEX IF NOT EXISTS idx_email_threads_contact    ON email_threads(contact_id);

CREATE INDEX IF NOT EXISTS idx_signal_events_prospect   ON signal_events(prospect_id, processed);
CREATE INDEX IF NOT EXISTS idx_outreach_queue_prospect  ON outreach_queue(prospect_id);
CREATE INDEX IF NOT EXISTS idx_outreach_queue_status    ON outreach_queue(status);
CREATE INDEX IF NOT EXISTS idx_outreach_queue_postmark  ON outreach_queue(postmark_message_id);
CREATE INDEX IF NOT EXISTS idx_outreach_engage_prospect ON outreach_engagement(prospect_id);

CREATE INDEX IF NOT EXISTS idx_stripe_payments_contact  ON stripe_payments(contact_id);
CREATE INDEX IF NOT EXISTS idx_stripe_subs_contact      ON stripe_subscriptions(contact_id);
CREATE INDEX IF NOT EXISTS idx_invoices_mercury_id      ON invoices(mercury_invoice_id);
