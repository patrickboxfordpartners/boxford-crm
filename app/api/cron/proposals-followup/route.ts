import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const stale = await sql`
    SELECT id, company_name, contact_name, contact_email, created_at, updated_at
    FROM proposals
    WHERE status = 'sent'
      AND first_viewed_at IS NULL
      AND updated_at < NOW() - INTERVAL '7 days'
    ORDER BY updated_at ASC`

  const viewed = await sql`
    SELECT id, company_name, contact_name, contact_email, first_viewed_at
    FROM proposals
    WHERE status = 'viewed'
      AND first_viewed_at < NOW() - INTERVAL '3 days'
    ORDER BY first_viewed_at ASC`

  if (stale.length === 0 && viewed.length === 0) {
    return NextResponse.json({ sent: false, reason: 'No stale proposals' })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const proposalRow = (p: any) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;vertical-align:top;">
        <a href="https://boxford-crm.vercel.app/proposals/${p.id}" style="font-size:13px;font-weight:600;color:#1d4ed8;text-decoration:none;">${p.company_name}</a>
        <span style="font-size:12px;color:#6b7280;"> · ${p.contact_name}${p.contact_email ? ` · ${p.contact_email}` : ''}</span>
        <div style="font-size:11px;color:#9ca3af;margin-top:2px;">${p.label} · ${p.date}</div>
      </td>
    </tr>`

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:32px;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table style="max-width:560px;background:#fff;border-radius:10px;border:1px solid #e5e7eb;overflow:hidden;" cellpadding="0" cellspacing="0">
  <tr><td style="background:#111827;padding:20px 28px;">
    <p style="margin:0;font-size:11px;color:#9ca3af;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Daily Proposal Digest</p>
    <p style="margin:4px 0 0;font-size:15px;font-weight:600;color:#fff;">${stale.length + viewed.length} proposal${stale.length + viewed.length !== 1 ? 's' : ''} need attention</p>
  </td></tr>
  <tr><td style="padding:24px 28px;">

    ${stale.length > 0 ? `
    <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.08em;">No Response · ${stale.length} sent 7+ days ago</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      ${stale.map(p => proposalRow({
        ...p,
        label: 'Sent, never opened',
        date: new Date(p.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      })).join('')}
    </table>` : ''}

    ${viewed.length > 0 ? `
    <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#d97706;text-transform:uppercase;letter-spacing:0.08em;">Viewed, No Deposit · ${viewed.length} opened 3+ days ago</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      ${viewed.map(p => proposalRow({
        ...p,
        label: 'Opened, no action',
        date: `Viewed ${new Date(p.first_viewed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
      })).join('')}
    </table>` : ''}

    <a href="https://boxford-crm.vercel.app" style="display:inline-block;padding:10px 20px;background:#111827;color:#fff;font-size:13px;font-weight:600;border-radius:7px;text-decoration:none;">Open CRM &rarr;</a>
  </td></tr>
</table>
</body>
</html>`

  await sendEmail({
    to: 'patrick@boxfordpartners.com',
    from: 'Boxford CRM <hello@boxfordpartners.com>',
    subject: `Proposal follow-up: ${stale.length + viewed.length} need attention`,
    tag: 'proposal-followup',
    htmlBody: html,
  })

  return NextResponse.json({ sent: true, stale: stale.length, viewed: viewed.length })
}
