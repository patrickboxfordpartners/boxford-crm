import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, describe, test } from 'node:test'
import type { NextRequest } from 'next/server'
import { __setSql } from '../contacts-import/stubs/db.mjs'

const routeUrl = new URL('../../app/api/cron/prospecting-source/route.ts', import.meta.url).href
const dependencies = new Map([
  ['next/server', new URL('../contacts-import/stubs/next-server.mjs', import.meta.url).href],
  ['@/lib/db', new URL('../contacts-import/stubs/db.mjs', import.meta.url).href],
  ['@/lib/prospecting/errors', new URL('../../lib/prospecting/errors.ts', import.meta.url).href],
  ['@/lib/prospecting/sources/markets', new URL('../../lib/prospecting/sources/markets.ts', import.meta.url).href],
  ['@/lib/prospecting/sources/brightdata', new URL('../../lib/prospecting/sources/brightdata.ts', import.meta.url).href],
])
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = context.parentURL === routeUrl ? dependencies.get(specifier) : undefined
    return url ? { url, shortCircuit: true } : nextResolve(specifier, context)
  },
})
const { GET } = await import('../../app/api/cron/prospecting-source/route.ts').finally(() => hooks.deregister())
const request = (authorization = 'Bearer test-secret') => ({
  headers: new Headers({ authorization }),
}) as NextRequest

describe('GET /api/cron/prospecting-source', { concurrency: false }, () => {
  const envKeys = ['CRON_SECRET', 'PROSPECTING_SOURCE_ENABLED', 'BRIGHTDATA_API_KEY', 'BRIGHTDATA_SERP_ZONE', 'BRIGHTDATA_MONTHLY_REQUEST_CAP'] as const
  let reservations: Array<{ text: string; values: unknown[] }>
  let reservedRows: Array<{ requests: string }>
  let inserts: unknown[][]

  beforeEach((t) => {
    const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]))
    t.after(() => {
      for (const key of envKeys) {
        if (previousEnv[key] === undefined) delete process.env[key]
        else process.env[key] = previousEnv[key]
      }
      __setSql(async () => { throw new Error('sql stub not configured') })
    })
    process.env.CRON_SECRET = 'test-secret'
    process.env.PROSPECTING_SOURCE_ENABLED = 'true'
    process.env.BRIGHTDATA_API_KEY = 'test-key'
    process.env.BRIGHTDATA_SERP_ZONE = 'test-zone'
    process.env.BRIGHTDATA_MONTHLY_REQUEST_CAP = '300'
    reservations = []
    reservedRows = [{ requests: '42' }]
    inserts = []
    __setSql(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join('?')
      if (text.includes('INSERT INTO prospecting_source_usage')) {
        reservations.push({ text, values })
        return reservedRows
      }
      if (text.includes('INSERT INTO prospect_watchlist')) {
        inserts.push(values)
        return [{ id: 'prospect' }]
      }
      return []
    })
  })

  test('rejects missing, empty, or mismatched cron secrets with the existing 401', async () => {
    for (const [secret, authorization] of [[undefined, 'Bearer undefined'], ['', 'Bearer '], ['test-secret', 'Bearer wrong']]) {
      if (secret === undefined) delete process.env.CRON_SECRET
      else process.env.CRON_SECRET = secret
      const response = await GET(request(authorization))
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'Unauthorized' })
    }
    assert.equal(reservations.length, 0)
  })

  test('skips when the full reservation is rejected, without retrying a smaller batch', async (t) => {
    reservedRows = []
    const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('must not search') })
    for (const cap of [0, 1, 300]) {
      process.env.BRIGHTDATA_MONTHLY_REQUEST_CAP = String(cap)
      reservations = []
      const response = await GET(request())
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), {
        ok: true, skipped: 'monthly request cap reached', month: new Date().toISOString().slice(0, 7), monthlyCap: cap,
      })
      assert.equal(reservations.length, 1)
      const reservation = reservations[0]
      assert.match(reservation.text, /SELECT \?, \? WHERE \? <= \?/)
      assert.match(reservation.text, /ON CONFLICT \(month\) DO UPDATE/)
      assert.match(reservation.text, /WHERE prospecting_source_usage.requests \+ \? <= \?/)
      assert.match(reservation.text, /RETURNING requests/)
      assert.deepEqual(reservation.values.slice(1), [2, 2, cap, 2, 2, cap])
    }
    assert.equal(fetch.mock.callCount(), 0)
  })

  test('runs searches in parallel and keeps successful results associated with their query', async (t) => {
    const queries: string[] = []
    let rejectFirst!: (error: Error) => void
    const firstSearch = new Promise<Response>((_resolve, reject) => { rejectFirst = reject })
    t.mock.method(globalThis, 'fetch', async (_url, init) => {
      const googleUrl = new URL(JSON.parse(init!.body as string).url)
      queries.push(googleUrl.searchParams.get('q')!)
      if (queries.length === 1) return firstSearch
      rejectFirst(new Error('first search failed'))
      return Response.json({ organic: [{ title: 'Rye Realty', link: 'https://rye.com/about' }] })
    })
    const errors = t.mock.method(console, 'error', () => {})
    const response = await GET(request())
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.equal(body.requestsSpent, 1)
    assert.equal(body.failedSearches, 1)
    assert.equal(body.monthlyUsed, 41)
    assert.equal(body.inserted, 1)
    assert.equal(queries.length, 2)
    assert.equal(inserts.length, 1)
    assert.equal(JSON.parse(inserts[0][4] as string).query, queries[1])
    assert.equal(errors.mock.callCount(), 1)
  })

  test('returns a failure response only when every search fails', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('search failed') })
    t.mock.method(console, 'error', () => {})
    const response = await GET(request())
    const body = await response.json()
    assert.equal(response.status, 502)
    assert.equal(body.error, 'All Bright Data searches failed')
    assert.equal(body.failedSearches, 2)
    assert.equal(body.monthlyUsed, 40)
    assert.equal(fetch.mock.callCount(), 2)
    assert.equal(inserts.length, 0)
  })

  test('says why every search failed, in the response and the log, without leaking the key', async (t) => {
    t.mock.method(globalThis, 'fetch', async () =>
      new Response(`bad credentials for ${process.env.BRIGHTDATA_API_KEY}`, { status: 403, headers: { 'x-brd-err-msg': 'zone not found: test-zone' } })
    )
    const errors = t.mock.method(console, 'error', () => {})

    const response = await GET(request())
    const body = await response.json()
    assert.equal(response.status, 502)
    assert.equal(body.errors.length, 2)
    for (const reason of body.errors) assert.match(reason, /HTTP 403: zone not found: test-zone/)

    const everything = JSON.stringify(body) + errors.mock.calls.map(c => JSON.stringify(c.arguments)).join('\n')
    assert.ok(!everything.includes('test-key'), 'the API key must not appear in the response or the log')
    assert.match(everything, /zone not found: test-zone/)
  })

  test('reports the reason for a partial failure too, while keeping the successful results', async (t) => {
    let calls = 0
    t.mock.method(globalThis, 'fetch', async () => {
      calls++
      if (calls === 1) return new Response('nope', { status: 401 })
      return Response.json({ organic: [{ title: 'Rye Realty', link: 'https://rye.com/about' }] })
    })
    t.mock.method(console, 'error', () => {})

    const body = await (await GET(request())).json()
    assert.equal(body.inserted, 1)
    assert.equal(body.failedSearches, 1)
    assert.equal(body.errors.length, 1)
    assert.match(body.errors[0], /HTTP 401: nope/)
  })
})
