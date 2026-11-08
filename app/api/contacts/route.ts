import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { contactPagination, queryContactsPage } from '@/lib/contacts-query'
import { scoreContactIcp } from '@/lib/auto-actions'
import { nextActionDatePatch } from '@/lib/contact-fields'

export const dynamic = 'force-dynamic'

// Sort columns the client may request via ?sort=<field>:<dir>. Column names are
// allowlisted and interpolated as raw SQL; never pass user input here. Every
// expression yields NULL for a missing value — empty company strings count as
// missing (NULLIF), and a contact with no pipeline deal has no stage (the
// simple CASE falls through to ELSE NULL) — so the orderClause's NULLS LAST
// keeps missing values last in both directions. The list preserves API order.
const SORT_COLUMNS: Record<string, string> = {
  name: 'c.name',
  company: "NULLIF(c.company, '')",
  nextAction: 'c.next_action_date',
  lastTouch: 'c.last_activity_at',
  stage: `CASE p.stage
            WHEN 'lead' THEN 0 WHEN 'qualified' THEN 1 WHEN 'proposal' THEN 2
            WHEN 'negotiation' THEN 3 WHEN 'closed' THEN 4 WHEN 'lost' THEN 5
            ELSE NULL END`,
}

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const q = searchParams.get('q')
  const type = searchParams.get('type')
  const workspace = searchParams.get('workspace')
  const status = searchParams.get('status')

  try {
    if (id) {
      const rows = await sql`
        SELECT c.*,
          COALESCE(json_agg(
            json_build_object('id', a.id, 'type', a.type, 'description', a.description, 'date', a.date)
            ORDER BY a.date DESC
          ) FILTER (WHERE a.id IS NOT NULL), '[]') AS activities
        FROM contacts c
        LEFT JOIN activities a ON a.contact_id = c.id
        WHERE c.id = ${id}
        GROUP BY c.id
      `
      if (!rows.length) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 })
      }
      return NextResponse.json({ contact: rows[0] })
    }

    const pagination = contactPagination(searchParams)
    if ('error' in pagination) return NextResponse.json({ error: pagination.error }, { status: 400 })
    const { limit, offset } = pagination

    // Sort is applied server-side so pagination cuts the same list the user
    // asked for; the tiebreak keeps pages stable. Stage sorting needs the
    // contact's pipeline stage, joined via LATERAL (one row per contact).
    const sortParam = searchParams.get('sort') || ''
    const [sortFieldRaw, sortDirectionRaw] = sortParam.split(':')
    const sortColumn = Object.hasOwn(SORT_COLUMNS, sortFieldRaw) ? SORT_COLUMNS[sortFieldRaw] : undefined
    const sortDirection = sortDirectionRaw === 'desc' ? 'DESC' : 'ASC'
    const orderClause = sortColumn
      ? `${sortColumn} ${sortDirection} NULLS LAST, c.created_at DESC, c.id ASC`
      : 'c.created_at DESC, c.id ASC'

    const page = await queryContactsPage(sql, { q, type, workspace, status, limit, offset }, orderClause)
    return NextResponse.json({ ...page, limit, offset })
  } catch (error) {
    console.error('GET /api/contacts error:', error)
    return NextResponse.json({ error: 'Failed to fetch contacts' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const b = await request.json()
    if (!b.name || !b.email) return NextResponse.json({ error: 'name and email required' }, { status: 400 })

    // Accept camelCase (crm-context / Add Contact modal) or snake_case
    const phone = b.phone || null
    const company = b.company || null
    const title = b.title || null
    const workspace = b.workspace || 'Real Estate'
    const contactType = b.contact_type || b.contactType || 'lead'
    const status = b.status || 'active'
    const source = b.source || 'manual'
    const tags = b.tags || []
    const notes = b.notes || null
    const metadata = b.metadata || {}
    const nextAction = b.next_action || b.nextAction || null
    const nextActionDate = b.next_action_date || b.nextActionDate || null

    const result = await sql`
      INSERT INTO contacts (
        name, email, phone, company, title,
        workspace, contact_type, status, source,
        tags, notes, metadata,
        next_action, next_action_date, last_activity_at
      ) VALUES (
        ${b.name}, ${b.email}, ${phone}, ${company}, ${title},
        ${workspace}, ${contactType},
        ${status}, ${source},
        ${tags}, ${notes}, ${metadata},
        ${nextAction}, ${nextActionDate}, NOW()
      ) RETURNING *`
    const contact = result[0] as any
    // Fire-and-forget ICP pre-score
    scoreContactIcp(contact.id).catch(() => {})
    return NextResponse.json({ contact })
  } catch (error) {
    console.error('POST /api/contacts error:', error)
    return NextResponse.json({ error: 'Failed to create contact' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    const f = await request.json()
    const nextActionDate = nextActionDatePatch(f)
    const rows = await sql`
      UPDATE contacts SET
        name                 = COALESCE(${f.name ?? null}, name),
        email                = COALESCE(${f.email ?? null}, email),
        phone                = COALESCE(${f.phone ?? null}, phone),
        company              = COALESCE(${f.company ?? null}, company),
        title                = COALESCE(${f.title ?? null}, title),
        workspace            = COALESCE(${f.workspace ?? null}, workspace),
        contact_type         = COALESCE(${f.contactType ?? null}, contact_type),
        status               = COALESCE(${f.status ?? null}, status),
        source               = COALESCE(${f.source ?? null}, source),
        tags                 = COALESCE(${f.tags ?? null}, tags),
        notes                = COALESCE(${f.notes ?? null}, notes),
        metadata             = COALESCE(${f.metadata ?? null}, metadata),
        next_action          = COALESCE(${f.nextAction ?? null}, next_action),
        next_action_date     = CASE
                                 WHEN ${nextActionDate.provided} THEN ${nextActionDate.value}::date
                                 ELSE next_action_date
                               END,
        gravitas_score       = COALESCE(${f.gravitasScore ?? null}, gravitas_score),
        gravitas_rationale   = COALESCE(${f.gravitasRationale ?? null}, gravitas_rationale),
        annual_revenue       = COALESCE(${f.annualRevenue ?? null}, annual_revenue),
        no_of_employees      = COALESCE(${f.noOfEmployees ?? null}, no_of_employees),
        website              = COALESCE(${f.website ?? null}, website),
        industry             = COALESCE(${f.industry ?? null}, industry),
        communication_status = COALESCE(${f.communicationStatus ?? null}, communication_status),
        lost_reason          = COALESCE(${f.lostReason ?? null}, lost_reason),
        lost_notes           = COALESCE(${f.lostNotes ?? null}, lost_notes),
        sla_status           = COALESCE(${f.slaStatus ?? null}, sla_status),
        updated_at           = NOW()
      WHERE id = ${id}
      RETURNING updated_at`
    if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ success: true, updatedAt: rows[0].updated_at })
  } catch (error) {
    console.error('PATCH /api/contacts error:', error)
    return NextResponse.json({ error: 'Failed to update contact' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    await sql`DELETE FROM contacts WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/contacts error:', error)
    return NextResponse.json({ error: 'Failed to delete contact' }, { status: 500 })
  }
}
