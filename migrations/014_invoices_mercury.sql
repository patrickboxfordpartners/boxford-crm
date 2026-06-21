ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mercury_invoice_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mercury_customer_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS mercury_slug TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS mercury_customer_id TEXT;

CREATE INDEX IF NOT EXISTS idx_invoices_mercury_invoice_id ON invoices(mercury_invoice_id);
CREATE INDEX IF NOT EXISTS idx_contacts_mercury_customer_id ON contacts(mercury_customer_id);
