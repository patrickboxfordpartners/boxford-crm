/**
 * next_action_date is a DATE column. An empty string is not null, and
 * COALESCE keeps the old value when the bound parameter is null, so a cleared
 * date has to be applied only when the field was actually sent.
 */
export function nextActionDatePatch(body: object | null | undefined): {
  provided: boolean
  value: string | null
} {
  if (!body || typeof body !== 'object' || !Object.prototype.hasOwnProperty.call(body, 'nextActionDate')) {
    return { provided: false, value: null }
  }
  const raw = (body as { nextActionDate?: unknown }).nextActionDate
  if (typeof raw !== 'string') return { provided: true, value: null }
  const text = raw.trim()
  return { provided: true, value: text === '' ? null : text }
}


/** Only the database clock can be compared with server search snapshots. */
export function savedContactPatch<T extends object>(fields: T, updatedAt: unknown): T & { updatedAt: string } {
  if (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) {
    throw new Error('Missing saved contact timestamp')
  }
  return { ...fields, updatedAt }
}
