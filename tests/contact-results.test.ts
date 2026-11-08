import assert from 'node:assert/strict'
import test from 'node:test'
import { contactResultsQuery, ContactResultsPager, contactEmptyState, clearContactFilters } from '../lib/contact-results'

const response = (contacts: { id: string }[], hasMore = false) => new Response(JSON.stringify({ contacts, hasMore }))
function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>(r => { resolve = r })
  return { promise, resolve }
}
const query = contactResultsQuery({ q: 'tag & alumni', type: 'lead', status: 'active', workspace: 'Real Estate', sort: 'name:desc' })

test('encodes search and every filter; all does not become a filter value', () => {
  const params = new URLSearchParams(query)
  assert.equal(params.get('q'), 'tag & alumni')
  assert.equal(params.get('workspace'), 'Real Estate')
  assert.equal(params.get('type'), 'lead')
  assert.equal(params.get('status'), 'active')
  assert.equal(params.get('sort'), 'name:desc')
  assert.equal(contactResultsQuery({ q: '', type: 'all', status: 'all', workspace: 'all', sort: 'name:asc' }), 'sort=name%3Aasc')
})

test('pages preserve query/sort/workspace and reset to offset zero on a new query', async () => {
  const urls: URL[] = []
  const pager = new ContactResultsPager(async input => {
    const url = new URL(String(input), 'https://crm.example'); urls.push(url)
    return response(url.searchParams.get('offset') === '0' ? [{ id: 'b' }, { id: 'a' }] : [{ id: 'z' }], url.searchParams.get('offset') === '0')
  }, () => {}, 2)
  await pager.reset(query)
  await pager.more()
  assert.deepEqual(pager.state.rows.map(row => row.id), ['b', 'a', 'z']) // retain API order
  assert.equal(pager.state.offset, 3)
  assert.equal(pager.state.hasMore, false)
  for (const url of urls) {
    assert.equal(url.searchParams.get('workspace'), 'Real Estate')
    assert.equal(url.searchParams.get('sort'), 'name:desc')
    assert.equal(url.searchParams.get('q'), 'tag & alumni')
    assert.equal(url.searchParams.get('type'), 'lead')
    assert.equal(url.searchParams.get('status'), 'active')
    assert.equal(url.searchParams.get('limit'), '2')
  }
  await pager.reset('workspace=Consulting&sort=company%3Aasc')
  assert.equal(urls[2].searchParams.get('offset'), '0')
  assert.equal(urls[2].searchParams.get('workspace'), 'Consulting')
})

test('an old first-page response cannot overwrite new search results', async () => {
  const old = deferred(); const fresh = deferred()
  let calls = 0
  const pager = new ContactResultsPager(() => (++calls === 1 ? old.promise : fresh.promise), () => {})
  const first = pager.reset('q=old')
  const second = pager.reset('q=new')
  fresh.resolve(response([{ id: 'new' }]))
  await second
  old.resolve(response([{ id: 'old' }]))
  await first
  assert.deepEqual(pager.state.rows, [{ id: 'new' }])
  assert.equal(pager.state.query, 'q=new')
})

test('duplicate loadMore calls are ignored; late pages cannot enter a new workspace', async () => {
  const late = deferred(); let calls = 0
  const pager = new ContactResultsPager(() => {
    calls++
    return calls === 2 ? late.promise : Promise.resolve(response([{ id: String(calls) }], true))
  }, () => {}, 1)
  await pager.reset('workspace=Product')
  const more = pager.more()
  await pager.more()
  assert.equal(calls, 2)
  await pager.reset('workspace=Consulting')
  late.resolve(response([{ id: 'old-workspace' }]))
  await more
  assert.deepEqual(pager.state.rows, [{ id: '3' }])
  assert.equal(pager.state.offset, 1)
  assert.equal(pager.state.loading, false)
})

test('failed pagination keeps loaded matches and offset for retry; malformed/401 are errors, not empty success', async () => {
  let calls = 0
  const pager = new ContactResultsPager(async () => {
    calls++
    return calls === 1 ? response([{ id: 'kept' }], true) : calls === 2 ? new Response('', { status: 500 }) : response([{ id: 'retry' }])
  }, () => {}, 1)
  await pager.reset(query)
  await pager.more()
  assert.deepEqual(pager.state.rows, [{ id: 'kept' }])
  assert.equal(pager.state.offset, 1)
  assert.ok(pager.state.error)
  await pager.more()
  assert.deepEqual(pager.state.rows, [{ id: 'kept' }, { id: 'retry' }])
  assert.equal(pager.state.error, null)
  for (const bad of [new Response('{}'), new Response('', { status: 401 })]) {
    const failed = new ContactResultsPager(async () => bad, () => {})
    await failed.reset(query)
    assert.ok(failed.state.error)
    assert.equal(failed.state.hasMore, false)
  }
})

test('unmount cancellation prevents a late request from publishing', async () => {
  const late = deferred(); let publishes = 0
  const pager = new ContactResultsPager(() => late.promise, () => { publishes++ })
  const first = pager.reset(query)
  pager.cancel()
  late.resolve(response([{ id: 'late' }]))
  await first
  assert.equal(publishes, 1) // initial loading only
})

test('the stored request stays bound, so a browser receiver works', async () => {
  // window.fetch throws 'Illegal invocation' when called with a receiver that
  // is not the window: the old bug was calling the stored function as
  // this.request(...), putting the pager in as the receiver. A bound function
  // called with the pager's receiver must work; a bare this-prefixed call must not.
  function strict(this: unknown) {
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation')
    return Promise.resolve(response([{ id: 'ok' }]))
  }
  const bound = new ContactResultsPager<{ id: string }>(strict as unknown as typeof fetch, () => {})
  await bound.reset(query)
  assert.deepEqual(bound.state.rows, [{ id: 'ok' }])
  assert.equal(bound.state.error, null)
  const unbound = Object.create(ContactResultsPager.prototype)
  assert.throws(() => (strict as () => Promise<Response>).call(unbound), /Illegal invocation/)
})

test('refresh refetches loaded pages in place without clearing rows', async () => {
  const versions: { id: string }[][] = [
    [{ id: 'v1' }, { id: 'v2' }],
    [{ id: 'v1' }, { id: 'CHANGED' }], // second contact renamed server-side
  ]
  let call = 0
  const urls: string[] = []
  const pager = new ContactResultsPager(async input => {
    urls.push(String(input))
    return response(versions[Math.min(call++, versions.length - 1)])
  }, () => {}, 2)
  await pager.reset(query)
  assert.deepEqual(pager.state.rows.map(r => r.id), ['v1', 'v2'])
  assert.equal(pager.state.offset, 2)
  await pager.refresh()
  // The refetch starts at offset 0...
  assert.match(urls[1]!, /offset=0/)
  // ...replaces the loaded span with fresh data...
  assert.deepEqual(pager.state.rows.map(r => r.id), ['v1', 'CHANGED'])
  // ...and keeps the loaded set size so scroll position survives.
  assert.equal(pager.state.offset, 2)
  assert.equal(pager.state.loading, false)
  assert.equal(pager.state.error, null)
})

test('refresh shrinks the loaded span when rows are deleted server-side', async () => {
  let call = 0
  const pager = new ContactResultsPager(async () => {
    call++
    // Two pages load (pageSize 1 per call). 'b' is then deleted server-side,
    // so refresh's first fetch returns [a] and the next returns nothing: the
    // loaded span must shrink to [a] without resurrecting 'b'.
    return call === 1 ? response([{ id: 'a' }], true)
      : call === 2 ? response([{ id: 'b' }])
      : call === 3 ? response([{ id: 'a' }])
      : response([])
  }, () => {}, 1)
  await pager.reset(query)
  await pager.more()
  assert.deepEqual(pager.state.rows.map(r => r.id), ['a', 'b'])
  await pager.refresh()
  assert.deepEqual(pager.state.rows.map(r => r.id), ['a'])
  assert.equal(pager.state.offset, 1)
  assert.equal(pager.state.hasMore, false)
})

test('refresh fetches the first page when the list is empty', async () => {
  let calls = 0
  const pager = new ContactResultsPager(async () => {
    calls++
    return calls === 1 ? response([]) : response([{ id: 'new' }])
  }, () => {})
  await pager.reset(query)
  assert.deepEqual(pager.state.rows, [])
  await pager.refresh()
  assert.deepEqual(pager.state.rows, [{ id: 'new' }])
  assert.equal(pager.state.loading, false)
  assert.equal(pager.state.error, null)
})

test('a second refresh supersedes an in-flight refresh', async () => {
  const first = deferred()
  const second = deferred()
  let calls = 0
  const pager = new ContactResultsPager(() => {
    calls++
    if (calls === 1) return Promise.resolve(response([{ id: 'old' }]))
    if (calls === 2) return first.promise
    return second.promise
  }, () => {})
  await pager.reset(query)
  const pending = pager.refresh()
  const next = pager.refresh()
  first.resolve(response([{ id: 'stale' }]))
  second.resolve(response([{ id: 'fresh' }]))
  await pending
  await next
  assert.deepEqual(pager.state.rows, [{ id: 'fresh' }])
  assert.equal(pager.state.loading, false)
  assert.equal(pager.state.error, null)
})

test('a failed refresh keeps the loaded rows and surfaces the error', async () => {
  let calls = 0
  const pager = new ContactResultsPager(async () => {
    calls++
    return calls === 1 ? response([{ id: 'kept' }]) : new Response('', { status: 500 })
  }, () => {})
  await pager.reset(query)
  await pager.refresh()
  assert.deepEqual(pager.state.rows, [{ id: 'kept' }])
  assert.ok(pager.state.error)
  assert.equal(pager.state.loading, false)
})

test('retry after a failed refresh refetches loaded pages instead of the next page', async () => {
  const urls: string[] = []
  let calls = 0
  const pager = new ContactResultsPager(async input => {
    urls.push(String(input))
    calls++
    if (calls === 1) return response([{ id: 'a' }], true)
    if (calls === 2) return new Response('', { status: 500 })
    return response([{ id: 'a-fresh' }])
  }, () => {}, 1)
  await pager.reset(query)
  assert.equal(pager.state.hasMore, true)
  await pager.refresh()
  assert.ok(pager.state.error)
  assert.deepEqual(pager.state.rows, [{ id: 'a' }])
  await pager.retry()
  assert.match(urls.at(-1)!, /offset=0/)
  assert.deepEqual(pager.state.rows, [{ id: 'a-fresh' }])
  assert.equal(pager.state.error, null)
})

test('retry after a failed load-more repeats the next page', async () => {
  const urls: string[] = []
  let calls = 0
  const pager = new ContactResultsPager(async input => {
    urls.push(String(input))
    calls++
    if (calls === 1) return response([{ id: 'a' }], true)
    if (calls === 2) return new Response('', { status: 500 })
    return response([{ id: 'b' }])
  }, () => {}, 1)
  await pager.reset(query)
  await pager.more()
  assert.ok(pager.state.error)
  assert.deepEqual(pager.state.rows, [{ id: 'a' }])
  await pager.retry()
  assert.match(urls.at(-1)!, /offset=1/)
  assert.deepEqual(pager.state.rows, [{ id: 'a' }, { id: 'b' }])
  assert.equal(pager.state.error, null)
})


test('exactly-full final page has no Load more; a full page with lookahead does', async () => {
  let calls = 0
  const pager = new ContactResultsPager(async () => {
    calls++
    return response([{ id: 'a' }, { id: 'b' }], false)
  }, () => {}, 2)
  await pager.reset(query)
  assert.equal(pager.state.hasMore, false)
  await pager.more()
  assert.equal(calls, 1)
  const continuing = new ContactResultsPager(async input => {
    return String(input).includes('offset=0')
      ? response([{ id: 'a' }, { id: 'b' }], true)
      : response([{ id: 'c' }, { id: 'd' }], false)
  }, () => {}, 2)
  await continuing.reset(query)
  assert.equal(continuing.state.hasMore, true)
  await continuing.more()
  assert.equal(continuing.state.hasMore, false)
  assert.equal(continuing.state.offset, 4)
  await continuing.refresh()
  assert.equal(continuing.state.hasMore, false)
  assert.equal(continuing.state.offset, 4)
})

test('refresh uses authoritative hasMore even when the refreshed last page is full', async () => {
  let calls = 0
  const pager = new ContactResultsPager(async () => response([{ id: 'a' }], ++calls === 1), () => {}, 1)
  await pager.reset(query)
  assert.equal(pager.state.hasMore, true)
  await pager.refresh()
  assert.equal(pager.state.hasMore, false)
  assert.equal(calls, 2)
})

test('missing hasMore is malformed, not a guessed continuation', async () => {
  const pager = new ContactResultsPager(async () => new Response(JSON.stringify({ contacts: [{ id: 'a' }] })), () => {}, 1)
  await pager.reset(query)
  assert.ok(pager.state.error)
  assert.equal(pager.state.hasMore, false)
})

test('empty states distinguish no records, empty workspace and narrowed matches; clearing retains workspace', () => {
  const all = { q: '', type: 'all', status: 'all', workspace: 'all' }
  assert.equal(contactEmptyState(all).title, 'No contacts yet')
  assert.equal(contactEmptyState(all).canClear, false)
  assert.equal(contactEmptyState({ ...all, workspace: 'Consulting' }).title, 'No contacts in Consulting yet')
  for (const narrowing of [{ q: '%' }, { type: 'lead' }, { status: 'inactive' }]) {
    const filters = { ...all, workspace: 'Consulting', ...narrowing }
    const empty = contactEmptyState(filters)
    assert.equal(empty.title, 'No contacts match your search and filters')
    assert.equal(empty.canClear, true)
    assert.match(empty.description, /Consulting/)
    assert.deepEqual(clearContactFilters(filters), { ...all, workspace: 'Consulting' })
    assert.deepEqual(filters, { ...all, workspace: 'Consulting', ...narrowing }) // saved selection input not mutated
  }
})
