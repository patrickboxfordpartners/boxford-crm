-- Enforce case-insensitive unique emails on contacts.
-- Safe to re-run: once the unique index exists and duplicates are gone, this is a no-op.
--
-- contacts.email previously had only a non-unique index, so CSV import's
-- ON CONFLICT (email) failed and duplicate rows could accumulate. This
-- migration merges duplicates (keeping the oldest row), reassigns FKs, then
-- replaces idx_contacts_email_lower with a UNIQUE index on LOWER(email).

BEGIN;

-- ── 1. Map every contact to a keeper (oldest created_at, then id) ──
CREATE TEMP TABLE contact_email_keepers ON COMMIT DROP AS
WITH ranked AS (
  SELECT
    id,
    LOWER(email) AS email_key,
    ROW_NUMBER() OVER (
      PARTITION BY LOWER(email)
      ORDER BY created_at ASC NULLS LAST, id ASC
    ) AS rn
  FROM contacts
  WHERE email IS NOT NULL AND TRIM(email) <> ''
)
SELECT
  d.id AS duplicate_id,
  k.id AS keeper_id
FROM ranked d
JOIN ranked k
  ON k.email_key = d.email_key AND k.rn = 1
WHERE d.rn > 1;

-- ── 2. Fill null/empty keeper fields from the newest duplicate that has them ──
UPDATE contacts AS keeper
SET
  phone      = COALESCE(NULLIF(TRIM(keeper.phone), ''), d.phone),
  company    = COALESCE(NULLIF(TRIM(keeper.company), ''), d.company),
  title      = COALESCE(NULLIF(TRIM(keeper.title), ''), d.title),
  notes      = COALESCE(NULLIF(TRIM(keeper.notes), ''), d.notes),
  next_action = COALESCE(NULLIF(TRIM(keeper.next_action), ''), d.next_action),
  next_action_date = COALESCE(keeper.next_action_date, d.next_action_date),
  website    = COALESCE(NULLIF(TRIM(keeper.website), ''), d.website),
  industry   = COALESCE(NULLIF(TRIM(keeper.industry), ''), d.industry),
  tags       = CASE
                 WHEN keeper.tags IS NULL OR cardinality(keeper.tags) = 0 THEN d.tags
                 WHEN d.tags IS NULL OR cardinality(d.tags) = 0 THEN keeper.tags
                 ELSE (
                   SELECT ARRAY(
                     SELECT DISTINCT UNNEST(keeper.tags || d.tags)
                   )
                 )
               END,
  updated_at = NOW()
FROM (
  SELECT DISTINCT ON (m.keeper_id)
    m.keeper_id,
    c.phone, c.company, c.title, c.notes, c.next_action, c.next_action_date,
    c.website, c.industry, c.tags
  FROM contact_email_keepers m
  JOIN contacts c ON c.id = m.duplicate_id
  ORDER BY m.keeper_id, c.created_at DESC NULLS LAST, c.id DESC
) d
WHERE keeper.id = d.keeper_id;

-- Helper: reassign a simple contact_id column if the table exists
CREATE OR REPLACE FUNCTION pg_temp.reassign_contact_fk(tbl text, col text DEFAULT 'contact_id')
RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = tbl AND column_name = col
  ) THEN
    EXECUTE format(
      'UPDATE %I t SET %I = m.keeper_id FROM contact_email_keepers m WHERE t.%I = m.duplicate_id',
      tbl, col, col
    );
  END IF;
END $$;

-- ── 3. Reassign FKs from duplicates → keeper ──

-- Self-reference on contacts
UPDATE contacts c
SET referred_by_id = m.keeper_id
FROM contact_email_keepers m
WHERE c.referred_by_id = m.duplicate_id;

UPDATE contacts c
SET referred_by_id = NULL
FROM contact_email_keepers m
WHERE c.id = m.keeper_id AND c.referred_by_id = m.duplicate_id;

SELECT pg_temp.reassign_contact_fk('pipeline_items');
SELECT pg_temp.reassign_contact_fk('activities');
SELECT pg_temp.reassign_contact_fk('tasks', 'linked_contact_id');
SELECT pg_temp.reassign_contact_fk('inbox_items');
SELECT pg_temp.reassign_contact_fk('proposals');
SELECT pg_temp.reassign_contact_fk('contracts');
SELECT pg_temp.reassign_contact_fk('invoices');
SELECT pg_temp.reassign_contact_fk('portal_tokens');
SELECT pg_temp.reassign_contact_fk('portal_comments');
SELECT pg_temp.reassign_contact_fk('portal_documents');
SELECT pg_temp.reassign_contact_fk('contact_documents');
SELECT pg_temp.reassign_contact_fk('pipeline_stage_log');
SELECT pg_temp.reassign_contact_fk('prospect_watchlist');
SELECT pg_temp.reassign_contact_fk('email_threads');
SELECT pg_temp.reassign_contact_fk('stripe_payments');
SELECT pg_temp.reassign_contact_fk('stripe_subscriptions');
SELECT pg_temp.reassign_contact_fk('reviews');
SELECT pg_temp.reassign_contact_fk('idempotency_cache');

-- deal_contacts: UNIQUE(pipeline_item_id, contact_id)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'deal_contacts'
  ) THEN
    DELETE FROM deal_contacts dc
    USING contact_email_keepers m
    WHERE dc.contact_id = m.duplicate_id
      AND EXISTS (
        SELECT 1 FROM deal_contacts k
        WHERE k.pipeline_item_id = dc.pipeline_item_id
          AND k.contact_id = m.keeper_id
      );

    UPDATE deal_contacts dc SET contact_id = m.keeper_id
    FROM contact_email_keepers m WHERE dc.contact_id = m.duplicate_id;
  END IF;
END $$;

-- referrals: UNIQUE(referrer_id, referred_id)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'referrals'
  ) THEN
    DELETE FROM referrals r
    USING contact_email_keepers m
    WHERE (r.referrer_id = m.duplicate_id OR r.referred_id = m.duplicate_id)
      AND EXISTS (
        SELECT 1 FROM referrals k
        WHERE k.referrer_id = CASE WHEN r.referrer_id = m.duplicate_id THEN m.keeper_id ELSE r.referrer_id END
          AND k.referred_id = CASE WHEN r.referred_id = m.duplicate_id THEN m.keeper_id ELSE r.referred_id END
      );

    UPDATE referrals r SET referrer_id = m.keeper_id
    FROM contact_email_keepers m WHERE r.referrer_id = m.duplicate_id;

    UPDATE referrals r SET referred_id = m.keeper_id
    FROM contact_email_keepers m WHERE r.referred_id = m.duplicate_id;

    DELETE FROM referrals WHERE referrer_id = referred_id;
  END IF;
END $$;

-- ── 4. Delete duplicate contact rows (remaining FKs cascade / set null) ──
DELETE FROM contacts c
USING contact_email_keepers m
WHERE c.id = m.duplicate_id;

-- ── 5. Normalize email casing on keepers ──
UPDATE contacts SET email = LOWER(TRIM(email))
WHERE email IS NOT NULL AND email <> LOWER(TRIM(email));

-- ── 6. Replace non-unique lower(email) index with a UNIQUE one ──
DROP INDEX IF EXISTS idx_contacts_email_lower;

CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_email_lower
  ON contacts (LOWER(email));

COMMIT;
