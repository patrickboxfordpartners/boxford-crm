import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.POSTMARK_WEBHOOK_SECRET
  if (!secret) return false

  const authHeader = request.headers.get('authorization')
  if (authHeader === `Bearer ${secret}`) return true

  const headerSecret = request.headers.get('x-postmark-webhook-secret')
  if (headerSecret === secret) return true

  const token = request.nextUrl.searchParams.get('token')
  if (token === secret) return true

  return false
}

export async function POST(request: NextRequest) {
  if (!process.env.POSTMARK_WEBHOOK_SECRET) {
    console.error('[webhook/prospecting/postmark] POSTMARK_WEBHOOK_SECRET not configured')
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { MessageID, RecordType, Tag } = body

    if (Tag !== 'prospecting-outreach') {
      return NextResponse.json({ ok: true, skipped: true })
    }

    if (!MessageID || !RecordType) {
      return NextResponse.json({ ok: true })
    }

    const outreach = await sql`
      SELECT id, prospect_id, to_email FROM outreach_queue WHERE postmark_message_id = ${MessageID}
    `
    if (outreach.length === 0) {
      return NextResponse.json({ ok: true })
    }

    const item = outreach[0]

    let eventType: string
    switch (RecordType) {
      case 'Open': eventType = 'open'; break
      case 'Click': eventType = 'click'; break
      case 'Bounce': eventType = 'bounce'; break
      case 'SpamComplaint': eventType = 'spam_complaint'; break
      default: return NextResponse.json({ ok: true })
    }

    await sql`
      INSERT INTO outreach_engagement (outreach_id, prospect_id, event_type, event_data)
      VALUES (${item.id}, ${item.prospect_id}, ${eventType}, ${JSON.stringify(body)})
    `

    // On bounce or spam complaint, pause the prospect
    if (eventType === 'bounce' || eventType === 'spam_complaint') {
      await sql`UPDATE prospect_watchlist SET status = 'paused', updated_at = NOW() WHERE id = ${item.prospect_id}`

      // Cancel drip sequence
      const dripUrl = process.env.DRIP_ENGINE_URL
      const dripKey = process.env.DRIP_ENGINE_API_KEY
      if (dripUrl && dripKey) {
        fetch(`${dripUrl}/api/drip/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dripKey}` },
          body: JSON.stringify({ product: 'boxford-outbound', sequence: 'cold-outreach-follow-up', email: item.to_email }),
        }).catch(() => {})
      }
    }

    return NextResponse.json({ ok: true, recorded: eventType })
  } catch (error) {
    console.error('[webhook/prospecting/postmark] error:', error)
    return NextResponse.json({ ok: true })
  }
}
