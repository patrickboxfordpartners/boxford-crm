// Relative with .ts (not @/) so the plain-node unit suite can import this module.
import { loadExactListRecord } from './exact-list-record.ts'

export type UnmatchedPaymentRecord = {
  id: string
  stripe_id: string
  stripe_customer_id: string | null
  type: string
  status: string
  amount_cents: number
  currency: string
  description: string | null
  stripe_created_at: string
  contact_id?: string | null
}

/** Capped unmatched list plus optional exact deep-link (including already-matched). */
export async function loadUnmatchedPaymentsWorkspace(
  request: typeof fetch,
  exactId: string | null,
) {
  return loadExactListRecord<UnmatchedPaymentRecord>({
    request,
    listUrl: '/api/stripe/unmatched',
    listKey: 'payments',
    exactId,
    exactPath: id => `/api/stripe/unmatched?id=${encodeURIComponent(id)}`,
    exactKey: 'payment',
  })
}
