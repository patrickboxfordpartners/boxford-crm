import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

function parsePriceCents(priceStr: string | null | undefined): number {
  if (!priceStr) return 0
  const m = priceStr.match(/\$([0-9,]+)/)
  if (!m) return 0
  return parseInt(m[1].replace(/,/g, ''), 10) * 100
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const proposals = await sql`
    SELECT
      status,
      deposit_amount_cents,
      selected_tier_price,
      retainer_amount_cents,
      stripe_subscription_id
    FROM proposals
    WHERE contact_id = ${id}
  ` as Array<{
    status: string
    deposit_amount_cents: number | null
    selected_tier_price: string | null
    retainer_amount_cents: number | null
    stripe_subscription_id: string | null
  }>

  const invoices = await sql`
    SELECT status, total_cents
    FROM invoices
    WHERE contact_id = ${id}
  ` as Array<{ status: string; total_cents: number }>

  const accepted = proposals.filter(p => p.status === 'accepted')

  const total_contract_value_cents = accepted.reduce(
    (sum, p) => sum + parsePriceCents(p.selected_tier_price), 0
  )
  const total_collected_cents = accepted.reduce(
    (sum, p) => sum + (p.deposit_amount_cents ?? 0), 0
  )
  const balance_owed_cents = Math.max(0, total_contract_value_cents - total_collected_cents)

  const retainerProposal = accepted.find(p => p.stripe_subscription_id)
  const active_retainer = !!retainerProposal
  const retainer_amount_cents = retainerProposal?.retainer_amount_cents ?? null

  const invoice_total_cents = invoices.reduce((sum, i) => sum + (i.total_cents ?? 0), 0)
  const invoice_paid_cents = invoices
    .filter(i => i.status === 'paid')
    .reduce((sum, i) => sum + (i.total_cents ?? 0), 0)

  return NextResponse.json({
    total_contract_value_cents,
    total_collected_cents,
    balance_owed_cents,
    active_retainer,
    retainer_amount_cents,
    proposal_count: proposals.length,
    accepted_count: accepted.length,
    invoice_total_cents,
    invoice_paid_cents,
  })
}
