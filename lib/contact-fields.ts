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


/** Only database time may establish freshness. Missing/malformed metadata
 * means unknown freshness, NOT a failed save and never the browser's clock.
 * Clear any caller-supplied updatedAt rather than preserving a fabricated time.
 */
export function savedContactPatch<T extends object>(fields: T, updatedAt: unknown): T & { updatedAt: string } {
  const stamp = typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)) ? updatedAt : ''
  return { ...fields, updatedAt: stamp }
}

/** Called only after a successful HTTP status. Older responses may omit the
 * metadata or have an empty/non-JSON body after the UPDATE has committed.
 * Parsing that optional metadata must not turn success into a false failure.
 */
export async function savedContactResponsePatch<T extends object>(fields: T, response: Pick<Response, 'json'>) {
  let updatedAt: unknown
  try {
    const body = await response.json()
    updatedAt = body?.updatedAt
  } catch {
    // Keep the acknowledged field changes; freshness is unknown until refetch.
  }
  return savedContactPatch(fields, updatedAt)
}
