import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ ok: true })
}

// Mercury signs webhooks with HMAC-SHA256. Signature is in X-Mercury-Signature.
// If MERCURY_WEBHOOK_SECRET is set, verify it. Otherwise log a warning and continue
// (useful during initial setup before the secret is configured).
async function verifySignature(secret: string, body: string, signature: string): Promise<boolean> {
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

export async function POST(request: Request) {
  const rawBody = await request.text()
  const secret = process.env.MERCURY_WEBHOOK_SECRET

  if (secret) {
    const sig = request.headers.get('X-Mercury-Signature') ?? ''
    const valid = await verifySignature(secret, rawBody, sig)
    if (!valid) {
      console.warn('[mercury-webhook] Signature mismatch')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  } else {
    console.warn('[mercury-webhook] MERCURY_WEBHOOK_SECRET not set — skipping signature check')
  }

  let body: { eventType?: string; data?: { object?: { id?: string; status?: string; amount?: number; invoiceNumber?: string } } } = {}
  if (rawBody) {
    try {
      body = JSON.parse(rawBody)
    } catch {
      // ignore malformed body — return 200 so Mercury doesn't retry
    }
  }

  const eventType = body?.eventType
  const obj = body?.data?.object

  if (!eventType || !obj?.id) {
    return NextResponse.json({ ok: true, note: 'no-op' })
  }

  const mercuryInvoiceId = obj.id

  const rows = await sql`
    SELECT id, contact_id, total_cents FROM invoices
    WHERE mercury_invoice_id = ${mercuryInvoiceId}
    LIMIT 1
  `

  if (!rows.length) {
    console.warn(`[mercury-webhook] No invoice found for mercury_invoice_id=${mercuryInvoiceId}`)
    return NextResponse.json({ ok: true, note: 'invoice-not-found' })
  }

  const inv = rows[0]

  if (eventType === 'invoice.paid' || obj.status === 'Paid') {
    await sql`
      UPDATE invoices SET
        status     = 'paid',
        paid_date  = CURRENT_DATE,
        updated_at = NOW()
      WHERE id = ${inv.id}
    `

    if (inv.contact_id) {
      const amount = obj.amount != null
        ? '$' + obj.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })
        : fmtCents(inv.total_cents as number)
      await sql`
        INSERT INTO activities (contact_id, type, description)
        VALUES (${inv.contact_id}, 'system', ${`Invoice paid via Mercury: ${obj.invoiceNumber ?? ''} (${amount})`})
      `
    }

    console.log(`[mercury-webhook] Invoice ${inv.id} marked paid`)
  } else if (eventType === 'invoice.cancelled' || obj.status === 'Cancelled') {
    await sql`
      UPDATE invoices SET status = 'cancelled', updated_at = NOW()
      WHERE id = ${inv.id}
    `
    console.log(`[mercury-webhook] Invoice ${inv.id} marked cancelled`)
  }

  return NextResponse.json({ ok: true })
}

function fmtCents(cents: number): string {
  return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })
}
