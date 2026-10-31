import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import {
  appendComplianceFooter,
  buildComplianceFooter,
  buildUnsubscribeHeaders,
  buildUnsubscribeUrl,
  hasPostalAddress,
  normalizeEmail,
  signUnsubscribeToken,
} from '@/lib/prospecting/compliance'
import { enrollInDrip } from '@/lib/prospecting/drip'
import { isSuppressed } from '@/lib/prospecting/suppression'

export const dynamic = 'force-dynamic'

const DEFAULT_BASE_URL = 'https://crm.boxfordpartners.com'

interface Props {
  params: Promise<{ id: string }>
}

export async function POST(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const rows = await sql`SELECT * FROM outreach_queue WHERE id = ${id}`
  if (rows.length === 0) return NextResponse.json({ error: 'Outreach not found' }, { status: 404 })

  const item = rows[0]
  if (item.status === 'sent') return NextResponse.json({ error: 'Already sent' }, { status: 400 })

  // Fail closed: a cold email must never go out without an opt-out link and a postal address.
  const unsubscribeSecret = process.env.UNSUBSCRIBE_SECRET
  const postalAddress = process.env.COMPANY_POSTAL_ADDRESS
  const missing = [
    !unsubscribeSecret && 'UNSUBSCRIBE_SECRET',
    !hasPostalAddress(postalAddress) && 'COMPANY_POSTAL_ADDRESS',
  ].filter(Boolean)
  if (!unsubscribeSecret || !hasPostalAddress(postalAddress)) {
    return NextResponse.json({ error: 'Outreach compliance is not configured', missing }, { status: 500 })
  }

  // RFC 8058 one-click unsubscribe requires an HTTPS target.
  const baseUrl = process.env.APP_BASE_URL || DEFAULT_BASE_URL
  if (!baseUrl.startsWith('https://')) {
    return NextResponse.json({ error: 'APP_BASE_URL must start with https://' }, { status: 500 })
  }

  if (await isSuppressed(item.to_email)) {
    await sql`
      UPDATE outreach_queue
      SET status = 'skipped', skip_reason = 'suppressed: recipient opted out or bounced', updated_at = NOW()
      WHERE id = ${id}
    `
    return NextResponse.json({ error: 'Recipient is on the suppression list' }, { status: 409 })
  }

  const subject = item.edited_subject || item.subject

  const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, signUnsubscribeToken(item.to_email, unsubscribeSecret))
  // The stored plain-text version no longer matches an edited HTML body, so drop it in that case.
  const { html: htmlBody, text: textBody } = appendComplianceFooter(
    { html: item.edited_body || item.html_body, text: item.edited_body ? null : item.text_body },
    buildComplianceFooter({ unsubscribeUrl, postalAddress })
  )

  try {
    const result = await sendEmail({
      to: item.to_email,
      subject,
      htmlBody,
      textBody: textBody || undefined,
      tag: 'prospecting-outreach',
      trackOpens: true,
      trackLinks: 'HtmlAndText',
      headers: buildUnsubscribeHeaders(unsubscribeUrl),
      // Set POSTMARK_OUTREACH_STREAM to a broadcast stream to keep cold email off the transactional stream.
      messageStream: process.env.POSTMARK_OUTREACH_STREAM || 'outbound',
    })

    // sendEmail reports failure in its result rather than throwing.
    if (!result.success) {
      console.error('[prospecting] Send failed:', result.error)
      await sql`UPDATE outreach_queue SET status = 'failed', updated_at = NOW() WHERE id = ${id}`
      return NextResponse.json({ error: result.error || 'Send failed' }, { status: 502 })
    }

    await sql`
      UPDATE outreach_queue
      SET status = 'sent', sent_at = NOW(), postmark_message_id = ${result.messageId || null}, reviewed_at = NOW(), updated_at = NOW()
      WHERE id = ${id}
    `

    // Enroll in drip-engine follow-up sequence
    // The email has already gone out, so a problem here must never fail the send, but it must be visible.
    try {
      const prospectRows = await sql`SELECT * FROM prospect_watchlist WHERE id = ${item.prospect_id}`
      const prospect = prospectRows[0]

      const drip = await enrollInDrip({
        baseUrl: process.env.DRIP_ENGINE_URL,
        apiKey: process.env.DRIP_ENGINE_API_KEY,
        body: {
          product: 'boxford-outbound',
          sequence: 'cold-outreach-follow-up',
          // Same canonical form the unsubscribe and bounce paths use when cancelling.
          email: normalizeEmail(item.to_email),
          name: item.to_name || prospect?.contact_name || '',
          metadata: {
            company_name: prospect?.company_name || '',
            audit_score: String(prospect?.audit_score || ''),
            trigger_type: item.trigger_summary || '',
            outreach_id: id,
          },
        },
      })

      if (drip.ok) {
        await sql`
          UPDATE outreach_queue
          SET drip_enrolled = true, drip_enrolled_at = NOW(), drip_sequence = 'cold-outreach-follow-up'
          WHERE id = ${id}
        `
      } else {
        console.error(`[prospecting] Follow-up enrollment failed for outreach ${id}: ${drip.reason}`)
      }
    } catch (err) {
      console.error('[prospecting] Drip enrollment failed:', err)
    }

    return NextResponse.json({ success: true, messageId: result.messageId })
  } catch (error) {
    console.error('POST /api/prospecting/outreach/[id]/send error:', error)
    await sql`UPDATE outreach_queue SET status = 'failed', updated_at = NOW() WHERE id = ${id}`
    return NextResponse.json({ error: 'Send failed' }, { status: 500 })
  }
}
