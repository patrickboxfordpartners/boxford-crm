import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { verifyUnsubscribeToken } from '@/lib/prospecting/compliance'
import { suppressEmail } from '@/lib/prospecting/suppression'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

type Outcome = 'ok' | 'invalid' | 'unconfigured' | 'error'

async function processUnsubscribe(token: string | null, source: 'post'): Promise<Outcome> {
  const secret = process.env.UNSUBSCRIBE_SECRET
  if (!secret) return 'unconfigured'
  if (!token) return 'invalid'

  const email = verifyUnsubscribeToken(token, secret)
  if (!email) return 'invalid'

  // The suppression record is what matters legally, so it comes first and must succeed.
  try {
    await suppressEmail(email, 'unsubscribed', source)
  } catch (error) {
    console.error('[unsubscribe] failed to record suppression:', error)
    return 'error'
  }

  // Everything below is best effort: the address is already suppressed.
  try {
    await sql`
      UPDATE prospect_watchlist
      SET status = 'disqualified', updated_at = NOW()
      WHERE lower(contact_email) = ${email} AND status <> 'converted'
    `
  } catch (error) {
    console.error('[unsubscribe] failed to update prospects:', error)
  }

  const dripUrl = process.env.DRIP_ENGINE_URL
  const dripKey = process.env.DRIP_ENGINE_API_KEY
  if (dripUrl && dripKey) {
    try {
      await fetch(`${dripUrl}/api/drip/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dripKey}` },
        body: JSON.stringify({ product: 'boxford-outbound', sequence: 'cold-outreach-follow-up', email }),
        signal: AbortSignal.timeout(5000),
      })
    } catch (error) {
      console.error('[unsubscribe] failed to cancel drip sequence:', error)
    }
  }

  return 'ok'
}

function htmlPage(heading: string, message: string, status: number): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${heading}</title>
</head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f9fafb;color:#111827;">
  <main style="max-width:480px;margin:15vh auto;padding:0 24px;text-align:center;">
    <h1 style="font-size:22px;font-weight:600;margin:0 0 12px;">${heading}</h1>
    <p style="font-size:15px;line-height:1.6;color:#4b5563;margin:0;">${message}</p>
  </main>
</body>
</html>`
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    },
  })
}

const FAILURE_PAGES: Record<Exclude<Outcome, 'ok'>, [string, string, number]> = {
  invalid: ['This link is not valid', 'The unsubscribe link looks incomplete or damaged. Reply to the email and ask to be removed, and it will be done.', 400],
  unconfigured: ['Something went wrong', 'We could not process this right now. Reply to the email and ask to be removed, and it will be done.', 500],
  error: ['Something went wrong', 'We could not process this right now. Reply to the email and ask to be removed, and it will be done.', 500],
}

// Link click. Public by design: opting out must not require a login. A GET only asks for confirmation
// and changes nothing, because mail scanners and link previews fetch links without anyone clicking.
export async function GET(request: NextRequest) {
  const token = new URL(request.url).searchParams.get('t')
  const secret = process.env.UNSUBSCRIBE_SECRET

  if (!secret) {
    const [heading, message, status] = FAILURE_PAGES.unconfigured
    return htmlPage(heading, message, status)
  }
  if (!token || !verifyUnsubscribeToken(token, secret)) {
    const [heading, message, status] = FAILURE_PAGES.invalid
    return htmlPage(heading, message, status)
  }

  return htmlPage(
    'Unsubscribe from these emails?',
    `Press the button to stop receiving email from us.
    <form method="post" action="/api/unsubscribe?t=${encodeURIComponent(token)}" style="margin-top:20px;">
      <button type="submit" style="padding:10px 20px;font-size:15px;border:0;border-radius:6px;background:#111827;color:#fff;cursor:pointer;">Unsubscribe</button>
    </form>`,
    200
  )
}

// Handles both the RFC 8058 one-click request from mail clients (which read the List-Unsubscribe-Post
// header) and the confirmation form above. Browsers get a page; mail clients and other services
// (such as drip-engine forwarding an opt-out) get JSON.
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`unsubscribe:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const token = new URL(request.url).searchParams.get('t')
  const outcome = await processUnsubscribe(token, 'post')
  const wantsHtml = (request.headers.get('accept') ?? '').includes('text/html')

  if (outcome === 'ok') {
    return wantsHtml
      ? htmlPage('You have been unsubscribed', 'You will not receive any more email from us. If this was a mistake, just reply to any earlier message.', 200)
      : NextResponse.json({ ok: true })
  }
  if (wantsHtml) {
    const [heading, message, status] = FAILURE_PAGES[outcome]
    return htmlPage(heading, message, status)
  }
  return NextResponse.json({ error: outcome }, { status: outcome === 'invalid' ? 400 : 500 })
}
