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

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const today = new Date().toISOString().split('T')[0]

  const overdue = await sql`
    SELECT t.*, c.name AS contact_name
    FROM tasks t
    LEFT JOIN contacts c ON c.id = t.linked_contact_id
    WHERE t.completed = false AND t.due_date < ${today}
    ORDER BY t.due_date ASC`

  const dueToday = await sql`
    SELECT t.*, c.name AS contact_name
    FROM tasks t
    LEFT JOIN contacts c ON c.id = t.linked_contact_id
    WHERE t.completed = false AND t.due_date = ${today}
    ORDER BY t.workspace ASC`

  if (overdue.length === 0 && dueToday.length === 0) {
    return NextResponse.json({ sent: false, reason: 'No tasks due' })
  }

  const taskRow = (t: any, label: string) => `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;vertical-align:top;">
        <div style="font-size:13px;font-weight:600;color:#111827;">${t.description}</div>
        <div style="font-size:11px;color:#9ca3af;margin-top:2px;">
          ${t.workspace || 'No workspace'} · Due ${new Date(t.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          ${t.contact_name ? ` · ${t.contact_name}` : ''}
        </div>
      </td>
    </tr>`

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:32px;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table style="max-width:560px;background:#fff;border-radius:10px;border:1px solid #e5e7eb;" cellpadding="0" cellspacing="0">
  <tr><td style="background:#111827;padding:20px 28px;">
    <p style="margin:0;font-size:11px;color:#9ca3af;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Daily Task Digest</p>
    <p style="margin:4px 0 0;font-size:15px;font-weight:600;color:#fff;">
      ${overdue.length + dueToday.length} task${overdue.length + dueToday.length !== 1 ? 's' : ''} need attention
    </p>
  </td></tr>
  <tr><td style="padding:24px 28px;">
    ${overdue.length > 0 ? `
    <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.08em;">
      Overdue · ${overdue.length}
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      ${overdue.map((t: any) => taskRow(t, 'overdue')).join('')}
    </table>` : ''}

    ${dueToday.length > 0 ? `
    <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#d97706;text-transform:uppercase;letter-spacing:0.08em;">
      Due Today · ${dueToday.length}
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      ${dueToday.map((t: any) => taskRow(t, 'today')).join('')}
    </table>` : ''}

    <a href="https://boxford-crm.vercel.app" style="display:inline-block;padding:10px 20px;background:#111827;color:#fff;font-size:13px;font-weight:600;border-radius:7px;text-decoration:none;">
      Open CRM &rarr;
    </a>
  </td></tr>
</table>
</body>
</html>`

  await ses.send(new SendEmailCommand({
    FromEmailAddress: 'Boxford CRM <hello@boxfordpartners.com>',
    Destination: { ToAddresses: ['patrick@boxfordpartners.com'] },
    Content: {
      Simple: {
        Subject: { Data: `Tasks: ${overdue.length} overdue, ${dueToday.length} due today` },
        Body: { Html: { Data: html } },
      },
    },
  }))

  return NextResponse.json({ sent: true, overdue: overdue.length, dueToday: dueToday.length })
}
