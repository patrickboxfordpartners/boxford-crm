import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const pipelineItemId = new URL(request.url).searchParams.get('pipeline_item_id')
  if (!pipelineItemId) return NextResponse.json({ error: 'pipeline_item_id required' }, { status: 400 })

  try {
    const contacts = await sql`
      SELECT
        dc.id,
        dc.pipeline_item_id,
        dc.contact_id,
        dc.role,
        dc.is_primary,
        dc.added_at,
        c.name,
        c.email,
        c.title,
        c.company
      FROM deal_contacts dc
      JOIN contacts c ON c.id = dc.contact_id
      WHERE dc.pipeline_item_id = ${pipelineItemId}
      ORDER BY dc.is_primary DESC, dc.added_at ASC`
    return NextResponse.json({ contacts })
  } catch (error) {
    console.error('GET /api/pipeline/contacts error:', error)
    return NextResponse.json({ error: 'Failed to fetch deal contacts' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await request.json()
    const { pipeline_item_id, contact_id, role, is_primary } = body
    if (!pipeline_item_id || !contact_id) {
      return NextResponse.json({ error: 'pipeline_item_id and contact_id required' }, { status: 400 })
    }
    const result = await sql`
      INSERT INTO deal_contacts (pipeline_item_id, contact_id, role, is_primary)
      VALUES (
        ${pipeline_item_id},
        ${contact_id},
        ${role ?? 'stakeholder'},
        ${is_primary ?? false}
      )
      ON CONFLICT (pipeline_item_id, contact_id) DO UPDATE
        SET role = EXCLUDED.role,
            is_primary = EXCLUDED.is_primary
      RETURNING *`
    return NextResponse.json({ contact: result[0] })
  } catch (error) {
    console.error('POST /api/pipeline/contacts error:', error)
    return NextResponse.json({ error: 'Failed to add deal contact' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const pipelineItemId = searchParams.get('pipeline_item_id')
  const contactId = searchParams.get('contact_id')
  if (!pipelineItemId || !contactId) {
    return NextResponse.json({ error: 'pipeline_item_id and contact_id required' }, { status: 400 })
  }

  try {
    await sql`
      DELETE FROM deal_contacts
      WHERE pipeline_item_id = ${pipelineItemId}
        AND contact_id = ${contactId}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/pipeline/contacts error:', error)
    return NextResponse.json({ error: 'Failed to remove deal contact' }, { status: 500 })
  }
}
