import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { parsePriceCents } from '@/lib/money'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const proposals = await sql`
    SELECT
      status,
      deposit_amount_cents,
      selected_tier_price,
      retainer_amount_cents,
      stripe_subscription_id
    FROM proposals
    WHERE status != 'declined'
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
    WHERE created_at > NOW() - INTERVAL '90 days'
  ` as Array<{ status: string; total_cents: number }>

  const accepted = proposals.filter(p => p.status === 'accepted')

  const total_pipeline_value_cents = proposals.reduce(
    (sum, p) => sum + parsePriceCents(p.selected_tier_price), 0
  )
  const total_collected_cents = accepted.reduce(
    (sum, p) => sum + (p.deposit_amount_cents ?? 0), 0
  )
  const accepted_contract_value = accepted.reduce(
    (sum, p) => sum + parsePriceCents(p.selected_tier_price), 0
  )
  const total_outstanding_cents = Math.max(0, accepted_contract_value - total_collected_cents)

  const activeRetainers = accepted.filter(p => p.stripe_subscription_id)
  const active_retainer_count = activeRetainers.length
  const monthly_retainer_cents = activeRetainers.reduce(
    (sum, p) => sum + (p.retainer_amount_cents ?? 0), 0
  )

  const invoices_outstanding_cents = invoices
    .filter(i => i.status === 'sent' || i.status === 'overdue')
    .reduce((sum, i) => sum + (i.total_cents ?? 0), 0)

  const invoices_paid_cents = invoices
    .filter(i => i.status === 'paid')
    .reduce((sum, i) => sum + (i.total_cents ?? 0), 0)

  // Stripe data
  const stripePayments = await sql`
    SELECT type, status, amount_cents
    FROM stripe_payments
  ` as Array<{ type: string; status: string; amount_cents: number }>

  const stripe_collected_cents = stripePayments
    .filter(p => p.type === 'charge' && p.status === 'succeeded')
    .reduce((sum, p) => sum + p.amount_cents, 0)

  const stripe_refunded_cents = Math.abs(
    stripePayments
      .filter(p => p.type === 'refund')
      .reduce((sum, p) => sum + p.amount_cents, 0)
  )

  const stripeSubscriptions = await sql`
    SELECT amount_cents, status
    FROM stripe_subscriptions
    WHERE status = 'active'
  ` as Array<{ amount_cents: number; status: string }>

  const stripe_mrr_cents = stripeSubscriptions.reduce((sum, s) => sum + s.amount_cents, 0)

  const lastSyncedRow = await sql`
    SELECT MAX(synced_at) as last_synced_at
    FROM stripe_payments
  ` as Array<{ last_synced_at: string | null }>

  const last_synced_at = lastSyncedRow[0]?.last_synced_at || null

  return NextResponse.json({
    total_pipeline_value_cents,
    total_collected_cents,
    total_outstanding_cents,
    active_retainer_count,
    monthly_retainer_cents,
    proposals_accepted: accepted.length,
    proposals_total: proposals.length,
    invoices_outstanding_cents,
    invoices_paid_cents,
    stripe_collected_cents,
    stripe_refunded_cents,
    stripe_mrr_cents,
    last_synced_at,
  })
}
