import Stripe from 'stripe'
import { requireEnv } from './env'

const STRIPE_API_VERSION = '2026-03-25.dahlia'

let client: Stripe | null = null

/**
 * Lazily construct (and memoize) the Stripe client. The SDK throws when
 * instantiated without an API key, so this is only called at request time —
 * never at module load — to avoid breaking `next build` when the key is absent.
 */
export function getStripe(): Stripe {
  if (!client) {
    client = new Stripe(
      requireEnv('STRIPE_SECRET_KEY', 'required for Stripe payments and sync'),
      { apiVersion: STRIPE_API_VERSION }
    )
  }
  return client
}

/**
 * Proxy that forwards access to the lazily-created Stripe client, so callers can
 * keep using `stripe.checkout.sessions.create(...)` while construction is
 * deferred until first use.
 */
export const stripe: Stripe = new Proxy({} as Stripe, {
  get(_target, prop, receiver) {
    return Reflect.get(getStripe() as object, prop, receiver)
  },
})
