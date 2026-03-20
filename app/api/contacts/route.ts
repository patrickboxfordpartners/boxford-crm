import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')
  const type = searchParams.get('type')

  try {
    const contacts = await sql`
      SELECT c.*,
        COALESCE(json_agg(
          json_build_object('id', a.id, 'type', a.type, 'description', a.description, 'date', a.date)
          ORDER BY a.date DESC
        ) FILTER (WHERE a.id IS NOT NULL), '[]') AS activities
      FROM contacts c
      LEFT JOIN activities a ON a.contact_id = c.id
      WHERE (${q}::text IS NULL OR c.name ILIKE ${'%' + (q||'')} OR c.email ILIKE ${'%' + (q||'')})
        AND (${type}::text IS NULL OR c.contact_type = ${type})
      GROUP BY c.id
      ORDER BY c.created_at DESC
    `
    return NextResponse.json({ contacts })
  } catch (error) {
    console.error('GET /api/contacts error:', error)
    return NextResponse.json({ error: 'Failed to fetch contacts' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const b = await request.json()
    if (!b.name || !b.email) return NextResponse.json({ error: 'name and email required' }, { status: 400 })
    const result = await sql`
      INSERT INTO contacts (
        name, email, phone, company, title,
        workspace, contact_type, status, source,
        tags, notes, metadata,
        next_action, next_action_date, last_activity_at
      ) VALUES (
        ${b.name}, ${b.email}, ${b.phone||null}, ${b.company||null}, ${b.title||null},
        ${b.workspace||'Real Estate'}, ${b.contact_type||'lead'},
        ${b.status||'active'}, ${b.source||'manual'},
        ${b.tags||[]}, ${b.notes||null}, ${b.metadata||{}},
        ${b.next_action||null}, ${b.next_action_date||null}, NOW()
      ) RETURNING *`
    return NextResponse.json({ contact: result[0] })
  } catch (error) {
    console.error('POST /api/contacts error:', error)
    return NextResponse.json({ error: 'Failed to create contact' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    const f = await request.json()
    await sql`
      UPDATE contacts SET
        name                = COALESCE(${f.name??null}, name),
        email               = COALESCE(${f.email??null}, email),
        phone               = COALESCE(${f.phone??null}, phone),
        company             = COALESCE(${f.company??null}, company),
        title               = COALESCE(${f.title??null}, title),
        workspace           = COALESCE(${f.workspace??null}, workspace),
        contact_type        = COALESCE(${f.contactType??null}, contact_type),
        status              = COALESCE(${f.status??null}, status),
        source              = COALESCE(${f.source??null}, source),
        tags                = COALESCE(${f.tags??null}, tags),
        notes               = COALESCE(${f.notes??null}, notes),
        metadata            = COALESCE(${f.metadata??null}, metadata),
        next_action         = COALESCE(${f.nextAction??null}, next_action),
        next_action_date    = COALESCE(${f.nextActionDate??null}, next_action_date),
        gravitas_score      = COALESCE(${f.gravitasScore??null}, gravitas_score),
        gravitas_rationale  = COALESCE(${f.gravitasRationale??null}, gravitas_rationale),
        updated_at          = NOW()
      WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update contact' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    await sql`DELETE FROM contacts WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete contact' }, { status: 500 })
  }
}
