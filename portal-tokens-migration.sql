-- Portal tokens: allows clients to view their pipeline/activity without logging in
-- Run this in the Neon SQL Editor for boxford-crm

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE portal_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  token UUID UNIQUE NOT NULL DEFAULT uuid_generate_v4(),
  label TEXT,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_portal_tokens_token ON portal_tokens(token);
CREATE INDEX idx_portal_tokens_contact ON portal_tokens(contact_id);
