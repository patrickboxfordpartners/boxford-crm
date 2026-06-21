import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { findOrCreateMercuryCustomer, createMercuryInvoice } from '@/lib/mercury'

export const dynamic = 'force-dynamic'

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const apiKey = process.env.MERCURY_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'MERCURY_API_KEY not configured' }, { status: 500 })

  const { id } = await params

  const rows = await sql`
    SELECT
      i.*,
      c.name    AS contact_name,
      c.email   AS contact_email,
      c.company AS contact_company,
      c.mercury_customer_id AS contact_mercury_customer_id
    FROM invoices i
    LEFT JOIN contacts c ON c.id = i.contact_id
    WHERE i.id = ${id}::uuid
    LIMIT 1
  `

  if (!rows.length) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })

  const inv = rows[0]

  if (!inv.contact_email) {
    return NextResponse.json({ error: 'Invoice has no contact email. Assign a contact first.' }, { status: 422 })
  }

  if (inv.status === 'paid' || inv.status === 'void' || inv.status === 'cancelled') {
    return NextResponse.json({ error: `Cannot send an invoice with status "${inv.status}".` }, { status: 422 })
  }

  if (inv.mercury_invoice_id) {
    return NextResponse.json({
      error: 'Invoice already sent via Mercury.',
      paymentPageUrl: `https://app.mercury.com/pay/${inv.mercury_slug}`,
    }, { status: 409 })
  }

  // Get Mercury accounts to find the destination account
  const accounts = await (async () => {
    const { getMercuryAccounts } = await import('@/lib/mercury')
    return getMercuryAccounts(apiKey)
  })()

  const destination = accounts.find(a => a.kind !== 'treasury' && a.status === 'active')
  if (!destination) {
    return NextResponse.json({ error: 'No active Mercury account found.' }, { status: 500 })
  }

  // Find or create the Mercury customer, caching the ID on the contact
  let mercuryCustomerId = inv.contact_mercury_customer_id as string | null
  if (!mercuryCustomerId) {
    const customer = await findOrCreateMercuryCustomer(
      apiKey,
      (inv.contact_company as string | null) || (inv.contact_name as string) || (inv.contact_email as string),
      inv.contact_email as string,
    )
    mercuryCustomerId = customer.id
    if (inv.contact_id) {
      await sql`UPDATE contacts SET mercury_customer_id = ${mercuryCustomerId} WHERE id = ${inv.contact_id}`
    }
  }

  const lineItems = Array.isArray(inv.line_items)
    ? inv.line_items
    : JSON.parse((inv.line_items as string) || '[]')

  const today = new Date().toISOString().split('T')[0]
  const dueDate = (inv.due_date as string | null)
    ? new Date(inv.due_date as string).toISOString().split('T')[0]
    : new Date(Date.now() + 30 * 86400 * 1000).toISOString().split('T')[0]

  const mercury = await createMercuryInvoice({
    apiKey,
    destinationAccountId: destination.id,
    customerId: mercuryCustomerId,
    invoiceNumber: inv.invoice_number as string,
    invoiceDate: (inv.issued_date as string) ? new Date(inv.issued_date as string).toISOString().split('T')[0] : today,
    dueDate,
    lineItems: lineItems.map((l: { description: string; quantity: number; unit_price_cents: number }) => ({
      description: l.description,
      quantity: l.quantity,
      unitAmount: l.unit_price_cents / 100,
    })),
    payerMemo: inv.notes as string | null,
    sendEmail: true,
  })

  await sql`
    UPDATE invoices SET
      status             = 'sent',
      sent_at            = NOW(),
      mercury_invoice_id = ${mercury.id},
      mercury_customer_id = ${mercuryCustomerId},
      mercury_slug       = ${mercury.slug},
      updated_at         = NOW()
    WHERE id = ${id}::uuid
  `

  if (inv.contact_id) {
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (
        ${inv.contact_id}, 'note',
        ${`Invoice sent via Mercury: ${inv.invoice_number} — ${inv.title} (${fmtCents(inv.total_cents as number)})`},
        NOW()
      )
    `
  }

  return NextResponse.json({ success: true, paymentPageUrl: mercury.paymentPageUrl })
}

function fmtCents(cents: number): string {
  return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })
}
