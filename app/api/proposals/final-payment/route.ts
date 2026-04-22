import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import Stripe from 'stripe'

export const dynamic = 'force-dynamic'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-03-25.dahlia',
})

export async function POST(request: NextRequest) {
  try {
    const { proposalId } = await request.json()
    if (!proposalId) return NextResponse.json({ error: 'proposalId required' }, { status: 400 })

    const rows = await sql`SELECT * FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })

    const row = rows[0]

    if (!row.deposit_amount_cents) {
      return NextResponse.json({ error: 'No deposit on record for this proposal' }, { status: 422 })
    }

    // Final payment = same as deposit (50/50 split)
    const finalAmountCents = row.deposit_amount_cents
    const totalCents = row.deposit_amount_cents * 2
    const totalFormatted = `$${(totalCents / 100).toLocaleString()}`
    const tierName = row.selected_tier_name || 'Engagement'

    const origin = request.headers.get('origin') || 'https://boxford-crm.vercel.app'

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          unit_amount: finalAmountCents,
          product_data: {
            name: `${tierName} — Final Payment`,
            description: `Final 50% payment for ${row.company_name} — ${tierName} engagement. Total project: ${totalFormatted}`,
          },
        },
        quantity: 1,
      }],
      metadata: {
        proposal_id: proposalId,
        payment_type: 'final',
        tier_name: tierName,
        tier_price: row.selected_tier_price || '',
        company_name: row.company_name,
        contact_name: row.contact_name,
        contact_email: row.contact_email || '',
      },
      customer_email: row.contact_email || undefined,
      success_url: `${origin}/proposals/${proposalId}?final=success`,
      cancel_url: `${origin}/proposals/${proposalId}?final=cancelled`,
    })

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('POST /api/proposals/final-payment error:', error)
    return NextResponse.json({ error: 'Failed to create final payment checkout' }, { status: 500 })
  }
}
