-- Boxford Partners Multi-Workspace CRM Schema
-- Generic CRM for Real Estate, Consulting, Product, GravitasIndex
-- Run this in Neon SQL Editor

-- ═══════════════════════════════════════════════════════════════════
-- Drop existing tables
-- ═══════════════════════════════════════════════════════════════════

DROP TABLE IF EXISTS reviews CASCADE;
DROP TABLE IF EXISTS inbox_items CASCADE;
DROP TABLE IF EXISTS tasks CASCADE;
DROP TABLE IF EXISTS activities CASCADE;
DROP TABLE IF EXISTS pipeline_items CASCADE;
DROP TABLE IF EXISTS contacts CASCADE;
DROP TABLE IF EXISTS users CASCADE;

DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP TRIGGER IF EXISTS update_contacts_updated_at ON contacts;
DROP TRIGGER IF EXISTS update_pipeline_items_updated_at ON pipeline_items;
DROP TRIGGER IF EXISTS update_tasks_updated_at ON tasks;
DROP TRIGGER IF EXISTS update_inbox_items_updated_at ON inbox_items;
DROP FUNCTION IF EXISTS update_updated_at_column();

-- ═══════════════════════════════════════════════════════════════════
-- Create schema
-- ═══════════════════════════════════════════════════════════════════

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
-- Generic contact table for all workspaces
CREATE TABLE contacts (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Identity
  name            TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT,
  company         TEXT,
  title           TEXT,

  -- Classification
  workspace       TEXT NOT NULL DEFAULT 'Real Estate' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  contact_type    TEXT NOT NULL DEFAULT 'lead' CHECK (contact_type IN ('lead', 'client', 'partner', 'vendor', 'other')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'closed')),
  source          TEXT CHECK (source IN ('website', 'referral', 'manual', 'mailboxford', 'import', 'other')),

  -- Generic fields
  tags            TEXT[] DEFAULT '{}',
  notes           TEXT,

  -- GravitasIndex scoring (used across all workspaces)
  gravitas_score        TEXT CHECK (gravitas_score IN ('opportunity', 'noise', 'reputation', 'risk')),
  gravitas_signals      JSONB DEFAULT '{}',
  gravitas_rationale    TEXT,
  gravitas_scored_at    TIMESTAMP WITH TIME ZONE,

  -- Flexible metadata (workspace-specific data stored as JSON)
  metadata        JSONB DEFAULT '{}',

  -- Workflow
  next_action           TEXT,
  next_action_date      DATE,
  last_activity_at      TIMESTAMP WITH TIME ZONE,

  created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Pipeline Items ─────────────────────────────────────────────
-- Generic deal pipeline (works for all workspaces)
CREATE TABLE pipeline_items (
  id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id                UUID REFERENCES contacts(id) ON DELETE CASCADE,
  workspace                 TEXT NOT NULL DEFAULT 'Real Estate' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  stage                     TEXT NOT NULL,

  -- Deal details
  deal_name                 TEXT,
  deal_value                INTEGER,
  close_date                DATE,
  probability               INTEGER CHECK (probability >= 0 AND probability <= 100),

  -- Workflow
  last_touch                DATE,
  next_action               TEXT,

  -- Flexible metadata (stage-specific data stored as JSON)
  metadata                  JSONB DEFAULT '{}',

  created_at                TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at                TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Activities ─────────────────────────────────────────────────
CREATE TABLE activities (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id    UUID REFERENCES contacts(id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('call', 'email', 'meeting', 'note', 'system')),
  description   TEXT NOT NULL,
  date          DATE NOT NULL,
  created_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Tasks ──────────────────────────────────────────────────────
CREATE TABLE tasks (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace           TEXT CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  description         TEXT NOT NULL,
  due_date            DATE NOT NULL,
  completed           BOOLEAN DEFAULT false,
  linked_contact_id   UUID REFERENCES contacts(id) ON DELETE SET NULL,
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Inbox Items ────────────────────────────────────────────────
-- Leads routed in from external sources
CREATE TABLE inbox_items (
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
  created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ── Indexes ────────────────────────────────────────────────────
CREATE INDEX idx_contacts_email          ON contacts(email);
CREATE INDEX idx_contacts_workspace      ON contacts(workspace);
CREATE INDEX idx_contacts_type           ON contacts(contact_type);
CREATE INDEX idx_contacts_gravitas       ON contacts(gravitas_score);
CREATE INDEX idx_contacts_status         ON contacts(status);
CREATE INDEX idx_activities_contact      ON activities(contact_id);
CREATE INDEX idx_pipeline_contact        ON pipeline_items(contact_id);
CREATE INDEX idx_pipeline_workspace      ON pipeline_items(workspace);
CREATE INDEX idx_pipeline_stage          ON pipeline_items(stage);
CREATE INDEX idx_tasks_workspace         ON tasks(workspace);
CREATE INDEX idx_tasks_due_date          ON tasks(due_date);
CREATE INDEX idx_tasks_contact           ON tasks(linked_contact_id);
CREATE INDEX idx_inbox_workspace         ON inbox_items(workspace);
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

-- ═══════════════════════════════════════════════════════════════════
-- Schema complete!
-- ═══════════════════════════════════════════════════════════════════
