import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const status = searchParams.get('status')
  const contactId = searchParams.get('contact_id')

  if (id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    }
    const rows = await sql`
      SELECT c.*, ct.name AS contact_name, ct.email AS contact_email, ct.company AS contact_company
      FROM contracts c
      LEFT JOIN contacts ct ON ct.id = c.contact_id
      WHERE c.id = ${id}::uuid
      LIMIT 1
    `
    if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ contract: rows[0] })
  }

  let rows
  if (status && contactId) {
    rows = await sql`
      SELECT c.*, ct.name AS contact_name, ct.email AS contact_email, ct.company AS contact_company
      FROM contracts c
      LEFT JOIN contacts ct ON ct.id = c.contact_id
      WHERE c.status = ${status} AND c.contact_id = ${contactId}
      ORDER BY c.created_at DESC
    `
  } else if (status) {
    rows = await sql`
      SELECT c.*, ct.name AS contact_name, ct.email AS contact_email, ct.company AS contact_company
      FROM contracts c
      LEFT JOIN contacts ct ON ct.id = c.contact_id
      WHERE c.status = ${status}
      ORDER BY c.created_at DESC
    `
  } else if (contactId) {
    rows = await sql`
      SELECT c.*, ct.name AS contact_name, ct.email AS contact_email, ct.company AS contact_company
      FROM contracts c
      LEFT JOIN contacts ct ON ct.id = c.contact_id
      WHERE c.contact_id = ${contactId}
      ORDER BY c.created_at DESC
    `
  } else {
    rows = await sql`
      SELECT c.*, ct.name AS contact_name, ct.email AS contact_email, ct.company AS contact_company
      FROM contracts c
      LEFT JOIN contacts ct ON ct.id = c.contact_id
      ORDER BY c.created_at DESC
      LIMIT 200
    `
  }

  const summary = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'draft') AS draft,
      COUNT(*) FILTER (WHERE status = 'sent') AS sent,
      COUNT(*) FILTER (WHERE status IN ('signed', 'completed')) AS signed,
      COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
      COUNT(*) AS total
    FROM contracts
  `

  return NextResponse.json({ contracts: rows, summary: summary[0] })
}

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const {
    contact_id,
    proposal_id,
    documenso_document_id,
    title,
    document_url,
    notes,
    value_cents,
    workspace,
    recipients,
  } = body

  if (!title) return NextResponse.json({ error: 'title required' }, { status: 400 })

  const rows = await sql`
    INSERT INTO contracts (
      contact_id, proposal_id, documenso_document_id, title,
      document_url, notes, value_cents, workspace, recipients
    ) VALUES (
      ${contact_id ?? null},
      ${proposal_id ?? null},
      ${documenso_document_id ?? null},
      ${title},
      ${document_url ?? null},
      ${notes ?? null},
      ${value_cents ?? null},
      ${workspace ?? 'Consulting'},
      ${JSON.stringify(recipients ?? [])}
    )
    RETURNING *
  `

  const contract = rows[0]

  if (contact_id) {
    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contact_id}, 'system', ${`Contract created: "${title}"`})
    `
  }

  return NextResponse.json({ contract })
}

export async function PATCH(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { id, status, title, document_url, notes, value_cents, documenso_document_id, sent_at } = body

  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  // Get current contract for activity logging
  const existing = await sql`SELECT contact_id, title FROM contracts WHERE id = ${id} LIMIT 1`
  if (existing.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const contactId = existing[0].contact_id as string | null
  const currentTitle = (title ?? existing[0].title) as string

  const rows = await sql`
    UPDATE contracts SET
      status = COALESCE(${status ?? null}, status),
      title = COALESCE(${title ?? null}, title),
      document_url = COALESCE(${document_url ?? null}, document_url),
      notes = COALESCE(${notes ?? null}, notes),
      value_cents = COALESCE(${value_cents ?? null}, value_cents),
      documenso_document_id = COALESCE(${documenso_document_id ?? null}, documenso_document_id),
      sent_at = CASE WHEN ${status ?? null} = 'sent' THEN COALESCE(${sent_at ?? null}, NOW()) ELSE sent_at END,
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `

  if (contactId && status) {
    const descriptions: Record<string, string> = {
      sent: `Contract sent: "${currentTitle}"`,
      signed: `Contract signed: "${currentTitle}"`,
      completed: `Contract completed: "${currentTitle}"`,
      rejected: `Contract rejected: "${currentTitle}"`,
      cancelled: `Contract cancelled: "${currentTitle}"`,
    }
    const desc = descriptions[status]
    if (desc) {
      await sql`
        INSERT INTO activities (contact_id, type, description)
        VALUES (${contactId}, 'system', ${desc})
      `
    }
  }

  return NextResponse.json({ contract: rows[0] })
}

export async function DELETE(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  await sql`UPDATE contracts SET status = 'cancelled', updated_at = NOW() WHERE id = ${id}`
  return NextResponse.json({ ok: true })
}
