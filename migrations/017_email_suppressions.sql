-- Addresses that must not receive cold outreach (unsubscribes, spam complaints, hard bounces).
-- The app also creates this table on first use; this file records the schema.
CREATE TABLE IF NOT EXISTS email_suppressions (
  email      TEXT PRIMARY KEY,          -- lowercase
  reason     TEXT NOT NULL,             -- 'unsubscribed' | 'spam_complaint' | 'hard_bounce' | ...
  source     TEXT,                      -- 'link' | 'one-click' | 'postmark' | ...
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
