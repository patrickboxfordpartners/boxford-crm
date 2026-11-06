import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const items = await sql`
      SELECT p.*,
             COALESCE(c.name, p.deal_name, 'Unlinked deal') AS contact_name,
             c.gravitas_score
      FROM pipeline_items p
      LEFT JOIN contacts c ON c.id = p.contact_id
      ORDER BY p.created_at DESC`
    return NextResponse.json({ items })
  } catch (error) {
    console.error('GET /api/pipeline error:', error)
    return NextResponse.json({ error: 'Failed to fetch pipeline' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { contact_id, workspace, stage, next_action, deal_name } = await request.json()
    if (!contact_id || !workspace) return NextResponse.json({ error: 'contact_id and workspace required' }, { status: 400 })
    // Full row so the client's mapped item carries created_at (used to pick the
    // contact's earliest deal when reproducing the server's stage sort).
    const existing = await sql`SELECT * FROM pipeline_items WHERE contact_id = ${contact_id} AND workspace = ${workspace}`
    if (existing.length > 0) return NextResponse.json({ item: existing[0] })
    const today = new Date().toISOString().split('T')[0]
    const result = await sql`
      INSERT INTO pipeline_items (contact_id, workspace, stage, last_touch, next_action, deal_name)
      VALUES (${contact_id}, ${workspace}, ${stage || 'lead'}, ${today}, ${next_action || 'Follow up'}, ${deal_name || null})
      RETURNING *`
    return NextResponse.json({ item: result[0] })
  } catch (error) {
    console.error('POST /api/pipeline error:', error)
    return NextResponse.json({ error: 'Failed to add to pipeline' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    const body = await request.json()
    const today = new Date().toISOString().split('T')[0]

    // Fetch current pipeline item so we can detect stage changes and log them
    const current = await sql`SELECT stage, contact_id FROM pipeline_items WHERE id = ${id}`
    if (!current.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const currentStage = current[0].stage as string
    const contactId = current[0].contact_id as string | null

    await sql`
      UPDATE pipeline_items SET
        stage                = COALESCE(${body.stage ?? null}, stage),
        next_action          = COALESCE(${body.nextAction ?? null}, next_action),
        deal_name            = COALESCE(${body.dealName ?? null}, deal_name),
        deal_value           = COALESCE(${body.dealValue ?? null}, deal_value),
        close_date           = COALESCE(${body.closeDate ?? null}, close_date),
        probability          = COALESCE(${body.probability ?? null}, probability),
        lost_reason          = COALESCE(${body.lostReason ?? null}, lost_reason),
        lost_notes           = COALESCE(${body.lostNotes ?? null}, lost_notes),
        communication_status = COALESCE(${body.communicationStatus ?? null}, communication_status),
        sla_status           = COALESCE(${body.slaStatus ?? null}, sla_status),
        last_touch           = ${today},
        updated_at           = NOW()
      WHERE id = ${id}`

    // Write a stage log entry if the stage changed
    if (body.stage && body.stage !== currentStage) {
      await sql`
        INSERT INTO pipeline_stage_log (pipeline_item_id, contact_id, from_stage, to_stage, changed_at, changed_by)
        VALUES (${id}, ${contactId ?? null}, ${currentStage}, ${body.stage}, NOW(), ${userId})`
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('PATCH /api/pipeline error:', error)
    return NextResponse.json({ error: 'Failed to update pipeline item' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    await sql`DELETE FROM pipeline_items WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/pipeline error:', error)
    return NextResponse.json({ error: 'Failed to remove from pipeline' }, { status: 500 })
  }
}
