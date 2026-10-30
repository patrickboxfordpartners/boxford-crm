import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { normalizeEmail } from '@/lib/prospecting/compliance'
import { suppressEmail } from '@/lib/prospecting/suppression'
import { isWebhookAuthorized, suppressionReason } from '@/lib/prospecting/webhook'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  // Enforced once POSTMARK_WEBHOOK_SECRET is set (as the basic-auth password in the Postmark webhook URL).
  const webhookSecret = process.env.POSTMARK_WEBHOOK_SECRET
  if (!isWebhookAuthorized(request.headers.get('authorization'), webhookSecret)) {
    if (webhookSecret !== undefined && webhookSecret.trim() === '') {
      console.error('[webhook/prospecting/postmark] POSTMARK_WEBHOOK_SECRET is set but blank, so every request is rejected. Remove it or give it a value.')
    }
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

    // The suppression is the one write that must not be lost, so it happens first and a failure is
    // reported as an error: Postmark retries non-2xx webhooks, and nothing else has been written yet,
    // so the retry is safe.
    const reason = suppressionReason(body)
    if (reason) {
      try {
        await suppressEmail(item.to_email, reason, 'postmark')
      } catch (error) {
        console.error('[webhook/prospecting/postmark] failed to record suppression:', error)
        return NextResponse.json({ error: 'Failed to record suppression' }, { status: 500 })
      }
    }

    // null means "no engagement row": a recipient unsubscribing through Postmark's own link (used on
    // broadcast streams) has no outreach_engagement event type, so it only suppresses and pauses.
    let eventType: string | null
    switch (RecordType) {
      case 'Open': eventType = 'open'; break
      case 'Click': eventType = 'click'; break
      case 'Bounce': eventType = 'bounce'; break
      case 'SpamComplaint': eventType = 'spam_complaint'; break
      case 'SubscriptionChange':
        if (!reason) return NextResponse.json({ ok: true }) // a re-subscribe: nothing to do
        eventType = null
        break
      default: return NextResponse.json({ ok: true })
    }

    if (eventType) {
      await sql`
        INSERT INTO outreach_engagement (outreach_id, prospect_id, event_type, event_data)
        VALUES (${item.id}, ${item.prospect_id}, ${eventType}, ${JSON.stringify(body)})
      `
    }

    // On bounce, spam complaint, or unsubscribe, pause the prospect and stop follow-ups
    if (eventType === 'bounce' || eventType === 'spam_complaint' || reason === 'unsubscribed') {
      await sql`UPDATE prospect_watchlist SET status = 'paused', updated_at = NOW() WHERE id = ${item.prospect_id}`

      // Cancel drip sequence
      const dripUrl = process.env.DRIP_ENGINE_URL
      const dripKey = process.env.DRIP_ENGINE_API_KEY
      if (dripUrl && dripKey) {
        fetch(`${dripUrl}/api/drip/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dripKey}` },
          body: JSON.stringify({ product: 'boxford-outbound', sequence: 'cold-outreach-follow-up', email: normalizeEmail(item.to_email) }),
        }).catch(() => {})
      }
    }

    return NextResponse.json({ ok: true, recorded: eventType ?? 'unsubscribe' })
  } catch (error) {
    console.error('[webhook/prospecting/postmark] error:', error)
    return NextResponse.json({ ok: true })
  }
}
