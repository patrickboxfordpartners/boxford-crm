import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { inngest } from '@/lib/inngest'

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
      // Same field set as the unfiltered list: ProposalsView renders
      // contact_email (Email button) and deposit_amount_cents (final-payment
      // button) per row, and a narrower SELECT broke both under a filter.
      const rows = await sql`
        SELECT id, contact_id, pipeline_item_id, selected_tier_price, company_name, contact_name, contact_email, company_url, status, created_at, updated_at, first_viewed_at, deposit_amount_cents, selected_tier_name
        FROM proposals WHERE contact_id = ${contactId}
        ORDER BY created_at DESC`
      return NextResponse.json({ proposals: rows })
    }

    const rows = await sql`
      SELECT id, contact_id, pipeline_item_id, selected_tier_price, company_name, contact_name, contact_email, company_url, status, created_at, updated_at, first_viewed_at, deposit_amount_cents, selected_tier_name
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

    // Fire event when proposal is accepted
    if (body.status === 'accepted') {
      const proposal = await sql`
        SELECT contact_id, pipeline_item_id, selected_tier_name, selected_tier_price
        FROM proposals WHERE id = ${id} LIMIT 1
      `
      if (proposal.length > 0 && proposal[0].contact_id) {
        await inngest.send({
          name: 'proposal/accepted',
          data: {
            proposalId: id,
            contactId: proposal[0].contact_id as string,
            pipelineItemId: (proposal[0].pipeline_item_id as string | null) ?? null,
            tierName: (proposal[0].selected_tier_name as string | null) ?? null,
            tierPrice: (proposal[0].selected_tier_price as string | null) ?? null,
          },
        })
      }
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
