-- Boxford Partners Multi-Workspace CRM — Full Schema
-- Run in Neon SQL Editor to initialize or restore the database.
-- All statements are idempotent (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
-- Last updated: 2026-08-12

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── updated_at trigger ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ═══════════════════════════════════════════════════════════════════
-- Core Tables
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS contacts (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                  TEXT NOT NULL,
  email                 TEXT NOT NULL,
  phone                 TEXT,
  company               TEXT,
  title                 TEXT,
  workspace             TEXT NOT NULL DEFAULT 'Real Estate' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  contact_type          TEXT NOT NULL DEFAULT 'lead' CHECK (contact_type IN ('lead', 'client', 'partner', 'vendor', 'other')),
  status                TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'closed')),
  source                TEXT CHECK (source IN ('website', 'referral', 'manual', 'mailboxford', 'import', 'other')),
  tags                  TEXT[] DEFAULT '{}',
  notes                 TEXT,
  gravitas_score        TEXT CHECK (gravitas_score IN ('opportunity', 'noise', 'reputation', 'risk')),
  gravitas_signals      JSONB DEFAULT '{}',
  gravitas_rationale    TEXT,
  gravitas_scored_at    TIMESTAMPTZ,
  metadata              JSONB DEFAULT '{}',
  next_action           TEXT,
  next_action_date      DATE,
  last_activity_at      TIMESTAMPTZ,
  annual_revenue        TEXT,
  no_of_employees       TEXT,
  website               TEXT,
  industry              TEXT,
  communication_status  TEXT CHECK (communication_status IN ('open', 'replied', 'waiting', 'resolved')),
  lost_reason           TEXT,
  lost_notes            TEXT,
  sla_status            TEXT CHECK (sla_status IN ('fulfilled', 'failed', 'overdue', 'none')),
  referred_by_id        UUID REFERENCES contacts(id) ON DELETE SET NULL,
  mercury_customer_id   TEXT,
  stripe_customer_id    TEXT,
  latitude              DOUBLE PRECISION,
  longitude             DOUBLE PRECISION,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pipeline_items (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id            UUID REFERENCES contacts(id) ON DELETE CASCADE,
  workspace             TEXT NOT NULL DEFAULT 'Real Estate' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  stage                 TEXT NOT NULL,
  deal_name             TEXT,
  deal_value            INTEGER,
  close_date            DATE,
  probability           INTEGER CHECK (probability >= 0 AND probability <= 100),
  last_touch            DATE,
  next_action           TEXT,
  metadata              JSONB DEFAULT '{}',
  lost_reason           TEXT,
  lost_notes            TEXT,
  communication_status  TEXT CHECK (communication_status IN ('open', 'replied', 'waiting', 'resolved')),
  sla_status            TEXT CHECK (sla_status IN ('fulfilled', 'failed', 'overdue', 'none')),
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activities (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id        UUID REFERENCES contacts(id) ON DELETE CASCADE,
  type              TEXT NOT NULL CHECK (type IN ('call', 'email', 'meeting', 'note', 'system')),
  description       TEXT NOT NULL,
  date              DATE NOT NULL DEFAULT CURRENT_DATE,
  pipeline_item_id  UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace           TEXT CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  description         TEXT NOT NULL,
  due_date            DATE NOT NULL,
  completed           BOOLEAN DEFAULT false,
  linked_contact_id   UUID REFERENCES contacts(id) ON DELETE SET NULL,
  priority            TEXT CHECK (priority IN ('low', 'medium', 'high')),
  assigned_to         TEXT,
  start_date          DATE,
  pipeline_item_id    UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inbox_items (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace           TEXT NOT NULL DEFAULT 'Real Estate' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  from_name           TEXT,
  from_email          TEXT NOT NULL,
  from_phone          TEXT,
  subject             TEXT NOT NULL,
  preview             TEXT NOT NULL,
  classification      TEXT NOT NULL CHECK (classification IN ('opportunity', 'noise', 'reputation', 'risk')),
  recommended_action  TEXT NOT NULL,
  handled             BOOLEAN DEFAULT false,
  date                DATE NOT NULL,
  signals             JSONB DEFAULT '{}',
  rationale           TEXT,
  full_text           TEXT,
  contact_id          UUID REFERENCES contacts(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS idempotency_cache (
  key         TEXT PRIMARY KEY,
  contact_id  UUID NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Proposals Module
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS proposals (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_item_id        UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,
  contact_id              UUID REFERENCES contacts(id) ON DELETE SET NULL,
  company_name            TEXT NOT NULL,
  contact_name            TEXT NOT NULL,
  contact_email           TEXT,
  company_url             TEXT,
  brief                   TEXT,
  status                  TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'accepted', 'declined')),
  proposal_data           JSONB NOT NULL DEFAULT '{}',
  analysis_data           JSONB,
  screenshot_base64       TEXT,
  template_id             UUID,
  first_viewed_at         TIMESTAMPTZ,
  deposit_amount_cents    INTEGER,
  deposit_paid_at         TIMESTAMPTZ,
  selected_tier_name      TEXT,
  selected_tier_price     TEXT,
  retainer_amount_cents   INTEGER,
  stripe_subscription_id  TEXT,
  retainer_started_at     TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS proposal_templates (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  slug          TEXT UNIQUE NOT NULL,
  category      TEXT NOT NULL CHECK (category IN ('website-rebuild', 'ai-integration', 'crm-automation', 'full-transformation', 'marketing-automation')),
  description   TEXT,
  template_data JSONB NOT NULL DEFAULT '{}',
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS proposal_versions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id     UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  version_number  INTEGER NOT NULL,
  proposal_data   JSONB NOT NULL DEFAULT '{}',
  saved_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sequences (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id     UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  contact_email   TEXT NOT NULL,
  contact_name    TEXT NOT NULL,
  company_name    TEXT NOT NULL,
  step            INTEGER DEFAULT 1,
  scheduled_at    TIMESTAMPTZ NOT NULL,
  sent_at         TIMESTAMPTZ,
  skipped_at      TIMESTAMPTZ,
  skip_reason     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Finance & Contracts
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS contracts (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id              UUID REFERENCES contacts(id) ON DELETE SET NULL,
  proposal_id             UUID REFERENCES proposals(id) ON DELETE SET NULL,
  documenso_document_id   TEXT,
  title                   TEXT NOT NULL,
  status                  TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('draft', 'sent', 'signed', 'completed', 'rejected', 'cancelled', 'expired')),
  value_cents             INTEGER,
  recipients              JSONB DEFAULT '[]',
  document_url            TEXT,
  notes                   TEXT,
  workspace               TEXT CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  completed_at            TIMESTAMPTZ,
  signed_at               TIMESTAMPTZ,
  rejected_at             TIMESTAMPTZ,
  cancelled_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1;

CREATE TABLE IF NOT EXISTS invoices (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id          UUID REFERENCES contacts(id) ON DELETE SET NULL,
  workspace           TEXT NOT NULL DEFAULT 'Consulting' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  invoice_number      TEXT NOT NULL,
  title               TEXT NOT NULL,
  subtotal_cents      INTEGER NOT NULL DEFAULT 0,
  tax_cents           INTEGER NOT NULL DEFAULT 0,
  total_cents         INTEGER NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'paid', 'overdue', 'cancelled', 'void')),
  issued_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date            DATE,
  paid_date           DATE,
  sent_at             TIMESTAMPTZ,
  line_items          JSONB NOT NULL DEFAULT '[]',
  proposal_id         UUID REFERENCES proposals(id) ON DELETE SET NULL,
  mercury_invoice_id  TEXT,
  mercury_customer_id TEXT,
  mercury_slug        TEXT,
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Portal & Client Access
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS portal_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id  UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  token       UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  label       TEXT,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id  UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  token       TEXT NOT NULL,
  proposal_id UUID REFERENCES proposals(id) ON DELETE SET NULL,
  section     TEXT,
  comment     TEXT NOT NULL,
  from_client BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id        UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  token             TEXT NOT NULL,
  file_name         TEXT NOT NULL,
  file_type         TEXT,
  file_size_bytes   INTEGER,
  content_base64    TEXT,
  uploaded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id        UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  file_name         TEXT NOT NULL,
  file_type         TEXT,
  file_size_bytes   INTEGER,
  content_base64    TEXT NOT NULL,
  uploaded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contact_documents_contact_id_idx ON contact_documents(contact_id);

-- ═══════════════════════════════════════════════════════════════════
-- Pipeline & Deal Management
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS pipeline_stage_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_item_id  UUID NOT NULL REFERENCES pipeline_items(id) ON DELETE CASCADE,
  contact_id        UUID REFERENCES contacts(id) ON DELETE SET NULL,
  from_stage        TEXT,
  to_stage          TEXT NOT NULL,
  changed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by        TEXT,
  note              TEXT
);

CREATE TABLE IF NOT EXISTS deal_contacts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_item_id  UUID NOT NULL REFERENCES pipeline_items(id) ON DELETE CASCADE,
  contact_id        UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  role              TEXT DEFAULT 'stakeholder',
  is_primary        BOOLEAN DEFAULT false,
  added_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_views (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('contacts', 'pipeline', 'tasks')),
  filters     JSONB DEFAULT '{}',
  columns     TEXT[],
  sort_by     TEXT,
  sort_dir    TEXT DEFAULT 'desc',
  is_public   BOOLEAN DEFAULT false,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referrals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id       UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  referred_id       UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  deal_value        INTEGER,
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'qualified', 'closed', 'paid')),
  reward_amount     INTEGER,
  reward_paid_at    TIMESTAMPTZ,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Prospecting System
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS prospect_watchlist (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name        TEXT NOT NULL,
  website_url         TEXT NOT NULL,
  industry            TEXT,
  location            TEXT,
  contact_name        TEXT,
  contact_email       TEXT,
  contact_title       TEXT,
  contact_linkedin    TEXT,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'converted', 'disqualified')),
  monitor_signals     TEXT[] DEFAULT '{job_posting,news,ad_spend,bad_reviews}',
  last_audit_at       TIMESTAMPTZ,
  audit_score         INTEGER,
  audit_data          JSONB,
  screenshot_b64      TEXT,
  prospect_score      INTEGER DEFAULT 0,
  score_rationale     TEXT,
  contact_id          UUID REFERENCES contacts(id) ON DELETE SET NULL,
  pipeline_item_id    UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,
  source              TEXT DEFAULT 'manual',
  tags                TEXT[] DEFAULT '{}',
  notes               TEXT,
  metadata            JSONB DEFAULT '{}',
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS signal_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id     UUID NOT NULL REFERENCES prospect_watchlist(id) ON DELETE CASCADE,
  signal_type     TEXT NOT NULL CHECK (signal_type IN ('job_posting', 'news', 'ad_spend', 'bad_reviews', 'site_change')),
  title           TEXT NOT NULL,
  detail          TEXT,
  source_url      TEXT,
  relevance_score INTEGER DEFAULT 50 CHECK (relevance_score >= 0 AND relevance_score <= 100),
  processed       BOOLEAN DEFAULT false,
  processed_at    TIMESTAMPTZ,
  raw_data        JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outreach_queue (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id         UUID NOT NULL REFERENCES prospect_watchlist(id) ON DELETE CASCADE,
  signal_event_id     UUID REFERENCES signal_events(id) ON DELETE SET NULL,
  to_email            TEXT NOT NULL,
  to_name             TEXT,
  subject             TEXT NOT NULL,
  html_body           TEXT NOT NULL,
  text_body           TEXT,
  has_audit_pdf       BOOLEAN DEFAULT false,
  has_mockup          BOOLEAN DEFAULT false,
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'edited', 'skipped', 'sent', 'failed')),
  reviewed_at         TIMESTAMPTZ,
  edited_body         TEXT,
  edited_subject      TEXT,
  skip_reason         TEXT,
  sent_at             TIMESTAMPTZ,
  postmark_message_id TEXT,
  drip_enrolled       BOOLEAN DEFAULT false,
  drip_enrolled_at    TIMESTAMPTZ,
  drip_sequence       TEXT,
  trigger_summary     TEXT,
  audit_summary       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outreach_engagement (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outreach_id     UUID NOT NULL REFERENCES outreach_queue(id) ON DELETE CASCADE,
  prospect_id     UUID NOT NULL REFERENCES prospect_watchlist(id) ON DELETE CASCADE,
  event_type      TEXT NOT NULL CHECK (event_type IN ('open', 'click', 'reply', 'bounce', 'spam_complaint')),
  event_data      JSONB,
  notified        BOOLEAN DEFAULT false,
  notified_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Communications & AI
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS email_threads (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id  UUID REFERENCES contacts(id) ON DELETE SET NULL,
  message_id  TEXT UNIQUE,
  direction   TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  from_email  TEXT NOT NULL,
  to_email    TEXT NOT NULL,
  subject     TEXT NOT NULL,
  body_text   TEXT,
  tag         TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          TEXT NOT NULL,
  model             TEXT NOT NULL,
  operation         TEXT NOT NULL,
  input_tokens      INTEGER,
  output_tokens     INTEGER,
  images_generated  INTEGER,
  cost_usd          DECIMAL(10,6),
  project           TEXT,
  feature           TEXT,
  user_id           TEXT,
  customer_id       TEXT,
  metadata          JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage_caps (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project               TEXT NOT NULL UNIQUE,
  monthly_cap_usd       DECIMAL(10,2) NOT NULL,
  alert_threshold_pct   INTEGER DEFAULT 75,
  block_threshold_pct   INTEGER DEFAULT 100,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id  UUID REFERENCES contacts(id) ON DELETE SET NULL,
  source      TEXT,
  rating      INTEGER CHECK (rating >= 1 AND rating <= 5),
  content     TEXT,
  reviewer    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Indexes
-- ═══════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_contacts_email           ON contacts(email);
-- Unique index required by CSV import ON CONFLICT (email).
-- idx_contacts_email is not unique and does not satisfy that clause.
CREATE UNIQUE INDEX IF NOT EXISTS uq_contacts_email     ON contacts(email);
CREATE INDEX IF NOT EXISTS idx_contacts_workspace       ON contacts(workspace);
CREATE INDEX IF NOT EXISTS idx_contacts_type            ON contacts(contact_type);
CREATE INDEX IF NOT EXISTS idx_contacts_gravitas        ON contacts(gravitas_score);
CREATE INDEX IF NOT EXISTS idx_contacts_status          ON contacts(status);
CREATE INDEX IF NOT EXISTS idx_activities_contact       ON activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_contact         ON pipeline_items(contact_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_workspace       ON pipeline_items(workspace);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage           ON pipeline_items(stage);
CREATE INDEX IF NOT EXISTS idx_tasks_workspace          ON tasks(workspace);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date           ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_contact            ON tasks(linked_contact_id);
CREATE INDEX IF NOT EXISTS idx_inbox_workspace          ON inbox_items(workspace);
CREATE INDEX IF NOT EXISTS idx_inbox_handled            ON inbox_items(handled);
CREATE INDEX IF NOT EXISTS idx_inbox_classification     ON inbox_items(classification);

CREATE INDEX IF NOT EXISTS proposals_contact_id_idx     ON proposals(contact_id);
CREATE INDEX IF NOT EXISTS proposals_pipeline_item_idx  ON proposals(pipeline_item_id);
CREATE INDEX IF NOT EXISTS proposals_status_idx         ON proposals(status);
CREATE INDEX IF NOT EXISTS proposal_versions_id_idx     ON proposal_versions(proposal_id);
CREATE INDEX IF NOT EXISTS sequences_proposal_id_idx    ON sequences(proposal_id);
CREATE INDEX IF NOT EXISTS sequences_scheduled_idx      ON sequences(scheduled_at) WHERE sent_at IS NULL;

CREATE INDEX IF NOT EXISTS contracts_contact_id_idx     ON contracts(contact_id);
CREATE INDEX IF NOT EXISTS contracts_proposal_id_idx    ON contracts(proposal_id);
CREATE INDEX IF NOT EXISTS contracts_documenso_id_idx   ON contracts(documenso_document_id);
CREATE INDEX IF NOT EXISTS invoices_contact_id_idx      ON invoices(contact_id);
CREATE INDEX IF NOT EXISTS invoices_proposal_id_idx     ON invoices(proposal_id);
CREATE INDEX IF NOT EXISTS invoices_status_idx          ON invoices(status);

CREATE INDEX IF NOT EXISTS portal_tokens_token_idx      ON portal_tokens(token);
CREATE INDEX IF NOT EXISTS portal_tokens_contact_idx    ON portal_tokens(contact_id);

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

-- ═══════════════════════════════════════════════════════════════════
-- Triggers
-- ═══════════════════════════════════════════════════════════════════

DO $$ BEGIN
  CREATE TRIGGER update_contacts_updated_at       BEFORE UPDATE ON contacts       FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER update_pipeline_items_updated_at BEFORE UPDATE ON pipeline_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER update_tasks_updated_at          BEFORE UPDATE ON tasks          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TRIGGER update_inbox_items_updated_at    BEFORE UPDATE ON inbox_items    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
