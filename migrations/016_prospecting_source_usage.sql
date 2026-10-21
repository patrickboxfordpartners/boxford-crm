-- Monthly request counter for the Bright Data sourcing cron.
-- The cron also creates this table on first run; this file records the schema.
CREATE TABLE IF NOT EXISTS prospecting_source_usage (
  month      TEXT PRIMARY KEY,            -- 'YYYY-MM'
  requests   INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
