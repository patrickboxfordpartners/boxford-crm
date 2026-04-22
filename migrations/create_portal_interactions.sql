CREATE TABLE IF NOT EXISTS portal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_size_bytes INT,
  content_base64 TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_docs_contact ON portal_documents(contact_id);

CREATE TABLE IF NOT EXISTS portal_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  proposal_id UUID REFERENCES proposals(id) ON DELETE CASCADE,
  section TEXT,
  comment TEXT NOT NULL,
  from_client BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_comments_contact ON portal_comments(contact_id);
CREATE INDEX IF NOT EXISTS idx_portal_comments_proposal ON portal_comments(proposal_id);
