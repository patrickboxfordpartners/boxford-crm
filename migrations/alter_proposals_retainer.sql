ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS retainer_amount_cents INT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS retainer_started_at TIMESTAMPTZ;
