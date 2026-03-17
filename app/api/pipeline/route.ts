import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const items = await sql`
      SELECT p.*, c.name AS contact_name, c.gravitas_score
      FROM pipeline_items p
      JOIN contacts c ON c.id = p.contact_id
      ORDER BY p.created_at DESC`
    return NextResponse.json({ items })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch pipeline' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { contact_id, pipeline_type, stage, next_action, listing_address } = await request.json()
    if (!contact_id || !pipeline_type) return NextResponse.json({ error: 'contact_id and pipeline_type required' }, { status: 400 })
    const existing = await sql`SELECT id FROM pipeline_items WHERE contact_id = ${contact_id} AND pipeline_type = ${pipeline_type}`
    if (existing.length > 0) return NextResponse.json({ item: existing[0] })
    const today = new Date().toISOString().split('T')[0]
    const result = await sql`
      INSERT INTO pipeline_items (contact_id, pipeline_type, stage, last_touch, next_action, listing_address)
      VALUES (${contact_id}, ${pipeline_type}, ${stage||'prospect'}, ${today}, ${next_action||'Follow up'}, ${listing_address||null})
      RETURNING *`
    return NextResponse.json({ item: result[0] })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to add to pipeline' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    const body = await request.json()
    const today = new Date().toISOString().split('T')[0]
    await sql`
      UPDATE pipeline_items SET
        stage           = COALESCE(${body.stage??null}, stage),
        next_action     = COALESCE(${body.nextAction??null}, next_action),
        listing_address = COALESCE(${body.listingAddress??null}, listing_address),
        offer_amount    = COALESCE(${body.offerAmount??null}, offer_amount),
        close_date      = COALESCE(${body.closeDate??null}, close_date),
        commission_pct  = COALESCE(${body.commissionPct??null}, commission_pct),
        last_touch      = ${today},
        updated_at      = NOW()
      WHERE id = ${id}`

    // If moving to closed, trigger ReviewSniper if not already done
    if (body.stage === 'closed') {
      const item = await sql`SELECT * FROM pipeline_items WHERE id = ${id}`
      if (item.length > 0 && !item[0].reviewsniper_triggered) {
        const contact = await sql`SELECT name, email, phone FROM contacts WHERE id = ${item[0].contact_id}`
        if (contact.length > 0) {
          try {
            const rsKey = process.env.REVIEWSNIPER_API_KEY
            const rsUrl = process.env.REVIEWSNIPER_WEBHOOK_URL
            if (rsKey && rsUrl) {
              await fetch(rsUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-api-key': rsKey },
                body: JSON.stringify({
                  customer_name: contact[0].name,
                  customer_phone: contact[0].phone,
                  customer_email: contact[0].email,
                  listing_address: item[0].listing_address,
                  pipeline_type: item[0].pipeline_type,
                  resolution_type: 'positive',
                }),
              })
              await sql`UPDATE pipeline_items SET reviewsniper_triggered = true WHERE id = ${id}`
            }
          } catch (rsErr) {
            console.error('ReviewSniper trigger failed:', rsErr)
          }
        }
      }
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update pipeline item' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  try {
    await sql`DELETE FROM pipeline_items WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to remove from pipeline' }, { status: 500 })
  }
}
