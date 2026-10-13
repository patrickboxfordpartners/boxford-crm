/**
 * Input normalization for contacts.
 *
 * The `contacts` table enforces CHECK constraints on workspace, contact_type,
 * status and source. Anything that does not match exactly is rejected by
 * Postgres with a 500, so every write path funnels through these helpers to
 * coerce case ("Lead" -> "lead") and fall back to safe defaults.
 */

export const WORKSPACES = ['Real Estate', 'Consulting', 'Product', 'GravitasIndex'] as const
export const CONTACT_TYPES = ['lead', 'client', 'partner', 'vendor', 'other'] as const
export const CONTACT_STATUSES = ['active', 'inactive', 'closed'] as const
export const CONTACT_SOURCES = ['website', 'referral', 'manual', 'mailboxford', 'import', 'other'] as const

export type Workspace = (typeof WORKSPACES)[number]
export type ContactType = (typeof CONTACT_TYPES)[number]
export type ContactStatus = (typeof CONTACT_STATUSES)[number]
export type ContactSource = (typeof CONTACT_SOURCES)[number]

function matchEnum<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  if (typeof value !== 'string') return undefined
  const needle = value.trim().toLowerCase().replace(/[\s_-]+/g, '')
  if (!needle) return undefined
  return allowed.find(a => a.toLowerCase().replace(/[\s_-]+/g, '') === needle)
}

export function normalizeWorkspace(value: unknown, fallback: Workspace = 'Real Estate'): Workspace {
  return matchEnum(value, WORKSPACES) ?? fallback
}

export function normalizeContactType(value: unknown, fallback: ContactType = 'lead'): ContactType {
  return matchEnum(value, CONTACT_TYPES) ?? fallback
}

export function normalizeStatus(value: unknown, fallback: ContactStatus = 'active'): ContactStatus {
  return matchEnum(value, CONTACT_STATUSES) ?? fallback
}

export function normalizeSource(value: unknown, fallback: ContactSource = 'manual'): ContactSource {
  return matchEnum(value, CONTACT_SOURCES) ?? fallback
}

/** Accepts an array, or a string separated by `;` or `,`. */
export function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(new Set(value.map(v => String(v).trim()).filter(Boolean)))
  }
  if (typeof value === 'string') {
    return Array.from(new Set(value.split(/[;,]/).map(t => t.trim()).filter(Boolean)))
  }
  return []
}

/** Trim a free-text field; empty strings become null so they are not stored as ''. */
export function normalizeText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text ? text : null
}

export function normalizeEmail(value: unknown): string | null {
  const text = normalizeText(value)
  return text ? text.toLowerCase() : null
}

/**
 * Accepts YYYY-MM-DD (what <input type="date"> produces), full ISO timestamps,
 * and US M/D/YYYY. Returns YYYY-MM-DD or null; throws on unparseable input.
 */
export function normalizeDate(value: unknown): string | null {
  const text = normalizeText(value)
  if (!text) return null

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`

  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (us) return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`

  const parsed = new Date(text)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date "${text}" (expected YYYY-MM-DD)`)
  }
  return parsed.toISOString().slice(0, 10)
}

export interface NormalizedContact {
  name: string
  email: string
  phone: string | null
  company: string | null
  title: string | null
  workspace: Workspace
  contactType: ContactType
  status: ContactStatus
  source: ContactSource
  tags: string[]
  notes: string | null
  metadata: Record<string, unknown>
  nextAction: string | null
  nextActionDate: string | null
}

export type ContactInput = Record<string, unknown>

/**
 * Normalize a create payload. Accepts both camelCase (the Add Contact modal /
 * crm-context) and snake_case (CSV import, external integrations).
 * Throws an Error with a user-facing message when required fields are missing.
 */
export function normalizeContactInput(
  body: ContactInput,
  defaults: { workspace?: Workspace; source?: ContactSource } = {},
): NormalizedContact {
  const name = normalizeText(body.name)
  const email = normalizeEmail(body.email)
  if (!name || !email) throw new Error('name and email are required')

  const metadata =
    body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
      ? (body.metadata as Record<string, unknown>)
      : {}

  return {
    name,
    email,
    phone: normalizeText(body.phone),
    company: normalizeText(body.company),
    title: normalizeText(body.title),
    workspace: normalizeWorkspace(body.workspace, defaults.workspace ?? 'Real Estate'),
    contactType: normalizeContactType(body.contact_type ?? body.contactType),
    status: normalizeStatus(body.status),
    source: normalizeSource(body.source, defaults.source ?? 'manual'),
    tags: normalizeTags(body.tags),
    notes: normalizeText(body.notes),
    metadata,
    nextAction: normalizeText(body.next_action ?? body.nextAction),
    nextActionDate: normalizeDate(body.next_action_date ?? body.nextActionDate),
  }
}
