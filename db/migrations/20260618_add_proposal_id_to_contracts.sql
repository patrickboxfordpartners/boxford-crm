-- Add proposal reference to contracts table
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS proposal_id UUID REFERENCES proposals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS contracts_proposal_id_idx ON contracts(proposal_id);
