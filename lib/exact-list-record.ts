/** Soft-fail exact-record enrichment for capped lists. Primary list failures throw. */

export type ExactListResult<T extends { id: string }> = {
  list: T[]
  exact: T | null
  exactMissing: boolean
}

export async function loadExactListRecord<T extends { id: string }>(options: {
  request: typeof fetch
  listUrl: string
  listKey: string
  exactId: string | null
  exactPath: (id: string) => string
  exactKey: string
  /** Reject a fetched exact record that must not join this list (e.g. wrong scope). */
  accept?: (record: T) => boolean
}): Promise<ExactListResult<T>> {
  const response = await options.request(options.listUrl)
  if (!response.ok) throw new Error(`Could not load ${options.listKey}`)
  const data = await response.json()
  const raw = data?.[options.listKey]
  if (!Array.isArray(raw)) throw new Error(`Invalid ${options.listKey} list`)
  const list: T[] = raw.slice()
  if (!options.exactId) return { list, exact: null, exactMissing: false }
  const existing = list.find(row => row.id === options.exactId) || null
  if (existing) return { list, exact: existing, exactMissing: false }

  try {
    const exactResponse = await options.request(options.exactPath(options.exactId))
    if (exactResponse.status === 404) return { list, exact: null, exactMissing: true }
    if (!exactResponse.ok) return { list, exact: null, exactMissing: false }
    const body = await exactResponse.json()
    const record = body?.[options.exactKey] as T | undefined
    if (!record || record.id !== options.exactId) return { list, exact: null, exactMissing: true }
    if (options.accept && !options.accept(record)) return { list, exact: null, exactMissing: true }
    if (!list.some(row => row.id === record.id)) list.push(record)
    return { list, exact: record, exactMissing: false }
  } catch {
    return { list, exact: null, exactMissing: false }
  }
}
