/**
 * Native iMessage / SMS URI helpers.
 * Uses the standard `sms:` URI scheme supported by macOS Messages and iOS.
 */

const MIN_PHONE_DIGITS = 7
const MAX_PHONE_DIGITS = 15

/**
 * Strips formatting characters from a phone number, preserving a leading `+`
 * and ASCII digits. Returns an empty string if the resulting number does not
 * have a plausible digit count (7–15 digits).
 */
export function sanitizePhoneForSms(phone: string | null | undefined): string {
  if (!phone) return ''
  // Strip trailing extensions (e.g. "x45", "ext 45", "ext. 45", "extension 45", "#45")
  const withoutExtension = phone.replace(/(?:\s*(?:,|;)?\s*(?:ext\.?|extension|x|#)\s*\d+)\s*$/i, '')
  const trimmed = withoutExtension.trim()
  const hasLeadingPlus = trimmed.startsWith('+')
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < MIN_PHONE_DIGITS || digits.length > MAX_PHONE_DIGITS) {
    return ''
  }
  return hasLeadingPlus ? `+${digits}` : digits
}

/**
 * Builds an `sms:` URI that opens the native Messages app (iMessage / SMS)
 * with the recipient pre-filled and an optional message body.
 * Returns `null` if the phone number is invalid.
 */
export function buildImessageHref(
  phone: string | null | undefined,
  body?: string | null
): string | null {
  const sanitized = sanitizePhoneForSms(phone)
  if (!sanitized) return null

  const trimmedBody = body?.trim()
  if (!trimmedBody) {
    return `sms:${sanitized}`
  }
  return `sms:${sanitized}?body=${encodeURIComponent(trimmedBody)}`
}

export interface ProposalSmsParams {
  contactName?: string | null
  companyName?: string | null
  trackingUrl?: string | null
  customMessage?: string | null
}

/**
 * Formats a default proposal SMS/iMessage body.
 */
export function buildProposalSmsBody({
  contactName,
  companyName,
  trackingUrl,
  customMessage,
}: ProposalSmsParams): string {
  const custom = customMessage?.trim()
  if (custom) {
    return trackingUrl ? `${custom}\n\n${trackingUrl}` : custom
  }

  const firstName = contactName?.trim().split(/\s+/)[0] || 'there'
  const companyPart = companyName?.trim() ? ` for ${companyName.trim()}` : ''
  const linkPart = trackingUrl?.trim() ? `\nView it here: ${trackingUrl.trim()}` : ''

  return `Hi ${firstName}, I've prepared a proposal${companyPart}.${linkPart}\n\n- Boxford Partners`
}
