import type { SourceResult } from '@/types/ops'

interface StripeMetrics {
  mrr: number
  currency: string
  activeSubscriptions: number
}

export async function fetchStripeMetrics(): Promise<SourceResult<StripeMetrics>> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) return { status: 'error', error: 'STRIPE_SECRET_KEY not set' }

  try {
    // Fetch active subscriptions to calculate MRR
    const res = await fetch('https://api.stripe.com/v1/subscriptions?status=active&limit=100', {
      headers: { Authorization: `Bearer ${key}` },
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return { status: 'error', error: `Stripe API ${res.status}: ${text.slice(0, 100)}` }
    }

    const data = await res.json()
    const subscriptions = data.data || []

    let mrr = 0
    for (const sub of subscriptions) {
      for (const item of sub.items?.data || []) {
        const price = item.price
        if (!price) continue
        const amount = price.unit_amount || 0
        const interval = price.recurring?.interval
        if (interval === 'month') {
          mrr += amount
        } else if (interval === 'year') {
          mrr += Math.round(amount / 12)
        }
      }
    }

    return {
      status: 'ok',
      data: {
        mrr: mrr / 100, // Convert cents to dollars
        currency: 'usd',
        activeSubscriptions: subscriptions.length,
      },
    }
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : 'Stripe fetch failed' }
  }
}
