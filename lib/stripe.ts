import Stripe from 'stripe'

let cached: Stripe | undefined

export function getStripe(): Stripe {
  if (cached) {
    return cached
  }

  const key = process.env.STRIPE_SECRET_KEY
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY environment variable is not set')
  }

  cached = new Stripe(key, {
    apiVersion: '2026-03-25.dahlia',
  })
  return cached
}
