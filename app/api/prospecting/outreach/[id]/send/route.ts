import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'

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

  const subject = item.edited_subject || item.subject
  const htmlBody = item.edited_body || item.html_body

  try {
    const result = await sendEmail({
      to: item.to_email,
      subject,
      htmlBody,
      tag: 'prospecting-outreach',
      trackOpens: true,
      trackLinks: 'HtmlAndText',
    })

    await sql`
      UPDATE outreach_queue
      SET status = 'sent', sent_at = NOW(), postmark_message_id = ${result.messageId || null}, reviewed_at = NOW(), updated_at = NOW()
      WHERE id = ${id}
    `

    // Enroll in drip-engine follow-up sequence
    const dripUrl = process.env.DRIP_ENGINE_URL
    const dripKey = process.env.DRIP_ENGINE_API_KEY
    if (dripUrl && dripKey) {
      try {
        const prospectRows = await sql`SELECT * FROM prospect_watchlist WHERE id = ${item.prospect_id}`
        const prospect = prospectRows[0]

        const dripRes = await fetch(`${dripUrl}/api/drip/enqueue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${dripKey}` },
          body: JSON.stringify({
            product: 'boxford-outbound',
            sequence: 'cold-outreach-follow-up',
            email: item.to_email,
            name: item.to_name || prospect?.contact_name || '',
            metadata: {
              company_name: prospect?.company_name || '',
              audit_score: String(prospect?.audit_score || ''),
              trigger_type: item.trigger_summary || '',
              outreach_id: id,
            },
          }),
        })

        if (dripRes.ok) {
          await sql`
            UPDATE outreach_queue
            SET drip_enrolled = true, drip_enrolled_at = NOW(), drip_sequence = 'cold-outreach-follow-up'
            WHERE id = ${id}
          `
        }
      } catch (err) {
        console.error('[prospecting] Drip enrollment failed:', err)
      }
    }

    return NextResponse.json({ success: true, messageId: result.messageId })
  } catch (error) {
    console.error('POST /api/prospecting/outreach/[id]/send error:', error)
    await sql`UPDATE outreach_queue SET status = 'failed', updated_at = NOW() WHERE id = ${id}`
    return NextResponse.json({ error: 'Send failed' }, { status: 500 })
  }
}
