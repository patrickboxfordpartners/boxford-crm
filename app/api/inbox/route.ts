import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const handled = searchParams.get('handled')
  try {
    if (id) {
      const rows = await sql`SELECT * FROM inbox_items WHERE id = ${id} LIMIT 1`
      if (!rows.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
      return NextResponse.json({ item: rows[0] })
    }
    const items = handled === 'true'
      ? await sql`SELECT * FROM inbox_items WHERE handled = true ORDER BY date DESC`
      : handled === 'false'
        ? await sql`SELECT * FROM inbox_items WHERE handled = false ORDER BY date DESC`
        : await sql`SELECT * FROM inbox_items ORDER BY handled ASC, date DESC`
    return NextResponse.json({ items })
  } catch (error) {
    console.error('GET /api/inbox error:', error)
    return NextResponse.json({ error: 'Failed to fetch inbox' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  // Inbox POST is called by webhooks/gravitas (API key auth) — allow through without Clerk
  // but still validate the integration key to prevent arbitrary writes
  const apiKey = request.headers.get('x-api-key')
  const { userId } = await auth()
  if (!userId && apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const b = await request.json()
    if (!b.from_email || !b.subject || !b.classification) {
      return NextResponse.json({ error: 'from_email, subject, classification required' }, { status: 400 })
    }
    const today = new Date().toISOString().split('T')[0]
    const item = await sql`
      INSERT INTO inbox_items (from_name, from_email, from_phone, subject, preview, classification, recommended_action, date, signals, rationale, full_text)
      VALUES (${b.from_name || null}, ${b.from_email}, ${b.from_phone || null}, ${b.subject}, ${b.preview || ''}, ${b.classification},
        ${b.recommended_action || defaultAction(b.classification)}, ${today},
        ${b.signals ? JSON.stringify(b.signals) : '{}'}, ${b.rationale || null}, ${b.full_text || null})
      RETURNING *`

    // Auto-create contact for opportunities
    let contactId: string | null = null
    if (b.classification === 'opportunity' && b.from_email) {
      const existing = await sql`SELECT id FROM contacts WHERE LOWER(email) = LOWER(${b.from_email}) LIMIT 1`
      if (existing.length > 0) {
        contactId = existing[0].id
        await sql`INSERT INTO activities (contact_id, type, description, date)
          VALUES (${contactId}, 'gravitas', ${`GravitasIndex: ${b.subject}`}, ${today})`
        await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${contactId}`
      } else if (b.from_name) {
        const newContact = await sql`
          INSERT INTO contacts (name, email, phone, contact_type, source, gravitas_score, gravitas_signals, gravitas_rationale, gravitas_scored_at, next_action, last_activity_at)
          VALUES (${b.from_name}, ${b.from_email}, ${b.from_phone || null}, 'inquiry', 'fin_ai', 'opportunity',
            ${b.signals ? JSON.stringify(b.signals) : '{}'}, ${b.rationale || null}, NOW(),
            ${b.recommended_action || 'Reach out within 24 hours'}, NOW())
          RETURNING id`
        contactId = newContact[0].id
        await sql`INSERT INTO activities (contact_id, type, description, date)
          VALUES (${contactId}, 'gravitas', ${`GravitasIndex classified as opportunity: ${b.subject}`}, ${today})`
        // Add to pipeline using workspace column (not pipeline_type which doesn't exist)
        await sql`INSERT INTO pipeline_items (contact_id, workspace, stage, last_touch, next_action)
          VALUES (${contactId}, ${b.workspace || 'Real Estate'}, 'lead', ${today}, ${b.recommended_action || 'Reach out within 24 hours'})`
      }
      if (contactId) {
        await sql`UPDATE inbox_items SET contact_id = ${contactId} WHERE id = ${item[0].id}`
      }
    }
    return NextResponse.json({ success: true, inbox_item: item[0], contact_id: contactId })
  } catch (error) {
    console.error('POST /api/inbox error:', error)
    return NextResponse.json({ error: 'Failed to create inbox item' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { id, handled } = await request.json()
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
    const updated = await sql`UPDATE inbox_items SET handled = ${handled !== false}, updated_at = NOW() WHERE id = ${id} RETURNING *`
    if (!updated.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ success: true, item: updated[0] })
  } catch (error) {
    console.error('PATCH /api/inbox error:', error)
    return NextResponse.json({ error: 'Failed to update inbox item' }, { status: 500 })
  }
}

function defaultAction(classification: string): string {
  switch (classification) {
    case 'opportunity': return 'Respond within 24 hours'
    case 'reputation':  return 'Engage for review or testimonial'
    case 'noise':       return 'No action needed'
    case 'risk':        return 'Review carefully'
    default:            return 'Review and respond'
  }
}
