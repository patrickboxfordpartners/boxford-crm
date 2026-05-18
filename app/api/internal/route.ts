import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * Internal API for server-to-server access from chatBOXFORD
 * Auth: X-Internal-Key header must match INTERNAL_API_KEY env var
 */
export async function POST(request: NextRequest) {
  // Validate internal API key
  const apiKey = request.headers.get('X-Internal-Key')
  if (!apiKey || apiKey !== process.env.INTERNAL_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { action } = body

    switch (action) {
      case 'add-note':
        return await addNote(body)

      case 'update-pipeline':
        return await updatePipeline(body)

      case 'search-contacts':
        return await searchContacts(body)

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
  } catch (error) {
    console.error('POST /api/internal error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

async function addNote(params: { contactId: string; content: string }) {
  const { contactId, content } = params

  if (!contactId || !content) {
    return NextResponse.json({ error: 'contactId and content required' }, { status: 400 })
  }

  const today = new Date().toISOString().split('T')[0]
  const result = await sql`
    INSERT INTO activities (contact_id, type, description, date)
    VALUES (${contactId}, 'note', ${content}, ${today})
    RETURNING *`

  await sql`UPDATE contacts SET last_activity_at = NOW(), updated_at = NOW() WHERE id = ${contactId}`

  return NextResponse.json({ success: true, activity: result[0] })
}

async function updatePipeline(params: { contactId: string; stage: string }) {
  const { contactId, stage } = params

  if (!contactId || !stage) {
    return NextResponse.json({ error: 'contactId and stage required' }, { status: 400 })
  }

  const today = new Date().toISOString().split('T')[0]

  // Find existing pipeline item for this contact
  const existing = await sql`SELECT id FROM pipeline_items WHERE contact_id = ${contactId} LIMIT 1`

  if (existing.length === 0) {
    return NextResponse.json({ error: 'No pipeline item found for this contact' }, { status: 404 })
  }

  await sql`
    UPDATE pipeline_items SET
      stage = ${stage},
      last_touch = ${today},
      updated_at = NOW()
    WHERE id = ${existing[0].id}`

  return NextResponse.json({ success: true, pipelineItemId: existing[0].id })
}

async function searchContacts(params: { query: string }) {
  const { query } = params

  if (!query) {
    return NextResponse.json({ error: 'query required' }, { status: 400 })
  }

  const contacts = await sql`
    SELECT c.*,
      COALESCE(json_agg(
        json_build_object('id', a.id, 'type', a.type, 'description', a.description, 'date', a.date)
        ORDER BY a.date DESC
      ) FILTER (WHERE a.id IS NOT NULL), '[]') AS activities
    FROM contacts c
    LEFT JOIN activities a ON a.contact_id = c.id
    WHERE c.name ILIKE ${'%' + query + '%'} OR c.email ILIKE ${'%' + query + '%'} OR c.company ILIKE ${'%' + query + '%'}
    GROUP BY c.id
    ORDER BY c.created_at DESC
    LIMIT 50`

  return NextResponse.json({ success: true, contacts })
}
