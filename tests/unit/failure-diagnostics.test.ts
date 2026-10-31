import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeError, redactSecrets } from '../../lib/prospecting/errors.ts'
import { enrollInDrip } from '../../lib/prospecting/drip.ts'
import { searchGoogle } from '../../lib/prospecting/sources/brightdata.ts'

const KEY = 'super-secret-key-123'

// What Node's fetch really throws: a vague TypeError with the true reason hidden in `cause`.
const fetchFailed = () => {
  const cause = Object.assign(new Error('getaddrinfo ENOTFOUND api.example.test'), { code: 'ENOTFOUND' })
  return new TypeError('fetch failed', { cause })
}

test('redactSecrets removes every occurrence and ignores blank secrets', () => {
  assert.equal(redactSecrets(`bad key ${KEY}, again ${KEY}`, [KEY]), 'bad key [redacted], again [redacted]')
  assert.equal(redactSecrets('nothing to hide', [KEY, undefined, '', '   ']), 'nothing to hide')
  assert.equal(redactSecrets(`a ${KEY} b tok2`, [KEY, 'tok2']), 'a [redacted] b [redacted]')
})

test('describeError follows the cause chain and includes error codes', () => {
  assert.equal(describeError(new Error('plain')), 'plain')
  assert.equal(
    describeError(fetchFailed()),
    'fetch failed: caused by getaddrinfo ENOTFOUND api.example.test (ENOTFOUND)'
  )
  assert.equal(describeError('just a string'), 'just a string')
  assert.equal(describeError(undefined), '')
  assert.equal(describeError(new Error(`leaked ${KEY}`), [KEY]), 'leaked [redacted]')
})

test('describeError cannot loop forever on a circular cause chain', () => {
  const a = new Error('a')
  const b = new Error('b', { cause: a })
  ;(a as { cause?: unknown }).cause = b
  assert.ok(describeError(a).split('caused by').length <= 4)
})

test('a drip network failure reports the real cause, not just "fetch failed"', async () => {
  const result = await enrollInDrip({
    baseUrl: 'https://drip.test', apiKey: KEY, body: {},
    fetchImpl: (async () => { throw fetchFailed() }) as unknown as typeof fetch,
  })
  assert.equal(result.ok, false)
  assert.match((result as { reason: string }).reason, /request to drip\.test failed: fetch failed: caused by getaddrinfo ENOTFOUND/)
})

test('a drip error message that echoes the API key is redacted', async () => {
  const result = await enrollInDrip({
    baseUrl: 'https://drip.test', apiKey: KEY, body: {},
    fetchImpl: (async () => Response.json({ error: `Invalid API key ${KEY}` }, { status: 401 })) as unknown as typeof fetch,
  })
  assert.deepEqual(result, { ok: false, reason: 'drip.test answered HTTP 401: Invalid API key [redacted]' })
})

const serp = (fetchImpl: typeof fetch) => searchGoogle('q', { apiKey: KEY, zone: 'zone1', fetchImpl })

test('a Bright Data rejection reports the status, its explanation, and never the key', async () => {
  const withHeader = (async () =>
    new Response(`{"note":"${KEY}"}`, { status: 403, headers: { 'x-brd-err-msg': 'zone not found: zone1' } })) as unknown as typeof fetch
  await assert.rejects(() => serp(withHeader), (error: Error) => {
    assert.match(error.message, /HTTP 403: zone not found: zone1/)
    assert.ok(!error.message.includes(KEY), 'the key must be redacted')
    return true
  })

  const bodyOnly = (async () => new Response('Unauthorized: invalid token', { status: 401 })) as unknown as typeof fetch
  await assert.rejects(() => serp(bodyOnly), /HTTP 401: Unauthorized: invalid token/)

  const bare = (async () => new Response('', { status: 500 })) as unknown as typeof fetch
  await assert.rejects(() => serp(bare), (error: Error) => error.message === 'Bright Data SERP request failed with HTTP 500')
})

test('an oversized Bright Data error body is cut short', async () => {
  const huge = (async () => new Response('x'.repeat(5000), { status: 502 })) as unknown as typeof fetch
  await assert.rejects(() => serp(huge), (error: Error) => error.message.length < 300)
})

test('a Bright Data network failure reports the real cause', async () => {
  await assert.rejects(
    () => serp((async () => { throw fetchFailed() }) as unknown as typeof fetch),
    /Bright Data SERP request failed: fetch failed: caused by getaddrinfo ENOTFOUND/
  )
})
