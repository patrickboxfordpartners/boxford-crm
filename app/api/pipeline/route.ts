import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const items = await sql`
      SELECT p.*, c.name AS contact_name, c.gravitas_score
      FROM pipeline_items p
      JOIN contacts c ON c.id = p.contact_id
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
    const existing = await sql`SELECT id FROM pipeline_items WHERE contact_id = ${contact_id} AND workspace = ${workspace}`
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
    await sql`
      UPDATE pipeline_items SET
        stage       = COALESCE(${body.stage ?? null}, stage),
        next_action = COALESCE(${body.nextAction ?? null}, next_action),
        deal_name   = COALESCE(${body.dealName ?? null}, deal_name),
        deal_value  = COALESCE(${body.dealValue ?? null}, deal_value),
        close_date  = COALESCE(${body.closeDate ?? null}, close_date),
        probability = COALESCE(${body.probability ?? null}, probability),
        last_touch  = ${today},
        updated_at  = NOW()
      WHERE id = ${id}`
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
