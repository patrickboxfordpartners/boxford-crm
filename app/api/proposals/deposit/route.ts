import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import Stripe from 'stripe'

export const dynamic = 'force-dynamic'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-03-25.dahlia',
})

export async function POST(request: NextRequest) {
  try {
    const { proposalId, tierIndex } = await request.json()

    if (!proposalId || tierIndex == null) {
      return NextResponse.json({ error: 'proposalId and tierIndex required' }, { status: 400 })
    }

    // Fetch proposal
    const rows = await sql`SELECT * FROM proposals WHERE id = ${proposalId}`
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })
    }

    const row = rows[0]
    const proposalData = typeof row.proposal_data === 'string'
      ? JSON.parse(row.proposal_data)
      : row.proposal_data

    const tier = proposalData.pricing?.[tierIndex]
    if (!tier) {
      return NextResponse.json({ error: 'Invalid tier' }, { status: 400 })
    }

    // Parse dollar amount from tier price string
    // Handles: "$5,000", "$5,000 - $8,000" (uses first number), "$3,250 (F&F: $2,113)" (uses last number for F&F)
    const priceStr = tier.price || ''
    // If F&F price exists, use that; otherwise use first price found
    const ffMatch = priceStr.match(/F&F:\s*\$([0-9,]+)/)
    const regularMatch = priceStr.match(/\$([0-9,]+)/)
    const priceMatch = ffMatch || regularMatch

    if (!priceMatch) {
      return NextResponse.json({ error: 'Could not parse tier price' }, { status: 422 })
    }

    const totalCents = Math.round(parseFloat(priceMatch[1].replace(/,/g, '')) * 100)
    const depositCents = Math.round(totalCents * 0.5)

    if (depositCents < 100) {
      return NextResponse.json({ error: 'Deposit amount too small' }, { status: 422 })
    }

    // Build origin URL for redirect
    const origin = request.headers.get('origin') || request.headers.get('referer')?.replace(/\/[^/]*$/, '') || 'https://boxford-crm.vercel.app'

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          unit_amount: depositCents,
          product_data: {
            name: `${tier.name} — 50% Deposit`,
            description: `Deposit for ${row.company_name} — ${tier.name} engagement. Total project: ${tier.price}`,
          },
        },
        quantity: 1,
      }],
      metadata: {
        proposal_id: proposalId,
        tier_name: tier.name,
        tier_price: tier.price,
        company_name: row.company_name,
        contact_name: row.contact_name,
        contact_email: row.contact_email || '',
      },
      customer_email: row.contact_email || undefined,
      success_url: `${origin}/proposals/${proposalId}?deposit=success`,
      cancel_url: `${origin}/proposals/${proposalId}?deposit=cancelled`,
    })

    // Update proposal status to 'sent' if still draft
    await sql`
      UPDATE proposals SET status = 'sent', updated_at = NOW()
      WHERE id = ${proposalId} AND status = 'draft'`

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('POST /api/proposals/deposit error:', error)
    return NextResponse.json({ error: 'Failed to create deposit checkout' }, { status: 500 })
  }
}
