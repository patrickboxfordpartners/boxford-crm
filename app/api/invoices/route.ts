import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { cancelMercuryInvoice } from '@/lib/mercury'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const status = searchParams.get('status')
  const contact_id = searchParams.get('contact_id')

  if (id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    }
    const rows = await sql`
      SELECT
        i.*,
        c.name  AS contact_name,
        c.email AS contact_email,
        c.company AS contact_company
      FROM invoices i
      LEFT JOIN contacts c ON c.id = i.contact_id
      WHERE i.id = ${id}::uuid
      LIMIT 1
    `
    if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ invoice: rows[0] })
  }

  const invoices = await sql`
    SELECT
      i.*,
      c.name  AS contact_name,
      c.email AS contact_email,
      c.company AS contact_company
    FROM invoices i
    LEFT JOIN contacts c ON c.id = i.contact_id
    WHERE (${status}::text IS NULL OR i.status = ${status})
      AND (${contact_id}::text IS NULL OR i.contact_id = ${contact_id}::uuid)
    ORDER BY i.created_at DESC
    LIMIT 200
  `

  const summary = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status NOT IN ('cancelled','void'))                AS total,
      COUNT(*) FILTER (WHERE status = 'paid')                                   AS paid_count,
      COUNT(*) FILTER (WHERE status IN ('sent','viewed','overdue'))             AS outstanding_count,
      COUNT(*) FILTER (WHERE status = 'overdue')                                AS overdue_count,
      COALESCE(SUM(total_cents) FILTER (WHERE status = 'paid'), 0)             AS paid_total_cents,
      COALESCE(SUM(total_cents) FILTER (WHERE status IN ('sent','viewed','overdue')), 0) AS outstanding_cents,
      COALESCE(SUM(total_cents) FILTER (WHERE status = 'overdue'), 0)          AS overdue_cents
    FROM invoices
    WHERE status NOT IN ('draft','cancelled','void')
  `

  return NextResponse.json({ invoices, summary: summary[0] })
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const b = await request.json()
  if (!b.title) return NextResponse.json({ error: 'title required' }, { status: 400 })

  const lineItems = b.line_items || []
  const subtotalCents = lineItems.reduce((sum: number, item: { amount_cents: number }) => sum + (item.amount_cents || 0), 0)
  const taxCents = b.tax_cents || 0
  const totalCents = subtotalCents + taxCents

  const result = await sql`
    INSERT INTO invoices (
      contact_id, workspace, title, invoice_number,
      subtotal_cents, tax_cents, total_cents,
      status, issued_date, due_date,
      line_items, proposal_id, notes
    ) VALUES (
      ${b.contact_id || null},
      ${b.workspace || 'Consulting'},
      ${b.title},
      ${b.invoice_number || ''},
      ${subtotalCents},
      ${taxCents},
      ${totalCents},
      ${b.status || 'draft'},
      ${b.issued_date || new Date().toISOString().split('T')[0]},
      ${b.due_date || null},
      ${JSON.stringify(lineItems)},
      ${b.proposal_id || null},
      ${b.notes || null}
    )
    RETURNING *
  `

  const invoice = result[0]

  // Log activity on contact
  if (invoice.contact_id) {
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (
        ${invoice.contact_id},
        'note',
        ${`Invoice created: ${invoice.invoice_number} — ${b.title} ($${(totalCents / 100).toLocaleString()})`},
        NOW()
      )
    `
  }

  return NextResponse.json({ invoice })
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  const b = await request.json()

  // Recompute totals if line_items changed
  let subtotalCents: number | undefined
  let totalCents: number | undefined
  if (b.line_items) {
    subtotalCents = b.line_items.reduce((sum: number, item: { amount_cents: number }) => sum + (item.amount_cents || 0), 0)
    totalCents = subtotalCents + (b.tax_cents ?? 0)
  }

  const result = await sql`
    UPDATE invoices SET
      title         = COALESCE(${b.title ?? null}, title),
      status        = COALESCE(${b.status ?? null}, status),
      due_date      = COALESCE(${b.due_date ?? null}::date, due_date),
      paid_date     = COALESCE(${b.paid_date ?? null}::date, paid_date),
      sent_at       = COALESCE(${b.sent_at ?? null}::timestamptz, sent_at),
      line_items    = COALESCE(${b.line_items ? JSON.stringify(b.line_items) : null}::jsonb, line_items),
      subtotal_cents = COALESCE(${subtotalCents ?? null}, subtotal_cents),
      tax_cents     = COALESCE(${b.tax_cents ?? null}, tax_cents),
      total_cents   = COALESCE(${totalCents ?? null}, total_cents),
      notes         = COALESCE(${b.notes ?? null}, notes),
      updated_at    = NOW()
    WHERE id = ${id}::uuid
    RETURNING *
  `

  if (result.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const invoice = result[0]

  // Log status changes on contact
  if (b.status && invoice.contact_id) {
    const statusLabels: Record<string, string> = {
      sent: 'Invoice sent',
      paid: 'Invoice paid',
      overdue: 'Invoice overdue',
      cancelled: 'Invoice cancelled',
    }
    const label = statusLabels[b.status]
    if (label) {
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        VALUES (
          ${invoice.contact_id}, 'note',
          ${`${label}: ${invoice.invoice_number} ($${(invoice.total_cents / 100).toLocaleString()})`},
          NOW()
        )
      `
    }
  }

  return NextResponse.json({ invoice })
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  // Cancel on Mercury if it was sent there
  const rows = await sql`SELECT mercury_invoice_id FROM invoices WHERE id = ${id}::uuid LIMIT 1`
  if (rows.length && rows[0].mercury_invoice_id) {
    const apiKey = process.env.MERCURY_API_KEY
    if (apiKey) {
      await cancelMercuryInvoice(apiKey, rows[0].mercury_invoice_id as string).catch(err =>
        console.warn(`[invoices] Mercury cancel failed: ${err}`)
      )
    }
  }

  await sql`UPDATE invoices SET status = 'void', updated_at = NOW() WHERE id = ${id}::uuid`
  return NextResponse.json({ ok: true })
}
