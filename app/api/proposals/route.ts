import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const contactId = new URL(request.url).searchParams.get('contact_id')
  const id = new URL(request.url).searchParams.get('id')

  try {
    if (id) {
      const rows = await sql`SELECT * FROM proposals WHERE id = ${id}`
      if (rows.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })
      return NextResponse.json({ proposal: rows[0] })
    }

    if (contactId) {
      const rows = await sql`
        SELECT id, company_name, contact_name, status, created_at
        FROM proposals WHERE contact_id = ${contactId}
        ORDER BY created_at DESC`
      return NextResponse.json({ proposals: rows })
    }

    const rows = await sql`
      SELECT id, company_name, contact_name, contact_email, company_url, status, created_at, updated_at, first_viewed_at, deposit_amount_cents, selected_tier_name
      FROM proposals ORDER BY created_at DESC LIMIT 100`
    return NextResponse.json({ proposals: rows })
  } catch (error) {
    console.error('GET /api/proposals error:', error)
    return NextResponse.json({ error: 'Failed to fetch proposals' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  try {
    const body = await request.json()
    if (body.proposal_data) {
      // Snapshot current version before overwriting
      const current = await sql`SELECT proposal_data FROM proposals WHERE id = ${id}`
      if (current.length > 0 && current[0].proposal_data) {
        const lastVersion = await sql`
          SELECT COALESCE(MAX(version_number), 0) AS v FROM proposal_versions WHERE proposal_id = ${id}`
        const nextVersion = (lastVersion[0]?.v || 0) + 1
        await sql`
          INSERT INTO proposal_versions (proposal_id, version_number, proposal_data)
          VALUES (${id}, ${nextVersion}, ${JSON.stringify(current[0].proposal_data)})`
      }
      await sql`
        UPDATE proposals SET
          proposal_data = ${JSON.stringify(body.proposal_data)},
          status = COALESCE(${body.status ?? null}, status),
          updated_at = NOW()
        WHERE id = ${id}`
    } else {
      await sql`
        UPDATE proposals SET
          status = COALESCE(${body.status ?? null}, status),
          updated_at = NOW()
        WHERE id = ${id}`
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('PATCH /api/proposals error:', error)
    return NextResponse.json({ error: 'Failed to update proposal' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  try {
    await sql`DELETE FROM proposals WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/proposals error:', error)
    return NextResponse.json({ error: 'Failed to delete proposal' }, { status: 500 })
  }
}
