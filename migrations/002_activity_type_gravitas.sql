-- Migration 002: Add 'gravitas' to activities.type CHECK constraint
-- Also add 'fin_ai' and 'inquiry' to contacts source/contact_type CHECK constraints
-- Run in Neon SQL Editor or via psql

-- Add 'gravitas' to activities type CHECK
ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_type_check;
ALTER TABLE activities ADD CONSTRAINT activities_type_check
  CHECK (type IN ('call', 'email', 'meeting', 'note', 'system', 'gravitas'));

-- Add 'fin_ai' to contacts source CHECK (used by GravitasIndex inbox auto-create)
ALTER TABLE contacts DROP CONSTRAINT IF EXISTS contacts_source_check;
ALTER TABLE contacts ADD CONSTRAINT contacts_source_check
  CHECK (source IN ('website', 'referral', 'manual', 'mailboxford', 'import', 'fin_ai', 'other'));

-- Add 'inquiry' to contacts contact_type CHECK (used by inbox auto-create)
ALTER TABLE contacts DROP CONSTRAINT IF EXISTS contacts_contact_type_check;
ALTER TABLE contacts ADD CONSTRAINT contacts_contact_type_check
  CHECK (contact_type IN ('lead', 'client', 'partner', 'vendor', 'inquiry', 'other'));
