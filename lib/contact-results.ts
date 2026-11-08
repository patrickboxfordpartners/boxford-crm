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
  constructor(private request: typeof fetch, private publish: (state: ContactResultsState<T>) => void, private pageSize = 100) {}
  private update(fields: Partial<ContactResultsState<T>>) {
    this.state = { ...this.state, ...fields }
    this.publish(this.state)
  }
  cancel() { this.generation += 1 }
  async reset(query: string) {
    const generation = ++this.generation
    this.update({ query, rows: [], offset: 0, hasMore: false, loading: true, error: null })
    await this.page(generation, 0)
  }
  async more() {
    if (this.state.loading || !this.state.hasMore) return
    this.update({ loading: true, error: null })
    await this.page(this.generation, this.state.offset)
  }
  private async page(generation: number, offset: number) {
    const query = this.state.query
    try {
      const response = await this.request(`/api/contacts?${query}&limit=${this.pageSize}&offset=${offset}`)
      if (!response.ok) throw new Error('Contacts unavailable')
      const body = await response.json()
      if (!Array.isArray(body.contacts) || body.contacts.some((row: T) => !row || typeof row.id !== 'string')) {
        throw new Error('Invalid contacts response')
      }
      if (generation !== this.generation) return
      const rows: T[] = body.contacts
      const seen = new Set(this.state.rows.map(row => row.id))
      this.update({
        rows: offset === 0 ? rows : [...this.state.rows, ...rows.filter(row => !seen.has(row.id))],
        offset: offset + rows.length, hasMore: rows.length === this.pageSize, loading: false, error: null,
      })
    } catch {
      if (generation === this.generation) this.update({ loading: false, error: 'Could not load matching contacts. Please retry.' })
    }
  }
}
