import assert from 'node:assert/strict'
import test from 'node:test'
import { loadExactListRecord } from '../lib/exact-list-record'
import { loadUnmatchedPaymentsWorkspace } from '../lib/unmatched-payments-workspace'

function mock(responses: Array<{ status?: number; body: unknown }>) {
  const urls: string[] = []
  const request = (async (input: RequestInfo | URL) => {
    urls.push(String(input))
    const next = responses.shift()!
    return new Response(JSON.stringify(next.body), { status: next.status || 200 })
  }) as typeof fetch
  return { request, urls }
}

test('resolves an exact unmatched payment older than the list cap', async () => {
  const m = mock([
    { body: { payments: [{ id: 'recent', contact_id: null }] } },
    { body: { payment: { id: 'old', contact_id: null, amount_cents: 500 } } },
  ])
  const result = await loadUnmatchedPaymentsWorkspace(m.request, 'old')
  assert.deepEqual(result.list.map(row => row.id), ['recent', 'old'])
  assert.equal(result.exact?.id, 'old')
  assert.equal(result.exactMissing, false)
  assert.deepEqual(m.urls, ['/api/stripe/unmatched', '/api/stripe/unmatched?id=old'])
})

test('keeps already-matched exact payments for honest deep links without claiming they are unmatched', async () => {
  const m = mock([
    { body: { payments: [{ id: 'open', contact_id: null }] } },
    { body: { payment: { id: 'assigned', contact_id: 'c1', amount_cents: 1200 } } },
  ])
  const result = await loadUnmatchedPaymentsWorkspace(m.request, 'assigned')
  assert.equal(result.exact?.contact_id, 'c1')
  assert.ok(result.list.some(row => row.id === 'assigned'))
})

test('marks missing exact records without discarding the loaded list', async () => {
  const m = mock([
    { body: { payments: [{ id: 'kept', contact_id: null }] } },
    { status: 404, body: { error: 'Not found' } },
  ])
  const result = await loadExactListRecord({
    request: m.request,
    listUrl: '/api/stripe/unmatched',
    listKey: 'payments',
    exactId: 'gone',
    exactPath: id => `/api/stripe/unmatched?id=${encodeURIComponent(id)}`,
    exactKey: 'payment',
  })
  assert.deepEqual(result.list.map(row => row.id), ['kept'])
  assert.equal(result.exact, null)
  assert.equal(result.exactMissing, true)
})

test('does not duplicate an exact record already present', async () => {
  const m = mock([{ body: { payments: [{ id: 'p1', contact_id: null }] } }])
  const result = await loadUnmatchedPaymentsWorkspace(m.request, 'p1')
  assert.equal(result.list.length, 1)
  assert.equal(m.urls.length, 1)
})

test('rejects a failed primary list load rather than claiming empty', async () => {
  const m = mock([{ status: 500, body: { error: 'failed' } }])
  await assert.rejects(loadUnmatchedPaymentsWorkspace(m.request, 'x'))
})

test('encodes exact identifiers', async () => {
  const m = mock([
    { body: { payments: [] } },
    { status: 404, body: { error: 'missing' } },
  ])
  await loadUnmatchedPaymentsWorkspace(m.request, 'id&other=1')
  assert.equal(m.urls[1], '/api/stripe/unmatched?id=id%26other%3D1')
})
