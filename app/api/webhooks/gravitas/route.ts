import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

const PIPELINE_WORKSPACES = new Set(['Real Estate', 'Consulting', 'Product', 'GravitasIndex'])

function pipelineWorkspace(value: unknown): string {
  return typeof value === 'string' && PIPELINE_WORKSPACES.has(value) ? value : 'Real Estate'
}

// POST /api/webhooks/gravitas
// Receives lead classification payloads from GravitasIndex.
// Upserts contact with score, creates inbox item.
export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.GRAVITAS_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const b = await request.json()
    const { name, email, phone, classification, signals, rationale, recommended_action, subject, full_text } = b

    if (!email || !classification) {
      return NextResponse.json({ error: 'email and classification required' }, { status: 400 })
    }

    const today = new Date().toISOString().split('T')[0]
    const signalsJson = signals ? JSON.stringify(signals) : '{}'

    // Upsert contact with GravitasIndex score
    const existing = await sql`SELECT id, workspace FROM contacts WHERE LOWER(email) = LOWER(${email}) LIMIT 1`

    let contactId: string
    let workspace = 'Real Estate'

    if (existing.length > 0) {
      contactId = existing[0].id
      workspace = pipelineWorkspace(existing[0].workspace)
      await sql`
        UPDATE contacts SET
          gravitas_score = ${classification},
          gravitas_signals = ${signalsJson},
          gravitas_rationale = ${rationale||null},
          gravitas_scored_at = NOW(),
          last_activity_at = NOW(),
          updated_at = NOW()
        WHERE id = ${contactId}`
    } else {
      const result = await sql`
        INSERT INTO contacts (name, email, phone, contact_type, source,
          gravitas_score, gravitas_signals, gravitas_rationale, gravitas_scored_at,
          next_action, last_activity_at)
        VALUES (${name||email}, ${email}, ${phone||null}, 'inquiry', 'fin_ai',
          ${classification}, ${signalsJson}, ${rationale||null}, NOW(),
          ${recommended_action||'Review and respond'}, NOW())
        RETURNING id, workspace`
      contactId = result[0].id
      workspace = pipelineWorkspace(result[0].workspace)
    }

    // pipeline_items.workspace is the real column (pipeline_type does not exist).
    // Insert whenever this opportunity has no deal yet, including a retry after
    // the contact row was already saved.
    if (classification === 'opportunity') {
      const existingDeal = await sql`
        SELECT id FROM pipeline_items WHERE contact_id = ${contactId} LIMIT 1`
      if (existingDeal.length === 0) {
        await sql`
          INSERT INTO pipeline_items (contact_id, workspace, stage, last_touch, next_action)
          VALUES (${contactId}, ${workspace}, 'lead', ${today}, ${recommended_action||'Reach out within 24 hours'})`
      }
    }

    // Log GravitasIndex activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, 'gravitas', ${`GravitasIndex: ${classification} — ${subject||'Classified inquiry'}`}, ${today})`

    // Create inbox item
    await sql`
      INSERT INTO inbox_items (from_name, from_email, from_phone, subject, preview, classification, recommended_action, date, signals, rationale, full_text, contact_id)
      VALUES (${name||null}, ${email}, ${phone||null}, ${subject||'Classified inquiry'},
        ${full_text ? full_text.substring(0, 200) : ''},
        ${classification}, ${recommended_action||'Review and respond'},
        ${today}, ${signalsJson}, ${rationale||null}, ${full_text||null}, ${contactId})`

    return NextResponse.json({ success: true, contact_id: contactId })
  } catch (error) {
    console.error('POST /api/webhooks/gravitas error:', error)
    return NextResponse.json({ error: 'Failed to process GravitasIndex webhook' }, { status: 500 })
  }
}
