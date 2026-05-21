import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { inngest } from '@/lib/inngest'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Find all sent invoices past their due date
  const overdue = await sql`
    SELECT id, contact_id, invoice_number, title, total_cents, due_date
    FROM invoices
    WHERE status = 'sent'
      AND due_date < CURRENT_DATE
      AND contact_id IS NOT NULL
  `

  if (overdue.length === 0) {
    return NextResponse.json({ ok: true, processed: 0 })
  }

  await inngest.send(
    overdue.map(inv => ({
      name: 'invoice/overdue' as const,
      data: {
        invoiceId: inv.id as string,
        contactId: inv.contact_id as string,
        invoiceNumber: inv.invoice_number as string,
        title: inv.title as string,
        totalCents: inv.total_cents as number,
        dueDate: inv.due_date as string,
      },
    }))
  )

  return NextResponse.json({ ok: true, processed: overdue.length })
}
