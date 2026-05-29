-- Email threads: tracks inbound and outbound emails linked to contacts
CREATE TABLE IF NOT EXISTS email_threads (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id     UUID REFERENCES contacts(id) ON DELETE SET NULL,
  message_id     TEXT UNIQUE,            -- Postmark MessageID for dedup
  direction      TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  from_email     TEXT NOT NULL,
  to_email       TEXT NOT NULL,
  subject        TEXT NOT NULL,
  body_text      TEXT,                   -- plain-text body (trimmed to 2000 chars)
  tag            TEXT,                   -- Postmark tag (e.g. 'proposal', 'outbound')
  created_at     TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_threads_contact    ON email_threads(contact_id);
CREATE INDEX IF NOT EXISTS idx_email_threads_from_email ON email_threads(from_email);
CREATE INDEX IF NOT EXISTS idx_email_threads_direction  ON email_threads(direction);
CREATE INDEX IF NOT EXISTS idx_email_threads_created_at ON email_threads(created_at DESC);
