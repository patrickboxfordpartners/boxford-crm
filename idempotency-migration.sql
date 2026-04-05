-- Idempotency cache table (replaces in-memory Map)
-- Run this in Neon SQL Editor

CREATE TABLE IF NOT EXISTS idempotency_cache (
  key         TEXT PRIMARY KEY,
  contact_id  UUID NOT NULL,
  created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Auto-expire entries older than 2 hours
CREATE INDEX idx_idempotency_created ON idempotency_cache(created_at);
