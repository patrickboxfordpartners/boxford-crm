ALTER TABLE proposals
  ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES proposal_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS screenshot_base64 TEXT;
