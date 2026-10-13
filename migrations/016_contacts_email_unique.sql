-- CSV import inserts with ON CONFLICT (email) DO NOTHING.
-- PostgreSQL only accepts that clause when a unique index or unique
-- constraint exists on email. idx_contacts_email and idx_contacts_email_lower
-- are not unique, so each row raised 42P10 and the import imported nothing.
--
-- Fails if duplicate emails already exist. Merge those contacts, then re-run.
-- This migration does not delete or rewrite contact rows.

CREATE UNIQUE INDEX IF NOT EXISTS uq_contacts_email ON contacts (email);
