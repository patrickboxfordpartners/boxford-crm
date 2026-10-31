import { createHmac, timingSafeEqual } from 'node:crypto'

export const COMPLIANCE_FOOTER_MARKER = '<!--boxford-compliance-footer-->'

const TOKEN_CONTEXT = 'unsubscribe:v1:'

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url')
}

function mac(email: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(TOKEN_CONTEXT + email).digest()
}

/** Stateless unsubscribe token: the email plus an HMAC, so links need no database lookup and cannot be forged. */
export function signUnsubscribeToken(email: string, secret: string): string {
  const normalized = normalizeEmail(email)
  return `${b64url(normalized)}.${b64url(mac(normalized, secret))}`
}

/** Returns the normalized email when the token is authentic, otherwise null. */
export function verifyUnsubscribeToken(token: string, secret: string): string | null {
  const [emailPart, macPart, ...rest] = token.split('.')
  if (!emailPart || !macPart || rest.length > 0) return null

  let email: string
  let provided: Buffer
  try {
    email = Buffer.from(emailPart, 'base64url').toString('utf8')
    provided = Buffer.from(macPart, 'base64url')
  } catch {
    return null
  }

  if (!email || email !== normalizeEmail(email)) return null

  const expected = mac(email, secret)
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null
  return email
}

export function buildUnsubscribeUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/unsubscribe?t=${encodeURIComponent(token)}`
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Splits a postal address on newlines or pipes and drops blank segments. */
export function splitAddressLines(address: string): string[] {
  return address.split(/\r?\n|\s*\|\s*/).map(l => l.trim()).filter(Boolean)
}

/** True only when the address has at least one real line, so blank or separator-only values do not count. */
export function hasPostalAddress(address: string | undefined): address is string {
  return !!address && splitAddressLines(address).length > 0
}

export interface ComplianceFooter {
  html: string
  text: string
}

export function buildComplianceFooter(params: {
  unsubscribeUrl: string
  postalAddress: string
  senderName?: string
}): ComplianceFooter {
  const sender = params.senderName ?? 'Boxford Partners LLC'
  const addressLines = splitAddressLines(params.postalAddress)

  const html =
    `${COMPLIANCE_FOOTER_MARKER}` +
    `<p style="margin:24px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#6b7280;">` +
    `This is a commercial message from ${escapeHtml(sender)}.<br>` +
    `${addressLines.map(escapeHtml).join('<br>')}<br>` +
    `If you would rather not hear from me again, <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#6b7280;">unsubscribe here</a> ` +
    `and I will not email you again.` +
    `</p>`

  const text =
    `\n\n--\nThis is a commercial message from ${sender}.\n` +
    `${addressLines.join('\n')}\n` +
    `To stop receiving email from me, unsubscribe here: ${params.unsubscribeUrl}\n`

  return { html, text }
}

/**
 * Appends the footer once; calling it on an already-footed body is a no-op. The plain-text part
 * gets the footer only if there is a plain-text part: an empty string means "send HTML only".
 */
export function appendComplianceFooter(
  body: { html: string; text?: string | null },
  footer: ComplianceFooter
): { html: string; text: string } {
  if (body.html.includes(COMPLIANCE_FOOTER_MARKER)) {
    return { html: body.html, text: body.text ?? '' }
  }

  const bodyClose = body.html.search(/<\/body>/i)
  const html =
    bodyClose === -1
      ? body.html + footer.html
      : body.html.slice(0, bodyClose) + footer.html + body.html.slice(bodyClose)

  return { html, text: body.text ? body.text + footer.text : '' }
}

/**
 * RFC 8058 one-click unsubscribe headers, in Postmark's Headers format. HTTPS only: a mailto
 * target would promise an automated mailbox that does not exist.
 */
export function buildUnsubscribeHeaders(oneClickUrl: string): Array<{ Name: string; Value: string }> {
  return [
    { Name: 'List-Unsubscribe', Value: `<${oneClickUrl}>` },
    { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' },
  ]
}
