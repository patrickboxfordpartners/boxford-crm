import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { serverError } from '@/lib/api-errors'
import { scoreContactIcp } from '@/lib/auto-actions'
import {
  normalizeContactInput,
  normalizeContactType,
  normalizeDate,
  normalizeSource,
  normalizeStatus,
  normalizeTags,
  normalizeText,
  normalizeWorkspace,
} from '@/lib/contacts/normalize'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')?.trim() || null
  const type = searchParams.get('type')
  const workspace = searchParams.get('workspace')
  const status = searchParams.get('status')
  const limit = Math.min(parseInt(searchParams.get('limit') || '100', 10), 500)
  const offset = parseInt(searchParams.get('offset') || '0', 10)
  const pattern = '%' + (q || '') + '%'

  try {
    const contacts = await sql`
      SELECT c.*,
        COALESCE(json_agg(
          json_build_object('id', a.id, 'type', a.type, 'description', a.description, 'date', a.date)
          ORDER BY a.date DESC
        ) FILTER (WHERE a.id IS NOT NULL), '[]') AS activities
      FROM contacts c
      LEFT JOIN activities a ON a.contact_id = c.id
      WHERE (${q}::text IS NULL OR
              c.name ILIKE ${pattern} OR
              c.email ILIKE ${pattern} OR
              c.company ILIKE ${pattern} OR
              c.title ILIKE ${pattern} OR
              EXISTS (SELECT 1 FROM unnest(c.tags) AS tag WHERE tag ILIKE ${pattern}))
        AND (${type}::text IS NULL OR c.contact_type = ${type})
        AND (${workspace}::text IS NULL OR c.workspace = ${workspace})
        AND (${status}::text IS NULL OR c.status = ${status})
      GROUP BY c.id
      ORDER BY c.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `
    return NextResponse.json({ contacts, limit, offset })
  } catch (error) {
    return serverError('Failed to fetch contacts', error)
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  // Accept camelCase (crm-context / Add Contact modal) or snake_case, and
  // coerce enum casing so the DB CHECK constraints never turn into a 500.
  let c
  try {
    c = normalizeContactInput(body)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Invalid contact' }, { status: 400 })
  }

  try {
    const result = await sql`
      INSERT INTO contacts (
        name, email, phone, company, title,
        workspace, contact_type, status, source,
        tags, notes, metadata,
        next_action, next_action_date, last_activity_at
      ) VALUES (
        ${c.name}, ${c.email}, ${c.phone}, ${c.company}, ${c.title},
        ${c.workspace}, ${c.contactType},
        ${c.status}, ${c.source},
        ${c.tags}, ${c.notes}, ${JSON.stringify(c.metadata)}::jsonb,
        ${c.nextAction}, ${c.nextActionDate}, NOW()
      ) RETURNING *`
    const contact = result[0] as { id: string }
    // Fire-and-forget ICP pre-score
    scoreContactIcp(contact.id).catch(() => {})
    return NextResponse.json({ contact })
  } catch (error) {
    return serverError('Failed to create contact', error)
  }
}

/** Return the first defined value among camelCase / snake_case keys. */
function pick(f: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    if (f[k] !== undefined) return f[k]
  }
  return undefined
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  let f: Record<string, unknown>
  try {
    f = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  // Fields where an explicit empty string means "clear it". COALESCE(NULL, col)
  // keeps the old value, so these need a separate "was it sent?" flag.
  const nextActionRaw = pick(f, 'nextAction', 'next_action')
  const clearNextAction = nextActionRaw !== undefined && normalizeText(nextActionRaw) === null
  const nextActionDateRaw = pick(f, 'nextActionDate', 'next_action_date')
  const clearNextActionDate = nextActionDateRaw !== undefined && normalizeText(nextActionDateRaw) === null

  let nextActionDate: string | null
  try {
    nextActionDate = normalizeDate(nextActionDateRaw)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Invalid date' }, { status: 400 })
  }

  const workspace = f.workspace !== undefined ? normalizeWorkspace(f.workspace) : null
  const contactTypeRaw = pick(f, 'contactType', 'contact_type')
  const contactType = contactTypeRaw !== undefined ? normalizeContactType(contactTypeRaw) : null
  const status = f.status !== undefined ? normalizeStatus(f.status) : null
  const source = f.source !== undefined ? normalizeSource(f.source) : null
  const tags = f.tags !== undefined ? normalizeTags(f.tags) : null
  const email = f.email !== undefined ? normalizeText(f.email)?.toLowerCase() ?? null : null
  const metadata =
    f.metadata && typeof f.metadata === 'object' && !Array.isArray(f.metadata)
      ? JSON.stringify(f.metadata)
      : null

  try {
    const result = await sql`
      UPDATE contacts SET
        name                 = COALESCE(${normalizeText(f.name)}, name),
        email                = COALESCE(${email}, email),
        phone                = COALESCE(${(pick(f, 'phone') as string | undefined) ?? null}, phone),
        company              = COALESCE(${(pick(f, 'company') as string | undefined) ?? null}, company),
        title                = COALESCE(${(pick(f, 'title') as string | undefined) ?? null}, title),
        workspace            = COALESCE(${workspace}, workspace),
        contact_type         = COALESCE(${contactType}, contact_type),
        status               = COALESCE(${status}, status),
        source               = COALESCE(${source}, source),
        tags                 = COALESCE(${tags}, tags),
        notes                = COALESCE(${(pick(f, 'notes') as string | undefined) ?? null}, notes),
        metadata             = COALESCE(${metadata}::jsonb, metadata),
        next_action          = CASE WHEN ${clearNextAction}::boolean THEN NULL ELSE COALESCE(${normalizeText(nextActionRaw)}, next_action) END,
        next_action_date     = CASE WHEN ${clearNextActionDate}::boolean THEN NULL ELSE COALESCE(${nextActionDate}::date, next_action_date) END,
        gravitas_score       = COALESCE(${(pick(f, 'gravitasScore', 'gravitas_score') as string | undefined) ?? null}, gravitas_score),
        gravitas_rationale   = COALESCE(${(pick(f, 'gravitasRationale', 'gravitas_rationale') as string | undefined) ?? null}, gravitas_rationale),
        annual_revenue       = COALESCE(${(pick(f, 'annualRevenue', 'annual_revenue') as string | undefined) ?? null}, annual_revenue),
        no_of_employees      = COALESCE(${(pick(f, 'noOfEmployees', 'no_of_employees') as string | undefined) ?? null}, no_of_employees),
        website              = COALESCE(${(pick(f, 'website') as string | undefined) ?? null}, website),
        industry             = COALESCE(${(pick(f, 'industry') as string | undefined) ?? null}, industry),
        communication_status = COALESCE(${(pick(f, 'communicationStatus', 'communication_status') as string | undefined) ?? null}, communication_status),
        lost_reason          = COALESCE(${(pick(f, 'lostReason', 'lost_reason') as string | undefined) ?? null}, lost_reason),
        lost_notes           = COALESCE(${(pick(f, 'lostNotes', 'lost_notes') as string | undefined) ?? null}, lost_notes),
        sla_status           = COALESCE(${(pick(f, 'slaStatus', 'sla_status') as string | undefined) ?? null}, sla_status),
        updated_at           = NOW()
      WHERE id = ${id}
      RETURNING *`
    if (result.length === 0) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })
    return NextResponse.json({ success: true, contact: result[0] })
  } catch (error) {
    return serverError('Failed to update contact', error)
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
    return serverError('Failed to delete contact', error)
  }
}
