import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-03-25.dahlia',
})

export async function GET(request: NextRequest) {
  return handler(request)
}

export async function POST(request: NextRequest) {
  return handler(request)
}

async function handler(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const expectedAuth = `Bearer ${process.env.CRON_SECRET}`

  if (!authHeader || authHeader !== expectedAuth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const stats = {
    customers_matched: 0,
    charges: 0,
    refunds: 0,
    subscriptions: 0,
  }

  try {
    // Step 1: Sync Stripe customers to contacts
    const contacts = await sql`
      SELECT id, email FROM contacts WHERE email IS NOT NULL
    ` as Array<{ id: string; email: string }>

    const emailToContactId = new Map<string, string>()
    for (const c of contacts) {
      emailToContactId.set(c.email.toLowerCase(), c.id)
    }

    for await (const customer of stripe.customers.list()) {
      if (!customer.email) continue
      const contactId = emailToContactId.get(customer.email.toLowerCase())
      if (!contactId) continue

      await sql`
        UPDATE contacts
        SET stripe_customer_id = ${customer.id}
        WHERE id = ${contactId}
      `
      stats.customers_matched++
    }

    // Step 2: Determine sync window
    const existingPayments = await sql`
      SELECT COUNT(*) as count FROM stripe_payments
    ` as Array<{ count: number }>

    const isFirstSync = existingPayments[0].count === 0
    const sinceTimestamp = isFirstSync
      ? undefined
      : Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000)

    // Build stripe_customer_id -> contact_id map too
    const stripeIdToContactId = new Map<string, string>()
    const stripeContacts = await sql`SELECT id, stripe_customer_id FROM contacts WHERE stripe_customer_id IS NOT NULL` as Array<{ id: string; stripe_customer_id: string }>
    for (const c of stripeContacts) {
      stripeIdToContactId.set(c.stripe_customer_id, c.id)
    }

    // Step 3: Sync charges
    for await (const charge of stripe.charges.list({ created: sinceTimestamp ? { gte: sinceTimestamp } : undefined })) {
      // Match by stripe_customer_id first, then fall back to email
      let contactId: string | undefined
      const customerId = typeof charge.customer === 'string' ? charge.customer : charge.customer?.id
      if (customerId) {
        contactId = stripeIdToContactId.get(customerId)
      }
      if (!contactId) {
        const email = charge.billing_details?.email
        if (email) contactId = emailToContactId.get(email.toLowerCase())
      }
      if (!contactId) continue

      await sql`
        INSERT INTO stripe_payments (
          contact_id, stripe_id, type, status, amount_cents, currency, description, stripe_created_at, synced_at
        ) VALUES (
          ${contactId}, ${charge.id}, 'charge', ${charge.status},
          ${charge.amount}, ${charge.currency}, ${charge.description || null},
          to_timestamp(${charge.created}), NOW()
        )
        ON CONFLICT (stripe_id) DO UPDATE SET
          status = EXCLUDED.status,
          amount_cents = EXCLUDED.amount_cents,
          synced_at = NOW()
      `
      stats.charges++
    }

    // Step 4: Sync refunds
    for await (const refund of stripe.refunds.list({ created: sinceTimestamp ? { gte: sinceTimestamp } : undefined })) {
      if (!refund.charge) continue
      const charge = await stripe.charges.retrieve(typeof refund.charge === 'string' ? refund.charge : refund.charge.id)
      const refundCustomerId = typeof charge.customer === 'string' ? charge.customer : charge.customer?.id
      let contactId: string | undefined
      if (refundCustomerId) contactId = stripeIdToContactId.get(refundCustomerId)
      if (!contactId) {
        const email = charge.billing_details?.email
        if (email) contactId = emailToContactId.get(email.toLowerCase())
      }
      if (!contactId) continue

      await sql`
        INSERT INTO stripe_payments (
          contact_id, stripe_id, type, status, amount_cents, currency, description, stripe_created_at, synced_at
        ) VALUES (
          ${contactId}, ${refund.id}, 'refund', ${refund.status},
          ${-refund.amount}, ${refund.currency}, ${refund.reason || 'Refund'},
          to_timestamp(${refund.created}), NOW()
        )
        ON CONFLICT (stripe_id) DO UPDATE SET
          status = EXCLUDED.status,
          synced_at = NOW()
      `
      stats.refunds++
    }

    // Step 5: Sync subscriptions
    for await (const sub of stripe.subscriptions.list({ created: sinceTimestamp ? { gte: sinceTimestamp } : undefined })) {
      if (!sub.customer) continue
      const subCustomerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id
      let contactId: string | undefined = stripeIdToContactId.get(subCustomerId)
      if (!contactId) continue

      const amount_cents = sub.items.data[0]?.price.unit_amount || 0
      const currency = sub.items.data[0]?.price.currency || 'usd'
      const interval = sub.items.data[0]?.price.recurring?.interval || 'month'
      const currentPeriodStart = (sub as any).current_period_start || Math.floor(Date.now() / 1000)
      const currentPeriodEnd = (sub as any).current_period_end || Math.floor(Date.now() / 1000)

      await sql`
        INSERT INTO stripe_subscriptions (
          contact_id, stripe_id, status, amount_cents, currency, interval,
          current_period_start, current_period_end, synced_at
        ) VALUES (
          ${contactId}, ${sub.id}, ${sub.status}, ${amount_cents}, ${currency}, ${interval},
          to_timestamp(${currentPeriodStart}), to_timestamp(${currentPeriodEnd}), NOW()
        )
        ON CONFLICT (stripe_id) DO UPDATE SET
          status = EXCLUDED.status,
          amount_cents = EXCLUDED.amount_cents,
          current_period_start = EXCLUDED.current_period_start,
          current_period_end = EXCLUDED.current_period_end,
          synced_at = NOW()
      `
      stats.subscriptions++
    }

    return NextResponse.json({ ok: true, stats })
  } catch (error) {
    console.error('Stripe sync error:', error)
    return NextResponse.json({ error: 'Sync failed', details: String(error) }, { status: 500 })
  }
}
