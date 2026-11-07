import assert from 'node:assert/strict'
import test from 'node:test'
import { __setSql } from '../contacts-import/stubs/db.mjs'
import { __setUserId } from '../contacts-import/stubs/clerk.mjs'

const { GET } = await import('../../app/api/dashboard/attention/route.ts')

// Distinguishes the two uncapped COUNT queries (PR51 finding 1) from the five
// capped sample queries by their SQL text.
function isCountQuery(strings) {
  const text = strings.join('')
  return text.includes('COUNT(*)') && (text.includes('FROM proposals') || text.includes('FROM stripe_payments'))
}

function makeRows(strings) {
  const text = strings.join('')
  if (text.includes('FROM proposals')) {
    return [{
      id: 'p1',
      company_name: 'Analytical Engines',
      contact_name: 'Ada Lovelace',
      days_since_viewed: 2.4,
    }]
  }
  if (text.includes('FROM stripe_payments')) {
    return [{ id: 'sp1', amount_cents: 25000, description: 'Retainer', payment_date: '2026-11-05T00:00:00Z' }]
  }
  return []
}

async function getJson() {
  const response = await GET()
  return { status: response.status, body: await response.json() }
}

test('reports null totals when a count query fails, so clients cannot read the failure as zero', async () => {
  __setUserId('user_attention_test')
  __setSql(strings => {
    if (isCountQuery(strings)) return Promise.reject(new Error('count query failed'))
    return Promise.resolve(makeRows(strings))
  })

  const { status, body } = await getJson()
  assert.equal(status, 200)
  // The samples still load; the failed counts must not masquerade as 0.
  assert.equal(body.viewedProposalsTotal, null)
  assert.equal(body.unmatchedPaymentsTotal, null)
  assert.equal(body.viewedProposals.length, 1)
  assert.equal(body.unmatchedPayments.length, 1)
})

test('still reports numeric totals when the count queries succeed', async () => {
  __setUserId('user_attention_test')
  __setSql(strings => {
    if (isCountQuery(strings)) return Promise.resolve([{ total: 3 }])
    return Promise.resolve(makeRows(strings))
  })

  const { body } = await getJson()
  assert.equal(body.viewedProposalsTotal, 3)
  assert.equal(body.unmatchedPaymentsTotal, 3)
})


test('failed sample queries report named source failures, preserving healthy queues', async () => {
  __setUserId('user_attention_test')
  __setSql(strings => {
    const text = strings.join('')
    if (isCountQuery(strings)) return Promise.resolve([{ total: 3 }])
    if (text.includes('FROM tasks')) return Promise.reject(new Error('tasks unavailable'))
    return Promise.resolve(makeRows(strings))
  })
  const { status, body } = await getJson()
  assert.equal(status, 200)
  assert.deepEqual(body.failedSources, ['overdueTasks'])
  assert.deepEqual(body.overdueTasks, [])
  assert.equal(body.viewedProposals.length, 1)
})

test('successful empty samples are distinct from unavailable sources', async () => {
  __setUserId('user_attention_test')
  __setSql(() => Promise.resolve([]))
  const { body } = await getJson()
  assert.deepEqual(body.failedSources, [])
  assert.deepEqual(body.coldDeals, [])
})
