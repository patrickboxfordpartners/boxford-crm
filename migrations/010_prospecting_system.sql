-- Outbound Prospecting System
-- Watchlist, signal events, outreach queue, engagement tracking

-- ── Prospect Watchlist ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS prospect_watchlist (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name    TEXT NOT NULL,
  website_url     TEXT NOT NULL,
  industry        TEXT,
  location        TEXT,

  contact_name    TEXT,
  contact_email   TEXT,
  contact_title   TEXT,
  contact_linkedin TEXT,

  status          TEXT NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'paused', 'converted', 'disqualified')),
  monitor_signals TEXT[] DEFAULT '{job_posting,news,ad_spend,bad_reviews}',

  last_audit_at   TIMESTAMPTZ,
  audit_score     INTEGER,
  audit_data      JSONB DEFAULT '{}',
  screenshot_b64  TEXT,

  prospect_score  INTEGER DEFAULT 0,
  score_rationale TEXT,

  contact_id      UUID REFERENCES contacts(id) ON DELETE SET NULL,
  pipeline_item_id UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,

  source          TEXT DEFAULT 'manual',
  tags            TEXT[] DEFAULT '{}',
  notes           TEXT,
  metadata        JSONB DEFAULT '{}',

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watchlist_status ON prospect_watchlist(status);
CREATE INDEX IF NOT EXISTS idx_watchlist_score ON prospect_watchlist(prospect_score DESC);
CREATE INDEX IF NOT EXISTS idx_watchlist_audit ON prospect_watchlist(last_audit_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_watchlist_url ON prospect_watchlist(website_url);

-- ── Signal Events ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS signal_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id     UUID NOT NULL REFERENCES prospect_watchlist(id) ON DELETE CASCADE,
  signal_type     TEXT NOT NULL
                  CHECK (signal_type IN ('job_posting', 'news', 'ad_spend', 'bad_reviews', 'site_change')),
  title           TEXT NOT NULL,
  detail          TEXT,
  source_url      TEXT,
  relevance_score INTEGER DEFAULT 50 CHECK (relevance_score >= 0 AND relevance_score <= 100),
  processed       BOOLEAN DEFAULT false,
  processed_at    TIMESTAMPTZ,
  raw_data        JSONB DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_signals_prospect ON signal_events(prospect_id);
CREATE INDEX IF NOT EXISTS idx_signals_unprocessed ON signal_events(processed, created_at DESC)
  WHERE processed = false;

-- ── Outreach Queue ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS outreach_queue (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id     UUID NOT NULL REFERENCES prospect_watchlist(id) ON DELETE CASCADE,
  signal_event_id UUID REFERENCES signal_events(id) ON DELETE SET NULL,

  to_email        TEXT NOT NULL,
  to_name         TEXT,
  subject         TEXT NOT NULL,
  html_body       TEXT NOT NULL,
  text_body       TEXT,

  has_audit_pdf   BOOLEAN DEFAULT false,
  has_mockup      BOOLEAN DEFAULT false,

  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'edited', 'skipped', 'sent', 'failed')),
  reviewed_at     TIMESTAMPTZ,
  edited_body     TEXT,
  edited_subject  TEXT,
  skip_reason     TEXT,

  sent_at         TIMESTAMPTZ,
  postmark_message_id TEXT,

  drip_enrolled   BOOLEAN DEFAULT false,
  drip_enrolled_at TIMESTAMPTZ,
  drip_sequence   TEXT,

  trigger_summary TEXT,
  audit_summary   TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outreach_status ON outreach_queue(status);
CREATE INDEX IF NOT EXISTS idx_outreach_pending ON outreach_queue(created_at DESC) WHERE status = 'pending';

-- ── Outreach Engagement ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS outreach_engagement (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outreach_id     UUID NOT NULL REFERENCES outreach_queue(id) ON DELETE CASCADE,
  prospect_id     UUID NOT NULL REFERENCES prospect_watchlist(id) ON DELETE CASCADE,
  event_type      TEXT NOT NULL
                  CHECK (event_type IN ('open', 'click', 'reply', 'bounce', 'spam_complaint')),
  event_data      JSONB DEFAULT '{}',
  notified        BOOLEAN DEFAULT false,
  notified_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_engagement_outreach ON outreach_engagement(outreach_id);
CREATE INDEX IF NOT EXISTS idx_engagement_unnotified ON outreach_engagement(notified, created_at DESC)
  WHERE notified = false;
