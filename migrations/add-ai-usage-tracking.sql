-- AI Usage Tracking for API cost monitoring
-- Track every AI API call across all providers

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Provider info
  provider TEXT NOT NULL, -- 'anthropic' | 'openai' | 'xai' | 'replicate'
  model TEXT NOT NULL, -- 'grok-3' | 'claude-sonnet-4.5' | 'dall-e-3'
  operation TEXT NOT NULL, -- 'text-generation' | 'image-generation' | 'embedding'

  -- Usage metrics
  input_tokens INT,
  output_tokens INT,
  images_generated INT,

  -- Cost calculation
  cost_usd DECIMAL(10, 6), -- Calculated cost in USD

  -- Context
  project TEXT, -- 'boxford-crm' | 'a-team-design-studio' | 'titlewise'
  feature TEXT, -- 'proposals' | 'design-render' | 'call-brief'
  user_id TEXT, -- Clerk user ID or 'system'
  customer_id TEXT, -- For billable usage tracking
  metadata JSONB DEFAULT '{}', -- Additional context

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_ai_usage_provider ON ai_usage_logs(provider);
CREATE INDEX IF NOT EXISTS idx_ai_usage_project ON ai_usage_logs(project);
CREATE INDEX IF NOT EXISTS idx_ai_usage_date ON ai_usage_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_usage_customer ON ai_usage_logs(customer_id) WHERE customer_id IS NOT NULL;

-- Monthly usage caps table
CREATE TABLE IF NOT EXISTS ai_usage_caps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project TEXT NOT NULL UNIQUE,
  monthly_cap_usd DECIMAL(10, 2) NOT NULL,
  alert_threshold_pct INT DEFAULT 75, -- Alert at 75%
  block_threshold_pct INT DEFAULT 100, -- Block at 100%
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default caps
INSERT INTO ai_usage_caps (project, monthly_cap_usd, alert_threshold_pct, block_threshold_pct)
VALUES
  ('boxford-crm', 100.00, 75, 100),
  ('a-team-design-studio', 200.00, 75, 100)
ON CONFLICT (project) DO NOTHING;
