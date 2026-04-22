import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'

export const dynamic = 'force-dynamic'

const ses = new SESv2Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
})

const FROM = 'Patrick Mitchell <hello@boxfordpartners.com>'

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
    const greeting = customMessage
      ? `<p style="color:#374151;line-height:1.6;">${customMessage.replace(/\n/g, '<br>')}</p>`
      : ''

    const html = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 20px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb;overflow:hidden;">
        <!-- Header -->
        <tr>
          <td style="background:#1e40af;padding:28px 36px;">
            <p style="margin:0;font-size:13px;font-weight:600;color:#93c5fd;letter-spacing:0.08em;text-transform:uppercase;">Boxford Partners</p>
            <p style="margin:4px 0 0;font-size:11px;color:#bfdbfe;">Technology Consulting &amp; Digital Transformation</p>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:36px;">
            <p style="margin:0 0 16px;font-size:15px;color:#111827;">Hi ${proposal.contact_name},</p>
            ${greeting}
            <p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.6;">
              I've prepared a proposal for <strong>${proposal.company_name}</strong> outlining how we can work together. You can review it at the link below — it includes a full assessment, proposed approach, and investment options.
            </p>
            <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
              <tr>
                <td style="background:#1e40af;border-radius:8px;">
                  <a href="${trackingUrl}" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">
                    View Your Proposal &rarr;
                  </a>
                </td>
              </tr>
            </table>
            <p style="margin:0;font-size:13px;color:#6b7280;">
              If you have any questions before reviewing, reply to this email or reach out directly. Looking forward to it.
            </p>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="padding:20px 36px;border-top:1px solid #f3f4f6;">
            <p style="margin:0;font-size:12px;color:#9ca3af;">
              Patrick Mitchell &bull; Boxford Partners &bull; <a href="mailto:hello@boxfordpartners.com" style="color:#6b7280;">hello@boxfordpartners.com</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

    const plain = `Hi ${proposal.contact_name},\n\n${customMessage ? customMessage + '\n\n' : ''}I've prepared a proposal for ${proposal.company_name}. Review it here:\n\n${trackingUrl}\n\nLooking forward to connecting.\n\nPatrick Mitchell\nBoxford Partners\nhello@boxfordpartners.com`

    await ses.send(new SendEmailCommand({
      FromEmailAddress: FROM,
      Destination: { ToAddresses: [proposal.contact_email] },
      Content: {
        Simple: {
          Subject: { Data: `Proposal for ${proposal.company_name} — Boxford Partners` },
          Body: {
            Html: { Data: html },
            Text: { Data: plain },
          },
        },
      },
    }))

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
