CREATE TABLE IF NOT EXISTS contracts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  proposal_id UUID REFERENCES proposals(id) ON DELETE SET NULL,
  documenso_document_id TEXT,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'signed', 'completed', 'rejected', 'cancelled', 'expired')),
  sent_at TIMESTAMP WITH TIME ZONE,
  signed_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  rejected_at TIMESTAMP WITH TIME ZONE,
  cancelled_at TIMESTAMP WITH TIME ZONE,
  recipients JSONB NOT NULL DEFAULT '[]',
  document_url TEXT,
  notes TEXT,
  value_cents INTEGER,
  workspace TEXT DEFAULT 'Consulting' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS contracts_contact_id_idx ON contracts(contact_id);
CREATE INDEX IF NOT EXISTS contracts_documenso_id_idx ON contracts(documenso_document_id);
CREATE INDEX IF NOT EXISTS contracts_status_idx ON contracts(status);
