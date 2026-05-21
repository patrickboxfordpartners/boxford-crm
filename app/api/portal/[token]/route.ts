import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!uuidRegex.test(token)) {
    return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
  }

  // Look up token and check expiry
  const tokens = await sql`
    SELECT pt.contact_id, pt.expires_at, c.name, c.email, c.company, c.workspace,
           c.status, c.next_action, c.next_action_date
    FROM portal_tokens pt
    JOIN contacts c ON c.id = pt.contact_id
    WHERE pt.token = ${token}
    LIMIT 1
  `

  if (tokens.length === 0) {
    return NextResponse.json({ error: 'Token not found' }, { status: 404 })
  }

  const row = tokens[0]

  if (row.expires_at && new Date(row.expires_at) < new Date()) {
    return NextResponse.json({ error: 'Token expired' }, { status: 410 })
  }

  const contactId = row.contact_id

  // Fetch pipeline, activities, and invoices in parallel
  const [pipelineItems, activities, invoices] = await Promise.all([
    sql`
      SELECT id, stage, deal_name, deal_value, close_date, probability, next_action
      FROM pipeline_items
      WHERE contact_id = ${contactId}
      ORDER BY close_date ASC
    `,
    sql`
      SELECT id, type, description, created_at
      FROM activities
      WHERE contact_id = ${contactId}
      ORDER BY created_at DESC
      LIMIT 20
    `,
    sql`
      SELECT id, invoice_number, title, status, total_cents, issued_date, due_date, paid_date
      FROM invoices
      WHERE contact_id = ${contactId}
        AND status NOT IN ('void', 'cancelled', 'draft')
      ORDER BY issued_date DESC
    `,
  ])

  const calcomUrl = process.env.CALCOM_URL || 'https://cal.com/boxfordpartners'

  return NextResponse.json({
    contact: {
      name: row.name,
      email: row.email,
      company: row.company,
      workspace: row.workspace,
      status: row.status,
      nextAction: row.next_action,
      nextActionDate: row.next_action_date,
    },
    pipeline: pipelineItems.map((p: Record<string, unknown>) => ({
      id: p.id,
      stage: p.stage,
      dealName: p.deal_name,
      dealValue: p.deal_value,
      closeDate: p.close_date,
      probability: p.probability,
      nextAction: p.next_action,
    })),
    activities: activities.map((a: Record<string, unknown>) => ({
      id: a.id,
      type: a.type,
      description: a.description,
      date: a.created_at,
    })),
    invoices: invoices.map((i: Record<string, unknown>) => ({
      id: i.id,
      invoiceNumber: i.invoice_number,
      title: i.title,
      status: i.status,
      totalCents: i.total_cents,
      issuedDate: i.issued_date,
      dueDate: i.due_date,
      paidDate: i.paid_date,
    })),
    calcomUrl,
  })
}
