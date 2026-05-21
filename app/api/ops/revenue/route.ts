import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { getMercuryCashSummary } from '@/lib/mercury'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const stripeKey = process.env.STRIPE_SECRET_KEY
  if (!stripeKey) return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 })

  const mercuryKey = process.env.MERCURY_API_KEY

  try {
    // Fetch Stripe and Mercury in parallel
    const [stripeRes, mercuryCash] = await Promise.all([
      fetch('https://api.stripe.com/v1/subscriptions?status=active&limit=100&expand[]=data.customer&expand[]=data.items.data.price', {
        headers: { Authorization: `Bearer ${stripeKey}` },
      }),
      mercuryKey
        ? getMercuryCashSummary(mercuryKey, 30).catch(err => {
            console.error('[revenue] Mercury fetch failed:', err)
            return null
          })
        : Promise.resolve(null),
    ])

    const res = stripeRes
    const data = await res.json()
    const subscriptions = data.data || []

    // Fetch canceled subscriptions (last 90 days)
    const ninetyDaysAgo = Math.floor((Date.now() - 90 * 86400 * 1000) / 1000)
    const canceledRes = await fetch(`https://api.stripe.com/v1/subscriptions?status=canceled&limit=100&canceled_at[gte]=${ninetyDaysAgo}`, {
      headers: { Authorization: `Bearer ${stripeKey}` },
    })
    const canceledData = await canceledRes.json()
    const canceledSubs = canceledData.data || []

    // MRR calculation
    let totalMrr = 0
    const subDetails: Array<{
      id: string
      customer_email: string
      customer_name: string
      product_name: string
      mrr: number
      created: number
      current_period_end: number
      cancel_at_period_end: boolean
    }> = []

    for (const sub of subscriptions) {
      let subMrr = 0
      let productName = 'Unknown'
      for (const item of sub.items?.data || []) {
        const price = item.price
        if (!price) continue
        const amount = price.unit_amount || 0
        const interval = price.recurring?.interval
        if (interval === 'month') subMrr += amount
        else if (interval === 'year') subMrr += Math.round(amount / 12)
        if (price.product?.name) productName = price.product.name
      }
      totalMrr += subMrr

      const customer = sub.customer
      subDetails.push({
        id: sub.id,
        customer_email: customer?.email || '',
        customer_name: customer?.name || customer?.email || 'Unknown',
        product_name: productName,
        mrr: subMrr / 100,
        created: sub.created,
        current_period_end: sub.current_period_end,
        cancel_at_period_end: sub.cancel_at_period_end,
      })
    }

    // Churn risk: subscriptions ending in next 30 days or cancel_at_period_end
    const thirtyDaysOut = Math.floor(Date.now() / 1000) + 30 * 86400
    const churnRisk = subDetails.filter(s => s.cancel_at_period_end || s.current_period_end < thirtyDaysOut)

    // MRR churned in last 90 days
    let churnedMrr = 0
    for (const sub of canceledSubs) {
      for (const item of sub.items?.data || []) {
        const price = item.price
        if (!price) continue
        const amount = price.unit_amount || 0
        const interval = price.recurring?.interval
        if (interval === 'month') churnedMrr += amount
        else if (interval === 'year') churnedMrr += Math.round(amount / 12)
      }
    }

    // ARR
    const arr = totalMrr * 12

    // Product attach rate — how many customers have multiple products
    const customerProducts: Record<string, Set<string>> = {}
    for (const s of subDetails) {
      if (!customerProducts[s.customer_email]) customerProducts[s.customer_email] = new Set()
      customerProducts[s.customer_email].add(s.product_name)
    }
    const multiProductCustomers = Object.values(customerProducts).filter(p => p.size > 1).length
    const totalCustomers = Object.keys(customerProducts).length

    // Cross-reference with CRM contacts for known clients
    const clientEmails = subDetails.map(s => s.customer_email).filter(Boolean)
    let crmMatches: Array<{ email: string; name: string; workspace: string }> = []
    if (clientEmails.length > 0) {
      const rows = await sql`
        SELECT email, name, workspace FROM contacts
        WHERE LOWER(email) = ANY(${clientEmails.map(e => e.toLowerCase())})
          AND contact_type = 'client'`
      crmMatches = rows as any[]
    }

    return NextResponse.json({
      mrr: totalMrr / 100,
      arr: arr / 100,
      active_subscriptions: subscriptions.length,
      churned_mrr_90d: churnedMrr / 100,
      churn_risk_count: churnRisk.length,
      churn_risk: churnRisk.map(s => ({ name: s.customer_name, product: s.product_name, mrr: s.mrr, reason: s.cancel_at_period_end ? 'Cancel requested' : 'Renewal due' })),
      total_customers: totalCustomers,
      multi_product_customers: multiProductCustomers,
      attach_rate: totalCustomers > 0 ? Math.round((multiProductCustomers / totalCustomers) * 100) : 0,
      subscriptions: subDetails,
      crm_matches: crmMatches.length,
      mercury: mercuryCash,
    })
  } catch (error) {
    console.error('GET /api/ops/revenue error:', error)
    return NextResponse.json({ error: 'Failed to fetch revenue data' }, { status: 500 })
  }
}
