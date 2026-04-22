import { NextRequest, NextResponse } from 'next/server'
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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const proposalUrl = `/proposals/${id}`

  try {
    const rows = await sql`SELECT id, status, company_name, contact_name, first_viewed_at FROM proposals WHERE id = ${id}`
    if (rows.length === 0) {
      return NextResponse.redirect(new URL(proposalUrl, 'https://boxford-crm.vercel.app'))
    }

    const proposal = rows[0]

    // Only act on first view when status is 'sent'
    if (proposal.status === 'sent' && !proposal.first_viewed_at) {
      await sql`
        UPDATE proposals SET
          status = 'viewed',
          first_viewed_at = NOW(),
          updated_at = NOW()
        WHERE id = ${id}`

      // Notify Patrick (fire-and-forget)
      ses.send(new SendEmailCommand({
        FromEmailAddress: 'Boxford CRM <hello@boxfordpartners.com>',
        Destination: { ToAddresses: ['patrick@boxfordpartners.com'] },
        Content: {
          Simple: {
            Subject: { Data: `${proposal.company_name} just opened your proposal` },
            Body: {
              Html: {
                Data: `<!DOCTYPE html>
<html>
<body style="margin:0;padding:32px;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table style="max-width:480px;background:#fff;border-radius:10px;border:1px solid #e5e7eb;overflow:hidden;" cellpadding="0" cellspacing="0">
    <tr><td style="background:#111827;padding:20px 28px;">
      <p style="margin:0;font-size:11px;color:#9ca3af;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Proposal Opened</p>
    </td></tr>
    <tr><td style="padding:24px 28px;">
      <p style="margin:0 0 8px;font-size:17px;font-weight:600;color:#111827;">${proposal.company_name} just opened your proposal</p>
      <p style="margin:0 0 20px;font-size:14px;color:#6b7280;">${proposal.contact_name} clicked through — now's a good time to follow up.</p>
      <a href="https://boxford-crm.vercel.app/proposals/${id}" style="display:inline-block;padding:11px 22px;background:#111827;color:#fff;font-size:14px;font-weight:600;border-radius:7px;text-decoration:none;">View Proposal &rarr;</a>
    </td></tr>
  </table>
</body>
</html>`,
              },
              Text: { Data: `${proposal.company_name} (${proposal.contact_name}) just opened your proposal.\n\nhttps://boxford-crm.vercel.app/proposals/${id}` },
            },
          },
        },
      })).catch(err => console.error('[view-track] notification failed:', err))
    }
  } catch (err) {
    console.error('[view-track] error:', err)
  }

  // Always redirect to the proposal
  return NextResponse.redirect(new URL(proposalUrl, 'https://boxford-crm.vercel.app'))
}
