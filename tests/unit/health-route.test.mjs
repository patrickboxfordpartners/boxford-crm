// Run: node --experimental-strip-types --test tests/unit/health-route.test.mjs
import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, mock, test } from 'node:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const GOOD = 'postgresql://reader:unit-test-secret@db.example.test/crm?sslmode=require'
const ENV_KEYS = ['DATABASE_URL', 'VERCEL_ENV', 'VERCEL_GIT_COMMIT_SHA', 'VERCEL_REGION']
const UNCONFIGURED = {
  configured: false, host: null, name: null, user: null,
  reachable: false, contacts: null,
}

describe('GET /api/health', { concurrency: 1 }, () => {
  let dir
  let GET
  let state

  before(async () => {
    // Stub external boundaries, but run the route with the real config helpers.
    dir = mkdtempSync(join(tmpdir(), 'health-route-unit-'))
    writeFileSync(join(dir, 'dependencies.mjs'), `
      export const state = {}
      export function auth() { return state.auth() }
      export function sql(...args) { return state.sql(...args) }
    `)
    const source = readFileSync(new URL('../../app/api/health/route.ts', import.meta.url), 'utf8')
      .replace("from 'next/server'", `from '${new URL('../stubs/next-server.mjs', import.meta.url).href}'`)
      .replace("from '@clerk/nextjs/server'", "from './dependencies.mjs'")
      .replace("from '@/lib/db'", "from './dependencies.mjs'")
      .replace("from '@/lib/db-config'", `from '${new URL('../../lib/db-config.ts', import.meta.url).href}'`)
    writeFileSync(join(dir, 'route.ts'), source)
    ;({ state } = await import(pathToFileURL(join(dir, 'dependencies.mjs')).href))
    ;({ GET } = await import(pathToFileURL(join(dir, 'route.ts')).href))
  })

  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
  })

  beforeEach((t) => {
    const previous = ENV_KEYS.map((key) => [key, process.env[key]])
    t.after(() => {
      for (const [key, value] of previous) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    })
    for (const key of ENV_KEYS) delete process.env[key]
    process.env.DATABASE_URL = GOOD
    state.auth = mock.fn(async () => ({ userId: 'user_unit_test' }))
    state.sql = mock.fn(async () => [{ n: 42 }])
  })

  for (const userId of [null, '']) {
    test(`rejects a caller with userId ${JSON.stringify(userId)} before diagnostics`, async () => {
      state.auth = mock.fn(async () => ({ userId }))
      process.env.DATABASE_URL = 'malformed and private configuration'
      const response = await GET()
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'Unauthorized' })
      assert.equal(state.auth.mock.callCount(), 1)
      assert.equal(state.sql.mock.callCount(), 0)
    })
  }

  for (const count of [42, 0]) {
    test(`returns healthy diagnostics when the contact count is ${count}`, async () => {
      state.sql = mock.fn(async () => [{ n: count }])
      const startedAt = Date.now()
      const response = await GET()
      const finishedAt = Date.now()
      const body = await response.json()
      assert.equal(response.status, 200)
      assert.equal(body.ok, true)
      assert.deepEqual(body.database, {
        configured: true, host: 'db.example.test', name: 'crm', user: 'reader',
        reachable: true, contacts: count, error: null,
      })
      assert.deepEqual(body.deployment, { env: null, commit: null, region: null })
      const checkedAt = Date.parse(body.checkedAt)
      assert.ok(checkedAt >= startedAt && checkedAt <= finishedAt, 'checkedAt must describe this request')
      assert.equal(new Date(checkedAt).toISOString(), body.checkedAt)
      assert.ok(!JSON.stringify(body).includes('unit-test-secret'))
      assert.ok(!JSON.stringify(body).includes(GOOD))
      assert.equal(state.auth.mock.callCount(), 1)
      assert.equal(state.sql.mock.callCount(), 1)
      const [strings, ...values] = state.sql.mock.calls[0].arguments
      assert.equal(strings.join('').replace(/\s+/g, ' ').trim(), 'SELECT count(*)::int AS n FROM contacts')
      assert.deepEqual(values, [])
    })
  }

  test('reports sanitized connection metadata and abbreviated deployment details', async () => {
    process.env.DATABASE_URL = ' PSQL\t\'postgres://reader%40team:p%40ssword@db.example.test:5433/sales%20db?sslmode=require\'\n'
    process.env.VERCEL_ENV = 'production'
    process.env.VERCEL_GIT_COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678'
    process.env.VERCEL_REGION = 'iad1'
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.deepEqual(body.database, {
      configured: true, host: 'db.example.test', name: 'sales db', user: 'reader@team',
      reachable: true, contacts: 42, error: null,
    })
    assert.deepEqual(body.deployment, { env: 'production', commit: '1234567', region: 'iad1' })
    assert.ok(!JSON.stringify(body).includes('p%40ssword'))
    assert.ok(!JSON.stringify(body).includes('p@ssword'))
    assert.equal(state.sql.mock.callCount(), 1)
  })

  for (const [label, raw, message] of [
    ['unset', undefined, /DATABASE_URL environment variable is not set/],
    ['empty', '', /not set/],
    ['whitespace', ' \n\t', /not set/],
    ['empty quoted snippet', 'psql ""', /not set/],
    ['malformed', 'not a url', /not a valid URL/],
    ['a non-Postgres protocol', 'https://reader:secret@db.example.test/crm', /must start with postgresql/],
    ['missing the user', 'postgresql://db.example.test/crm', /missing the user, host, or database/],
    ['missing the database', 'postgresql://reader:secret@db.example.test/', /missing the user, host, or database/],
  ]) {
    test(`returns 503 without querying when DATABASE_URL is ${label}`, async () => {
      if (raw === undefined) delete process.env.DATABASE_URL
      else process.env.DATABASE_URL = raw
      const response = await GET()
      const body = await response.json()
      assert.equal(response.status, 503)
      assert.equal(body.ok, false)
      const { error, ...database } = body.database
      assert.deepEqual(database, UNCONFIGURED)
      assert.match(error, message)
      assert.equal(state.sql.mock.callCount(), 0)
      assert.ok(!JSON.stringify(body).includes('reader:secret@'))
    })
  }

  test('returns 503 with redacted top-level and source errors when the query fails', async () => {
    state.sql = mock.fn(async () => {
      throw Object.assign(new Error(`connection failed: ${GOOD}`), {
        sourceError: new Error('retry: postgres://backup:secr@et@replica.example.test/crm?sslmode=require'),
      })
    })
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 503)
    assert.equal(body.ok, false)
    assert.deepEqual(body.database, {
      configured: true, host: 'db.example.test', name: 'crm', user: 'reader',
      reachable: false, contacts: null,
      error: 'connection failed: postgresql://reader:***@db.example.test/crm?sslmode=require: retry: postgres://backup:***@replica.example.test/crm?sslmode=require',
    })
    assert.deepEqual(body.deployment, { env: null, commit: null, region: null })
    assert.ok(!JSON.stringify(body).includes('unit-test-secret'))
    assert.ok(!JSON.stringify(body).includes('secr@et'))
    assert.equal(state.sql.mock.callCount(), 1)
  })

  test('handles a rejected string value without leaking its connection password', async () => {
    state.sql = mock.fn(async () => { throw `connection failed: ${GOOD}` })
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 503)
    assert.equal(body.ok, false)
    assert.equal(body.database.configured, true)
    assert.equal(body.database.reachable, false)
    assert.equal(body.database.contacts, null)
    assert.equal(body.database.error, 'connection failed: postgresql://reader:***@db.example.test/crm?sslmode=require')
  })

  test('recovers from a query failure on the next request without retaining the error', async () => {
    let attempts = 0
    state.sql = mock.fn(async () => {
      if (attempts++ === 0) throw new Error('temporary outage')
      return [{ n: 0 }]
    })
    const failed = await GET()
    assert.equal(failed.status, 503)
    assert.equal((await failed.json()).database.error, 'temporary outage')

    const recovered = await GET()
    const body = await recovered.json()
    assert.equal(recovered.status, 200)
    assert.equal(body.ok, true)
    assert.equal(body.database.reachable, true)
    assert.equal(body.database.contacts, 0)
    assert.equal(body.database.error, null)
    assert.equal(state.sql.mock.callCount(), 2)
  })
})
