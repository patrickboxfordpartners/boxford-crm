'use client'
import { useCallback, useEffect, useState } from 'react'
import { ContactResultsPager, type ContactResultsState } from '@/lib/contact-results'

export function useContactResults<T extends { id: string }>(query: string) {
  const [state, setState] = useState<ContactResultsState<T>>({ query, rows: [], offset: 0, hasMore: false, loading: true, error: null })
  const [pager] = useState(() => new ContactResultsPager<T>(fetch, setState))
  const reload = useCallback(() => { void pager.reset(query) }, [pager, query])
  const refresh = useCallback(() => { void pager.refresh() }, [pager])
  const retry = useCallback(() => { void pager.retry() }, [pager])
  useEffect(() => {
    reload()
    // Focus re-checks for new or changed rows in place: resetting would drop
    // already-loaded pages and scroll position on every tab switch.
    const onFocus = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onFocus)
    return () => { pager.cancel(); document.removeEventListener('visibilitychange', onFocus) }
  }, [pager, reload, refresh])
  const current = state.query === query
  return {
    ...state, rows: current ? state.rows : [], loading: !current || state.loading,
    error: current ? state.error : null, hasMore: current && state.hasMore,
    reload, refresh, retry, loadMore: () => { if (current) void pager.more() },
  }
}
