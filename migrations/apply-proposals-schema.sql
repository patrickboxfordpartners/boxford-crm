-- Combined migration script for proposals module
-- Run this in production Neon database

-- 1. Create proposals table
CREATE TABLE IF NOT EXISTS proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_item_id UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT,
  company_url TEXT,
  brief TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'accepted', 'declined')),
  proposal_data JSONB NOT NULL DEFAULT '{}',
  analysis_data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proposals_contact ON proposals(contact_id);
CREATE INDEX IF NOT EXISTS idx_proposals_pipeline ON proposals(pipeline_item_id);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status);

-- 2. Add tracking and payment columns
ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS first_viewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deposit_amount_cents INT,
  ADD COLUMN IF NOT EXISTS deposit_paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS selected_tier_name TEXT,
  ADD COLUMN IF NOT EXISTS selected_tier_price TEXT;

-- 3. Add retainer columns
ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS retainer_amount_cents INT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS retainer_started_at TIMESTAMPTZ;

-- 4. Create proposal_versions table
CREATE TABLE IF NOT EXISTS proposal_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  proposal_data JSONB NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proposal_versions_proposal ON proposal_versions(proposal_id);
CREATE INDEX IF NOT EXISTS idx_proposal_versions_saved ON proposal_versions(proposal_id, version_number DESC);

-- 5. Create sequences table (for follow-up emails)
CREATE TABLE IF NOT EXISTS sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  contact_email TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  step INT NOT NULL DEFAULT 1,
  scheduled_at TIMESTAMPTZ NOT NULL,
  sent_at TIMESTAMPTZ,
  skipped_at TIMESTAMPTZ,
  skip_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sequences_proposal ON sequences(proposal_id);
CREATE INDEX IF NOT EXISTS idx_sequences_scheduled ON sequences(scheduled_at) WHERE sent_at IS NULL AND skipped_at IS NULL;
