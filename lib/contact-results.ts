/** Server-filtered contacts paging. No writes or bulk-fetch fallback. */
export function contactResultsQuery(filters: {
  q: string; type: string; status: string; workspace: string; sort: string
}): string {
  const params = new URLSearchParams({ sort: filters.sort })
  for (const key of ['q', 'type', 'status', 'workspace'] as const) {
    const value = filters[key].trim()
    if (value && (key === 'q' || value !== 'all')) params.set(key, value)
  }
  return params.toString()
}

export interface ContactResultsState<T> {
  query: string; rows: T[]; offset: number; hasMore: boolean; loading: boolean; error: string | null
}
export class ContactResultsPager<T extends { id: string }> {
  state: ContactResultsState<T> = { query: '', rows: [], offset: 0, hasMore: false, loading: true, error: null }
  private generation = 0
  private lastFailed: 'reset' | 'refresh' | 'more' | null = null
  // Bound once: calling the stored function as this.request(...) would throw
  // 'Illegal invocation' in browsers (window.fetch requires its own receiver).
  private request: typeof fetch
  constructor(request: typeof fetch, private publish: (state: ContactResultsState<T>) => void, private pageSize = 100) {
    this.request = request.bind(globalThis)
  }
  private update(fields: Partial<ContactResultsState<T>>) {
    this.state = { ...this.state, ...fields }
    this.publish(this.state)
  }
  cancel() { this.generation += 1 }
  async reset(query: string) {
    const generation = ++this.generation
    this.update({ query, rows: [], offset: 0, hasMore: false, loading: true, error: null })
    await this.page(generation, 0, 'reset')
  }
  // Refetch the currently loaded span in place, so focus/modal triggers pick
  // up new or changed records while the loaded page count and scroll position
  // survive the round trip. The fresh span replaces the old one wholesale:
  // rows the refetch no longer returns (deleted, or now filtered out) drop.
  // A failed batch keeps the previously loaded rows untouched.
  // An empty list still fetches the first page (so creating the first matching
  // contact can appear). A call while another request is in flight supersedes
  // it, so a post-delete refresh is not dropped by the onClose refresh that
  // started before the delete finished.
  async refresh() {
    const generation = ++this.generation
    const target = Math.max(this.state.offset, this.pageSize)
    this.update({ loading: true, error: null })
    const collected: T[] = []
    const seen = new Set<string>()
    let offset = 0
    let lastBatch = 0
    while (offset < target) {
      try {
        const response = await this.request(`/api/contacts?${this.state.query}&limit=${this.pageSize}&offset=${offset}`)
        if (!response.ok) throw new Error('Contacts unavailable')
        const body = await response.json()
        if (!Array.isArray(body.contacts) || body.contacts.some((row: T) => !row || typeof row.id !== 'string')) {
          throw new Error('Invalid contacts response')
        }
        if (generation !== this.generation) return
        const batch: T[] = body.contacts
        lastBatch = batch.length
        for (const row of batch) {
          if (!seen.has(row.id)) { seen.add(row.id); collected.push(row) }
        }
        offset += batch.length
        if (batch.length < this.pageSize) break
      } catch {
        if (generation === this.generation) {
          this.lastFailed = 'refresh'
          this.update({ loading: false, error: 'Could not load matching contacts. Please retry.' })
        }
        return
      }
    }
    if (generation !== this.generation) return
    this.lastFailed = null
    this.update({
      rows: collected,
      offset: collected.length,
      hasMore: lastBatch === this.pageSize,
      loading: false, error: null,
    })
  }
  async more() {
    if (this.state.loading || !this.state.hasMore) return
    this.update({ loading: true, error: null })
    await this.page(this.generation, this.state.offset, 'more')
  }
  // Repeats whichever request failed: the in-place refresh, the page load,
  // or a full reload when the initial load itself failed. The error-path
  // Retry button must not page forward past stale rows.
  async retry() {
    if (this.lastFailed === 'refresh') return this.refresh()
    if (this.lastFailed === 'more') return this.more()
    return this.reset(this.state.query)
  }
  private async page(generation: number, offset: number, kind: 'reset' | 'more') {
    const query = this.state.query
    try {
      const response = await this.request(`/api/contacts?${query}&limit=${this.pageSize}&offset=${offset}`)
      if (!response.ok) throw new Error('Contacts unavailable')
      const body = await response.json()
      if (!Array.isArray(body.contacts) || body.contacts.some((row: T) => !row || typeof row.id !== 'string')) {
        throw new Error('Invalid contacts response')
      }
      if (generation !== this.generation) return
      this.lastFailed = null
      const rows: T[] = body.contacts
      const seen = new Set(this.state.rows.map(row => row.id))
      this.update({
        rows: offset === 0 ? rows : [...this.state.rows, ...rows.filter(row => !seen.has(row.id))],
        offset: offset + rows.length, hasMore: rows.length === this.pageSize, loading: false, error: null,
      })
    } catch {
      if (generation === this.generation) {
        this.lastFailed = kind
        this.update({ loading: false, error: 'Could not load matching contacts. Please retry.' })
      }
    }
  }
}
