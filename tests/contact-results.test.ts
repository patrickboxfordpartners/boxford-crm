import assert from 'node:assert/strict'
import test from 'node:test'
import { contactResultsQuery, ContactResultsPager } from '../lib/contact-results'

const response = (contacts: { id: string }[]) => new Response(JSON.stringify({ contacts }))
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
    return response(url.searchParams.get('offset') === '0' ? [{ id: 'b' }, { id: 'a' }] : [{ id: 'z' }])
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
    return calls === 2 ? late.promise : Promise.resolve(response([{ id: String(calls) }]))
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
    return calls === 1 ? response([{ id: 'kept' }]) : calls === 2 ? new Response('', { status: 500 }) : response([{ id: 'retry' }])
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
