import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

const POSTMARK_API_KEY = process.env.POSTMARK_API_KEY
const FROM_PHONE = process.env.POSTMARK_SMS_FROM_PHONE // e.g., "+16035551234"

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!POSTMARK_API_KEY) {
    return NextResponse.json({ error: 'POSTMARK_API_KEY not configured' }, { status: 500 })
  }

  if (!FROM_PHONE) {
    return NextResponse.json({ error: 'POSTMARK_SMS_FROM_PHONE not configured' }, { status: 500 })
  }

  try {
    const { proposalId, phoneNumber, customMessage } = await request.json()
    if (!proposalId) return NextResponse.json({ error: 'proposalId required' }, { status: 400 })
    if (!phoneNumber) return NextResponse.json({ error: 'phoneNumber required' }, { status: 400 })

    const rows = await sql`SELECT * FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })

    const proposal = rows[0]
    const proposalUrl = `https://boxford-crm.vercel.app/proposals/${proposalId}`

    // Generate tracking URL that updates proposal status on first view
    const trackingUrl = `https://boxford-crm.vercel.app/api/proposals/view/${proposalId}`

    const message = customMessage
      ? `${customMessage}\n\nView your proposal: ${trackingUrl}\n\n- Patrick Mitchell, Boxford Partners`
      : `Hi ${proposal.contact_name}, I've prepared a proposal for ${proposal.company_name}. View it here: ${trackingUrl}\n\n- Patrick Mitchell, Boxford Partners`

    // Postmark SMS API
    // Endpoint: https://api.postmarkapp.com/messages/outbound-messages (with MessageStream: "sms")
    // Note: Postmark SMS requires explicit account setup and phone number provisioning
    const res = await fetch('https://api.postmarkapp.com/messages/outbound-messages', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': POSTMARK_API_KEY,
      },
      body: JSON.stringify({
        From: FROM_PHONE,
        To: phoneNumber,
        MessageStream: 'sms',
        TextBody: message,
      }),
    })

    if (!res.ok) {
      const errorText = await res.text()
      console.error('Postmark SMS error:', errorText)

      // Check if SMS is not enabled or supported
      if (res.status === 404 || res.status === 405) {
        return NextResponse.json({
          error: 'SMS not enabled on Postmark account. Contact Postmark support to enable SMS capabilities.'
        }, { status: 422 })
      }

      return NextResponse.json({
        error: `Failed to send SMS: ${errorText}`
      }, { status: res.status })
    }

    const result = await res.json()

    // Mark proposal as sent if still draft, log activity
    await sql`
      UPDATE proposals SET status = 'sent', updated_at = NOW()
      WHERE id = ${proposalId} AND status = 'draft'`

    if (proposal.contact_id) {
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        VALUES (${proposal.contact_id}, 'sms', ${'Proposal sent via SMS to ' + phoneNumber}, NOW())`
      await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${proposal.contact_id}`
    }

    return NextResponse.json({
      success: true,
      messageId: result.MessageID || result.Id,
      message: 'SMS sent successfully'
    })
  } catch (error) {
    console.error('POST /api/proposals/sms error:', error)
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Failed to send SMS'
    }, { status: 500 })
  }
}
