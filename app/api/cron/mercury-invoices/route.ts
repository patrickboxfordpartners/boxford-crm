import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  return handler(request)
}

export async function POST(request: NextRequest) {
  return handler(request)
}

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const expectedAuth = `Bearer ${process.env.CRON_SECRET}`
  if (authHeader !== expectedAuth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const apiKey = process.env.MERCURY_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'MERCURY_API_KEY not set' }, { status: 500 })

  // Fetch all invoices that are sent/viewed but not yet paid
  const localInvoices = await sql`
    SELECT id, mercury_invoice_id, contact_id, invoice_number, total_cents
    FROM invoices
    WHERE mercury_invoice_id IS NOT NULL
      AND status IN ('sent', 'viewed')
  `

  if (!localInvoices.length) {
    return NextResponse.json({ ok: true, synced: 0 })
  }

  // Fetch status from Mercury for each invoice
  let paid = 0
  let cancelled = 0

  for (const inv of localInvoices) {
    try {
      const res = await fetch(
        `https://api.mercury.com/api/v1/ar/invoices/${inv.mercury_invoice_id as string}`,
        { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } }
      )
      if (!res.ok) continue

      const data = await res.json() as { status: string; amount?: number }

      if (data.status === 'Paid') {
        await sql`
          UPDATE invoices SET
            status     = 'paid',
            paid_date  = CURRENT_DATE,
            updated_at = NOW()
          WHERE id = ${inv.id}
        `
        if (inv.contact_id) {
          await sql`
            INSERT INTO activities (contact_id, type, description)
            VALUES (
              ${inv.contact_id}, 'system',
              ${`Invoice paid via Mercury: ${inv.invoice_number} ($${((data.amount ?? (inv.total_cents as number) / 100)).toLocaleString('en-US', { minimumFractionDigits: 2 })})`}
            )
          `
        }
        paid++
      } else if (data.status === 'Cancelled') {
        await sql`
          UPDATE invoices SET status = 'cancelled', updated_at = NOW()
          WHERE id = ${inv.id}
        `
        cancelled++
      }
    } catch (err) {
      console.error(`[mercury-invoices-cron] Error syncing invoice ${inv.mercury_invoice_id as string}:`, err)
    }
  }

  console.log(`[mercury-invoices-cron] Synced: ${paid} paid, ${cancelled} cancelled`)
  return NextResponse.json({ ok: true, synced: localInvoices.length, paid, cancelled })
}
