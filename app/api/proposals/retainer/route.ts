import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import Stripe from 'stripe'

export const dynamic = 'force-dynamic'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-03-25.dahlia',
})

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { proposalId, monthlyAmount } = await request.json()
    if (!proposalId || !monthlyAmount) {
      return NextResponse.json({ error: 'proposalId and monthlyAmount required' }, { status: 400 })
    }

    const amountCents = Math.round(parseFloat(monthlyAmount) * 100)
    if (amountCents < 100) {
      return NextResponse.json({ error: 'Monthly amount too small' }, { status: 422 })
    }

    const rows = await sql`SELECT * FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })

    const row = rows[0]
    const tierName = row.selected_tier_name || 'Engagement'
    const origin = request.headers.get('origin') || 'https://boxford-crm.vercel.app'

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          unit_amount: amountCents,
          recurring: { interval: 'month' },
          product_data: {
            name: `${tierName} — Monthly Retainer`,
            description: `Monthly retainer for ${row.company_name} — Boxford Partners`,
          },
        },
        quantity: 1,
      }],
      metadata: {
        proposal_id: proposalId,
        payment_type: 'retainer',
        company_name: row.company_name,
        contact_name: row.contact_name,
      },
      customer_email: row.contact_email || undefined,
      success_url: `${origin}/proposals/${proposalId}?retainer=success`,
      cancel_url: `${origin}/proposals/${proposalId}?retainer=cancelled`,
    })

    // Store monthly amount optimistically
    await sql`
      UPDATE proposals SET
        retainer_amount_cents = ${amountCents},
        updated_at = NOW()
      WHERE id = ${proposalId}`

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('POST /api/proposals/retainer error:', error)
    return NextResponse.json({ error: 'Failed to create retainer checkout' }, { status: 500 })
  }
}
