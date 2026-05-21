-- Migration 011: Frappe CRM features
-- Fully idempotent — uses ADD COLUMN IF NOT EXISTS and CREATE TABLE IF NOT EXISTS

-- ═══════════════════════════════════════════════════════════════════
-- contacts table additions
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS annual_revenue TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS no_of_employees TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS industry TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS communication_status TEXT CHECK (communication_status IN ('open', 'replied', 'waiting', 'resolved'));
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS lost_reason TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS lost_notes TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS sla_status TEXT CHECK (sla_status IN ('fulfilled', 'failed', 'overdue', 'none')) DEFAULT 'none';
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS first_response_at TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS last_response_at TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS response_due_by TIMESTAMPTZ;

-- ═══════════════════════════════════════════════════════════════════
-- pipeline_items table additions
-- ═══════════════════════════════════════════════════════════════════

-- probability already exists in schema; skip with IF NOT EXISTS guard
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS probability INTEGER CHECK (probability >= 0 AND probability <= 100);
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS lost_reason TEXT;
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS lost_notes TEXT;
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS communication_status TEXT CHECK (communication_status IN ('open', 'replied', 'waiting', 'resolved'));
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS sla_status TEXT CHECK (sla_status IN ('fulfilled', 'failed', 'overdue', 'none')) DEFAULT 'none';
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS first_response_at TIMESTAMPTZ;
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS last_response_at TIMESTAMPTZ;
ALTER TABLE pipeline_items ADD COLUMN IF NOT EXISTS response_due_by TIMESTAMPTZ;

-- ═══════════════════════════════════════════════════════════════════
-- tasks table additions
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT CHECK (priority IN ('low', 'medium', 'high')) DEFAULT 'medium';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assigned_to TEXT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS pipeline_item_id UUID REFERENCES pipeline_items(id) ON DELETE SET NULL;

-- ═══════════════════════════════════════════════════════════════════
-- activities table additions
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE activities ADD COLUMN IF NOT EXISTS pipeline_item_id UUID REFERENCES pipeline_items(id) ON DELETE CASCADE;

-- ═══════════════════════════════════════════════════════════════════
-- New table: pipeline_stage_log
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS pipeline_stage_log (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pipeline_item_id UUID NOT NULL REFERENCES pipeline_items(id) ON DELETE CASCADE,
  contact_id       UUID REFERENCES contacts(id) ON DELETE CASCADE,
  from_stage       TEXT,
  to_stage         TEXT NOT NULL,
  changed_at       TIMESTAMPTZ DEFAULT NOW(),
  changed_by       TEXT,
  note             TEXT
);

CREATE INDEX IF NOT EXISTS idx_stage_log_pipeline ON pipeline_stage_log(pipeline_item_id);
CREATE INDEX IF NOT EXISTS idx_stage_log_contact ON pipeline_stage_log(contact_id);

-- ═══════════════════════════════════════════════════════════════════
-- New table: deal_contacts
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS deal_contacts (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pipeline_item_id UUID NOT NULL REFERENCES pipeline_items(id) ON DELETE CASCADE,
  contact_id       UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  role             TEXT DEFAULT 'stakeholder',
  is_primary       BOOLEAN DEFAULT false,
  added_at         TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pipeline_item_id, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_deal_contacts_pipeline ON deal_contacts(pipeline_item_id);
CREATE INDEX IF NOT EXISTS idx_deal_contacts_contact ON deal_contacts(contact_id);

-- ═══════════════════════════════════════════════════════════════════
-- New table: saved_views
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS saved_views (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name         TEXT NOT NULL,
  entity_type  TEXT NOT NULL CHECK (entity_type IN ('contacts', 'pipeline', 'tasks')),
  filters      JSONB DEFAULT '{}',
  columns      TEXT[] DEFAULT '{}',
  sort_by      TEXT,
  sort_dir     TEXT DEFAULT 'desc',
  is_public    BOOLEAN DEFAULT false,
  created_by   TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════════
-- Migration 011 complete
-- ═══════════════════════════════════════════════════════════════════
