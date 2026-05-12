import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const pendingCount = await sql`SELECT COUNT(*) as count FROM outreach_queue WHERE status = 'pending'`
    const pending = parseInt(pendingCount[0].count)

    const engagements = await sql`
      SELECT oe.*, pw.company_name, pw.contact_name
      FROM outreach_engagement oe
      JOIN prospect_watchlist pw ON pw.id = oe.prospect_id
      WHERE oe.notified = false
      ORDER BY oe.created_at DESC
      LIMIT 20
    `

    if (pending === 0 && engagements.length === 0) {
      return NextResponse.json({ ok: true, notified: false, reason: 'Nothing to report' })
    }

    const opens = engagements.filter(e => e.event_type === 'open')
    const clicks = engagements.filter(e => e.event_type === 'click')
    const replies = engagements.filter(e => e.event_type === 'reply')

    const lines: string[] = []
    if (pending > 0) lines.push(`<strong>${pending} outreach item${pending > 1 ? 's' : ''} pending your review</strong>`)
    if (opens.length > 0) lines.push(`${opens.length} prospect${opens.length > 1 ? 's' : ''} opened your email`)
    if (clicks.length > 0) lines.push(`${clicks.length} link click${clicks.length > 1 ? 's' : ''}`)
    if (replies.length > 0) lines.push(`<strong style="color:#16a34a;">${replies.length} reply${replies.length > 1 ? 'ies' : ''} received!</strong>`)

    const detailLines = engagements.slice(0, 5).map(e =>
      `<li>${e.company_name} (${e.contact_name || 'Unknown'}) — ${e.event_type}</li>`
    )

    const html = `<div style="font-family:system-ui,sans-serif;max-width:500px;padding:20px;">
      <h2 style="font-size:16px;margin:0 0 12px;">Prospecting Update</h2>
      <ul style="list-style:none;padding:0;margin:0 0 16px;">${lines.map(l => `<li style="margin:6px 0;">${l}</li>`).join('')}</ul>
      ${detailLines.length > 0 ? `<p style="font-size:13px;color:#6b7280;margin:0 0 8px;">Recent activity:</p><ul style="font-size:13px;color:#374151;">${detailLines.join('')}</ul>` : ''}
      <a href="https://boxford-crm.vercel.app" style="display:inline-block;margin-top:16px;padding:10px 20px;background:#111827;color:white;border-radius:6px;text-decoration:none;font-size:13px;font-weight:600;">Open CRM</a>
    </div>`

    await sendEmail({
      to: 'patrick@boxfordpartners.com',
      subject: `[Prospecting] ${pending > 0 ? `${pending} pending` : ''}${replies.length > 0 ? ` | ${replies.length} replies` : ''}${opens.length > 0 ? ` | ${opens.length} opens` : ''}`,
      htmlBody: html,
      tag: 'prospecting-notify',
      trackOpens: false,
    })

    if (engagements.length > 0) {
      const ids = engagements.map(e => e.id)
      await sql`UPDATE outreach_engagement SET notified = true, notified_at = NOW() WHERE id = ANY(${ids})`
    }

    return NextResponse.json({ ok: true, notified: true, pending, engagements: engagements.length })
  } catch (error) {
    console.error('[cron/prospecting-notify] error:', error)
    return NextResponse.json({ error: 'Notification failed' }, { status: 500 })
  }
}
