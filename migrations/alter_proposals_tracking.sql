-- Add view tracking, deposit details, and final payment support
ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS first_viewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deposit_amount_cents INT,
  ADD COLUMN IF NOT EXISTS deposit_paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS selected_tier_name TEXT,
  ADD COLUMN IF NOT EXISTS selected_tier_price TEXT;
