-- realty-crm Database Schema for Neon
-- Boxford Partners — Real Estate CRM
-- Run this in your Neon SQL Editor

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── Users ─────────────────────────────────────────────────────
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  clerk_user_id   TEXT UNIQUE NOT NULL,
  email           TEXT UNIQUE NOT NULL,
  name            TEXT,
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Contacts ───────────────────────────────────────────────────
-- One record per lead/client. Buyer and seller fields coexist;
-- only the relevant set is populated based on contact_type.
CREATE TABLE contacts (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Identity
  name            TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT,
  contact_type    TEXT NOT NULL CHECK (contact_type IN ('buyer', 'seller', 'inquiry', 'other')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'closed')),
  source          TEXT CHECK (source IN ('website', 'valuation', 'fin_ai', 'referral', 'manual', 'other')),
  tags            TEXT[] DEFAULT '{}',
  notes           TEXT,

  -- GravitasIndex scoring
  gravitas_score        TEXT CHECK (gravitas_score IN ('opportunity', 'noise', 'reputation', 'risk')),
  gravitas_signals      JSONB DEFAULT '{}',
  gravitas_rationale    TEXT,
  gravitas_scored_at    TIMESTAMP WITH TIME ZONE,

  -- Buyer fields
  budget_min            INTEGER,
  budget_max            INTEGER,
  pre_approval_status   TEXT CHECK (pre_approval_status IN ('approved', 'in_progress', 'not_started', 'not_applicable')),
  timeline              TEXT,
  bedrooms_needed       INTEGER,
  bathrooms_needed      NUMERIC(3,1),
  needs_to_sell_first   BOOLEAN DEFAULT false,
  preferred_towns       TEXT[] DEFAULT '{}',

  -- Seller fields
  property_address      TEXT,
  property_city         TEXT,
  property_state        TEXT,
  property_zip          TEXT,
  estimated_value       INTEGER,
  list_timeline         TEXT,
  motivation            TEXT,

  -- Shared
  listing_id            TEXT,
  next_action           TEXT,
  next_action_date      DATE,
  last_activity_at      TIMESTAMP WITH TIME ZONE,

  created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Pipeline Items ─────────────────────────────────────────────
-- Buyer stages:  prospect → showing → offer → under_contract → closed
-- Seller stages: prospect → listed  → offer → under_contract → closed
CREATE TABLE pipeline_items (
  id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id                UUID REFERENCES contacts(id) ON DELETE CASCADE,
  pipeline_type             TEXT NOT NULL CHECK (pipeline_type IN ('buyer', 'seller')),
  stage                     TEXT NOT NULL,

  -- Deal details
  listing_address           TEXT,
  offer_amount              INTEGER,
  close_date                DATE,
  commission_pct            NUMERIC(4,2),

  -- Workflow
  last_touch                DATE,
  next_action               TEXT,

  -- Integrations
  reviewsniper_triggered    BOOLEAN DEFAULT false,

  created_at                TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at                TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Activities ─────────────────────────────────────────────────
CREATE TABLE activities (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id    UUID REFERENCES contacts(id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('call', 'email', 'text', 'showing', 'note', 'valuation', 'gravitas', 'system')),
  description   TEXT NOT NULL,
  date          DATE NOT NULL,
  created_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Tasks ──────────────────────────────────────────────────────
CREATE TABLE tasks (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  description         TEXT NOT NULL,
  due_date            DATE NOT NULL,
  completed           BOOLEAN DEFAULT false,
  linked_contact_id   UUID REFERENCES contacts(id) ON DELETE SET NULL,
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Inbox Items ────────────────────────────────────────────────
-- Leads routed in from home-harmony / GravitasIndex webhook
CREATE TABLE inbox_items (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Indexes ────────────────────────────────────────────────────
CREATE INDEX idx_contacts_email          ON contacts(email);
CREATE INDEX idx_contacts_type           ON contacts(contact_type);
CREATE INDEX idx_contacts_gravitas       ON contacts(gravitas_score);
CREATE INDEX idx_contacts_status         ON contacts(status);
CREATE INDEX idx_activities_contact      ON activities(contact_id);
CREATE INDEX idx_pipeline_contact        ON pipeline_items(contact_id);
CREATE INDEX idx_pipeline_type_stage     ON pipeline_items(pipeline_type, stage);
CREATE INDEX idx_tasks_due_date          ON tasks(due_date);
CREATE INDEX idx_tasks_contact           ON tasks(linked_contact_id);
CREATE INDEX idx_inbox_handled           ON inbox_items(handled);
CREATE INDEX idx_inbox_classification    ON inbox_items(classification);

-- ── updated_at trigger ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at          BEFORE UPDATE ON users          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_contacts_updated_at       BEFORE UPDATE ON contacts       FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_pipeline_items_updated_at BEFORE UPDATE ON pipeline_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_tasks_updated_at          BEFORE UPDATE ON tasks          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_inbox_items_updated_at    BEFORE UPDATE ON inbox_items    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── Reviews ────────────────────────────────────────────────────
-- Reviews from Google, Zillow, Realtor.com, etc.
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  platform TEXT NOT NULL CHECK (platform IN ('google', 'zillow', 'realtor', 'facebook', 'yelp', 'other')),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text TEXT NOT NULL,
  reviewer_name TEXT,
  review_url TEXT,
  posted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'processed', 'responded', 'archived')),
  processed_at TIMESTAMP WITH TIME ZONE,
  sentiment_score NUMERIC(3,2), -- 0.00 to 1.00
  themes TEXT[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_platform ON reviews(platform);
CREATE INDEX IF NOT EXISTS idx_reviews_rating ON reviews(rating);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status);
CREATE INDEX IF NOT EXISTS idx_reviews_posted_at ON reviews(posted_at DESC);
