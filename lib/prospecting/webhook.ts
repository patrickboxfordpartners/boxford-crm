import { createHash, timingSafeEqual } from 'node:crypto'

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

/**
 * Postmark can authenticate webhooks only with HTTP basic auth embedded in the webhook URL
 * (https://user:password@host/path); it does not sign requests or send custom headers.
 * When a secret is configured, the basic-auth password must match it. When the variable is absent,
 * every request is accepted (the pre-existing behavior), so enforcement is opt-in.
 *
 * A variable that is present but blank (an empty or whitespace-only value) is a misconfiguration,
 * not a choice to disable auth, so it rejects everything instead of silently failing open.
 */
export function isWebhookAuthorized(authorizationHeader: string | null, secret: string | undefined): boolean {
  if (secret === undefined) return true
  if (secret.trim() === '') return false
  if (!authorizationHeader?.startsWith('Basic ')) return false

  const decoded = Buffer.from(authorizationHeader.slice(6), 'base64').toString('utf8')
  const separator = decoded.indexOf(':')
  if (separator === -1) return false

  // Hash both sides so the comparison is constant-time regardless of length.
  return timingSafeEqual(digest(decoded.slice(separator + 1)), digest(secret))
}

export type SuppressionReason = 'spam_complaint' | 'hard_bounce' | 'unsubscribed'

/**
 * Whether a Postmark event means the address must never be emailed again, and why.
 * - Spam complaints always do.
 * - Hard bounces do, and so does any bounce where Postmark itself deactivated the address (`Inactive: true`).
 * - SubscriptionChange with SuppressSending is a recipient unsubscribing through Postmark's own link,
 *   which Postmark uses on broadcast streams instead of ours.
 * Opens, clicks, deliveries, and soft or transient bounces that left the address active do not.
 */
export function suppressionReason(body: {
  RecordType?: unknown
  Type?: unknown
  Inactive?: unknown
  SuppressSending?: unknown
}): SuppressionReason | null {
  if (body.RecordType === 'SpamComplaint') return 'spam_complaint'
  if (body.RecordType === 'Bounce' && (body.Type === 'HardBounce' || body.Inactive === true)) return 'hard_bounce'
  if (body.RecordType === 'SubscriptionChange' && body.SuppressSending === true) return 'unsubscribed'
  return null
}
