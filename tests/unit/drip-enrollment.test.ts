import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enrollInDrip } from '../../lib/prospecting/drip.ts'

const KEY = 'super-secret-drip-key'
const BODY = { product: 'boxford-outbound', sequence: 'cold-outreach-follow-up', email: 'jane@example.com' }

type Capture = { url: string; init: RequestInit }
const fakeFetch = (respond: () => Response | Promise<Response>, captured?: Capture[]) =>
  (async (url: URL | string, init: RequestInit) => {
    captured?.push({ url: String(url), init })
    return respond()
  }) as unknown as typeof fetch

const run = (overrides: Partial<Parameters<typeof enrollInDrip>[0]> = {}) =>
  enrollInDrip({ baseUrl: 'https://drip.test', apiKey: KEY, body: BODY, ...overrides })

test('a successful enrollment posts the body to the enqueue endpoint with the bearer key', async () => {
  const calls: Capture[] = []
  const result = await run({ fetchImpl: fakeFetch(() => new Response('{"ok":true}'), calls) })

  assert.deepEqual(result, { ok: true })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://drip.test/api/drip/enqueue')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Bearer ${KEY}`)
  assert.deepEqual(JSON.parse(calls[0].init.body as string), BODY)
  assert.ok(calls[0].init.signal, 'the request carries a timeout')
})

test('a trailing slash or stray whitespace in the settings is tolerated', async () => {
  for (const baseUrl of ['https://drip.test/', 'https://drip.test///', '  https://drip.test  ', 'https://drip.test\n']) {
    const calls: Capture[] = []
    assert.deepEqual(await run({ baseUrl, apiKey: ` ${KEY}\n`, fetchImpl: fakeFetch(() => new Response('{}'), calls) }), { ok: true })
    assert.equal(calls[0].url, 'https://drip.test/api/drip/enqueue', JSON.stringify(baseUrl))
    assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Bearer ${KEY}`)
  }
})

test('missing or blank settings are reported by name and nothing is sent', async () => {
  let called = false
  const fetchImpl = fakeFetch(() => { called = true; return new Response('{}') })

  const both = await run({ baseUrl: undefined, apiKey: '', fetchImpl })
  assert.deepEqual(both, { ok: false, reason: 'not configured: DRIP_ENGINE_URL and DRIP_ENGINE_API_KEY are missing or blank' })

  const urlOnly = await run({ baseUrl: '   ', fetchImpl })
  assert.deepEqual(urlOnly, { ok: false, reason: 'not configured: DRIP_ENGINE_URL is missing or blank' })

  const keyOnly = await run({ apiKey: undefined, fetchImpl })
  assert.deepEqual(keyOnly, { ok: false, reason: 'not configured: DRIP_ENGINE_API_KEY is missing or blank' })

  assert.equal(called, false)
})

test('a value that is not a URL is reported as such, without sending', async () => {
  let called = false
  const result = await run({ baseUrl: 'drip-engine.vercel.app', fetchImpl: fakeFetch(() => { called = true; return new Response('{}') }) })
  assert.equal(result.ok, false)
  assert.match((result as { reason: string }).reason, /not a valid URL/)
  assert.equal(called, false)
})

test('a rejection reports the host, the status, and the drip engine message', async () => {
  const result = await run({ fetchImpl: fakeFetch(() => Response.json({ error: 'Invalid API key or product' }, { status: 401 })) })
  assert.deepEqual(result, { ok: false, reason: 'drip.test answered HTTP 401: Invalid API key or product' })
})

test('a non-JSON or oversized error body is reduced to the status or a short message', async () => {
  const html = await run({ fetchImpl: fakeFetch(() => new Response('<html>Not found</html>', { status: 404 })) })
  assert.deepEqual(html, { ok: false, reason: 'drip.test answered HTTP 404' })

  const long = await run({ fetchImpl: fakeFetch(() => Response.json({ error: 'x'.repeat(1000) }, { status: 400 })) })
  assert.ok((long as { reason: string }).reason.length < 260)

  const notString = await run({ fetchImpl: fakeFetch(() => Response.json({ error: { nested: true } }, { status: 500 })) })
  assert.deepEqual(notString, { ok: false, reason: 'drip.test answered HTTP 500' })
})

test('a network failure is reported with the host and the cause', async () => {
  const result = await run({ fetchImpl: (async () => { throw new Error('getaddrinfo ENOTFOUND drip.test') }) as unknown as typeof fetch })
  assert.deepEqual(result, { ok: false, reason: 'request to drip.test failed: getaddrinfo ENOTFOUND drip.test' })
})

test('the API key never appears in any failure reason', async () => {
  const outcomes = await Promise.all([
    run({ fetchImpl: fakeFetch(() => Response.json({ error: 'Invalid API key or product' }, { status: 401 })) }),
    run({ fetchImpl: fakeFetch(() => new Response(`echoed ${KEY}`, { status: 500 })) }),
    run({ fetchImpl: (async () => { throw new Error('boom') }) as unknown as typeof fetch }),
    run({ baseUrl: 'not a url' }),
    run({ baseUrl: '' }),
  ])
  for (const outcome of outcomes) {
    assert.equal(outcome.ok, false)
    assert.ok(!(outcome as { reason: string }).reason.includes(KEY))
  }
})
