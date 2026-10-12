import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// Mercury verification ping (GET)
export async function GET() {
  return NextResponse.json({ ok: true })
}

// Mercury sends transaction.created / transaction.updated events.
// AR invoice payment status is not included in transaction payloads —
// we sync invoice status via the /api/cron/mercury-invoices polling job instead.
// This endpoint just acknowledges receipt so Mercury doesn't disable the webhook.
export async function POST(request: Request) {
  const rawBody = await request.text()
  const secret = process.env.MERCURY_WEBHOOK_SECRET

  if (!secret) {
    console.error('[mercury-webhook] MERCURY_WEBHOOK_SECRET not configured')
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 })
  }

  const sig = request.headers.get('X-Mercury-Signature') ?? ''
  const valid = await verifySignature(secret, rawBody, sig)
  if (!valid) {
    console.warn('[mercury-webhook] Signature mismatch')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return NextResponse.json({ ok: true })
}

async function verifySignature(secret: string, body: string, signature: string): Promise<boolean> {
  if (!signature) return false
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  const expected = 'sha256=' + Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
  return expected === signature
}
