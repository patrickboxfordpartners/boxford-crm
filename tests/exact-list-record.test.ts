import assert from 'node:assert/strict'
import test from 'node:test'
import { loadExactListRecord } from '../lib/exact-list-record.ts'
import { loadUnmatchedPaymentsWorkspace } from '../lib/unmatched-payments-workspace.ts'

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

test('flags a server-error exact lookup as failed, not missing, keeping the list', async () => {
  const m = mock([
    { body: { payments: [{ id: 'kept', contact_id: null }] } },
    { status: 500, body: { error: 'boom' } },
  ])
  const result = await loadUnmatchedPaymentsWorkspace(m.request, 'gone')
  assert.deepEqual(result.list.map(row => row.id), ['kept'])
  assert.equal(result.exact, null)
  assert.equal(result.exactMissing, false)
  assert.equal(result.exactFailed, true)
})

test('flags a lost connection on the exact lookup as failed, keeping the list', async () => {
  const calls: string[] = []
  const request = (async (input: RequestInfo | URL) => {
    calls.push(String(input))
    if (calls.length === 1) {
      return new Response(JSON.stringify({ payments: [{ id: 'kept', contact_id: null }] }), { status: 200 })
    }
    throw new Error('connection lost')
  }) as typeof fetch
  const result = await loadUnmatchedPaymentsWorkspace(request, 'gone')
  assert.deepEqual(result.list.map(row => row.id), ['kept'])
  assert.equal(result.exact, null)
  assert.equal(result.exactMissing, false)
  assert.equal(result.exactFailed, true)
})

test('clears exactFailed when a retry finds the record', async () => {
  const m = mock([
    { body: { payments: [] } },
    { status: 500, body: { error: 'boom' } },
    { body: { payments: [] } },
    { body: { payment: { id: 'late', contact_id: null } } },
  ])
  const failed = await loadUnmatchedPaymentsWorkspace(m.request, 'late')
  assert.equal(failed.exactFailed, true)
  const retried = await loadUnmatchedPaymentsWorkspace(m.request, 'late')
  assert.equal(retried.exact?.id, 'late')
  assert.equal(retried.exactMissing, false)
  assert.equal(retried.exactFailed, false)
})

import { loadInvoicesWorkspace } from '../lib/invoices-workspace.ts'
import { loadContractsWorkspace } from '../lib/contracts-workspace.ts'

test('invoice exact deep link enriches outside a status-filtered cap', async () => {
  const m = mock([
    { body: { invoices: [{ id: 'recent' }], summary: { total: '1' } } },
    { body: { invoice: { id: 'old-paid', status: 'paid' } } },
  ])
  const result = await loadInvoicesWorkspace(m.request, { status: 'overdue', exactId: 'old-paid' })
  assert.deepEqual(result.list.map(row => row.id), ['recent', 'old-paid'])
  assert.equal(result.exact?.id, 'old-paid')
  assert.deepEqual(m.urls, ['/api/invoices?status=overdue', '/api/invoices?id=old-paid'])
})

test('contract exact deep link marks missing without discarding the list', async () => {
  const m = mock([
    { body: { contracts: [{ id: 'kept' }], summary: { total: '1' } } },
    { status: 404, body: { error: 'Not found' } },
  ])
  const result = await loadContractsWorkspace(m.request, { status: 'sent', exactId: 'gone' })
  assert.deepEqual(result.list.map(row => row.id), ['kept'])
  assert.equal(result.exactMissing, true)
  assert.equal(result.exactFailed, false)
  assert.equal(m.urls[0], '/api/contracts?status=sent')
  assert.equal(m.urls[1], '/api/contracts?id=gone')
})

test('invoice exact lookup failure is inconclusive and keeps the filtered list', async () => {
  const m = mock([
    { body: { invoices: [{ id: 'kept' }] } },
    { status: 500, body: { error: 'boom' } },
  ])
  const result = await loadInvoicesWorkspace(m.request, { exactId: 'x' })
  assert.deepEqual(result.list.map(row => row.id), ['kept'])
  assert.equal(result.exactFailed, true)
  assert.equal(result.exactMissing, false)
})


test("invoice status 'all' is not sent as a filter; contactId is encoded when provided", async () => {
  const m = mock([{ body: { invoices: [] } }])
  await loadInvoicesWorkspace(m.request, { status: 'all', contactId: 'c&x=1', exactId: null })
  assert.deepEqual(m.urls, ['/api/invoices?contact_id=c%26x%3D1'])
})

test('contract contactId and status compose into the list URL', async () => {
  const m = mock([{ body: { contracts: [] } }])
  await loadContractsWorkspace(m.request, { status: 'sent', contactId: 'abc', exactId: null })
  assert.deepEqual(m.urls, ['/api/contracts?status=sent&contact_id=abc'])
})
