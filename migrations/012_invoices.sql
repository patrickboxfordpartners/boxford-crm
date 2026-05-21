CREATE TABLE invoices (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contact_id        UUID REFERENCES contacts(id) ON DELETE SET NULL,
  workspace         TEXT NOT NULL DEFAULT 'Consulting' CHECK (workspace IN ('Real Estate', 'Consulting', 'Product', 'GravitasIndex')),

  -- Identity
  invoice_number    TEXT NOT NULL,
  title             TEXT NOT NULL,

  -- Amounts (cents)
  subtotal_cents    INTEGER NOT NULL DEFAULT 0,
  tax_cents         INTEGER NOT NULL DEFAULT 0,
  total_cents       INTEGER NOT NULL DEFAULT 0,

  -- Status lifecycle
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'paid', 'overdue', 'cancelled', 'void')),

  -- Dates
  issued_date       DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date          DATE,
  paid_date         DATE,
  sent_at           TIMESTAMP WITH TIME ZONE,

  -- Line items stored as JSONB array: [{ description, quantity, unit_price_cents, amount_cents }]
  line_items        JSONB NOT NULL DEFAULT '[]',

  -- Links
  proposal_id       UUID REFERENCES proposals(id) ON DELETE SET NULL,
  stripe_invoice_id TEXT,
  notes             TEXT,

  created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_invoices_contact_id ON invoices(contact_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_invoices_due_date ON invoices(due_date);

-- Auto-generate invoice numbers: INV-0001, INV-0002, ...
CREATE SEQUENCE invoice_number_seq START 1;

CREATE OR REPLACE FUNCTION set_invoice_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.invoice_number = '' OR NEW.invoice_number IS NULL THEN
    NEW.invoice_number := 'INV-' || LPAD(nextval('invoice_number_seq')::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_set_invoice_number
  BEFORE INSERT ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_invoice_number();
