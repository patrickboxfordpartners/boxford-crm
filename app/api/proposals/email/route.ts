import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { sendEmail, buildProposalEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { proposalId, customMessage } = await request.json()
    if (!proposalId) return NextResponse.json({ error: 'proposalId required' }, { status: 400 })

    const rows = await sql`SELECT * FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })

    const proposal = rows[0]
    if (!proposal.contact_email) {
      return NextResponse.json({ error: 'No email address on file for this contact' }, { status: 422 })
    }

    const trackingUrl = `https://boxford-crm.vercel.app/api/proposals/view/${proposalId}`
    const proposalUrl = `https://boxford-crm.vercel.app/proposals/${proposalId}`

    const { html, text } = buildProposalEmail(
      proposal.company_name,
      proposal.contact_name,
      trackingUrl,
      customMessage
    )

    const emailResult = await sendEmail({
      to: proposal.contact_email,
      subject: `Your Proposal from Boxford Partners — ${proposal.company_name}`,
      htmlBody: html,
      textBody: text,
      tag: 'proposal',
      trackOpens: true,
      trackLinks: 'HtmlAndText',
    })

    if (!emailResult.success) {
      return NextResponse.json({ error: emailResult.error || 'Failed to send email' }, { status: 500 })
    }

    // Mark proposal as sent if still draft, log activity
    await sql`
      UPDATE proposals SET status = 'sent', updated_at = NOW()
      WHERE id = ${proposalId} AND status = 'draft'`

    if (proposal.contact_id) {
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        VALUES (${proposal.contact_id}, 'email', ${'Proposal emailed to ' + proposal.contact_email}, NOW())`
      await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${proposal.contact_id}`
    }

    // Schedule follow-up sequence: day 3, 7, 14
    await sql`DELETE FROM sequences WHERE proposal_id = ${proposalId} AND sent_at IS NULL`
    const steps = [
      { step: 1, days: 3 },
      { step: 2, days: 7 },
      { step: 3, days: 14 },
    ]
    for (const s of steps) {
      const scheduledAt = new Date(Date.now() + s.days * 86400 * 1000).toISOString()
      await sql`
        INSERT INTO sequences (proposal_id, contact_email, contact_name, company_name, step, scheduled_at)
        VALUES (${proposalId}, ${proposal.contact_email}, ${proposal.contact_name}, ${proposal.company_name}, ${s.step}, ${scheduledAt})`
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('POST /api/proposals/email error:', error)
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 })
  }
}
