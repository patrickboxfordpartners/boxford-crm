import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, describe, mock, test } from 'node:test'
import { __setSql } from '../contacts-import/stubs/db.mjs'
import { __setUserId } from '../contacts-import/stubs/clerk.mjs'

const GOOD = 'postgresql://health_reader:private-password@db.example.test:5432/crm?sslmode=require'
const routeUrl = new URL('../../app/api/health/route.ts', import.meta.url).href
// Wrap the shared Clerk fixture so authentication can also reject in a test.
const authStubUrl = `data:text/javascript,${encodeURIComponent(`
  import { mock } from 'node:test'
  import { auth as fixtureAuth } from ${JSON.stringify(new URL('../contacts-import/stubs/clerk.mjs', import.meta.url).href)}
  export const auth = mock.fn(fixtureAuth)
`)}`
const { auth } = await import(authStubUrl)
const dependencies = new Map([
  ['next/server', new URL('../contacts-import/stubs/next-server.mjs', import.meta.url).href],
  ['@clerk/nextjs/server', authStubUrl],
  ['@/lib/db', new URL('../contacts-import/stubs/db.mjs', import.meta.url).href],
  ['@/lib/db-config', new URL('../../lib/db-config.ts', import.meta.url).href],
])

// Use the existing route fixtures, keeping the real URL parser and error redactor.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = context.parentURL === routeUrl ? dependencies.get(specifier) : undefined
    return url ? { url, shortCircuit: true } : nextResolve(specifier, context)
  },
})
const { GET } = await import('../../app/api/health/route.ts').finally(() => hooks.deregister())

describe('GET /api/health', { concurrency: false }, () => {
  const envKeys = ['DATABASE_URL', 'VERCEL_ENV', 'VERCEL_GIT_COMMIT_SHA', 'VERCEL_REGION'] as const
  let query = mock.fn(async (..._args: unknown[]) => [{ n: 42 }])

  beforeEach((t) => {
    const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]))
    t.after(() => {
      for (const key of envKeys) {
        if (previousEnv[key] === undefined) delete process.env[key]
        else process.env[key] = previousEnv[key]
      }
      __setUserId('user_test')
      __setSql(async () => { throw new Error('sql stub not configured') })
    })
    for (const key of envKeys) delete process.env[key]
    process.env.DATABASE_URL = GOOD
    __setUserId('user_health_test')
    auth.mock.resetCalls()
    query = mock.fn(async (..._args: unknown[]) => [{ n: 42 }])
    __setSql(query)
  })

  test('returns only Unauthorized to signed-out callers, without querying the database', async () => {
    __setUserId(null)
    for (const raw of [GOOD, 'not a URL']) {
      process.env.DATABASE_URL = raw
      const response = await GET()
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'Unauthorized' })
    }
    assert.equal(query.mock.callCount(), 0)
  })

  test('propagates authentication failures without querying the database', async () => {
    const failure = new Error('authentication service unavailable')
    auth.mock.mockImplementationOnce(async () => { throw failure })
    await assert.rejects(GET(), (error: unknown) => {
      assert.equal(error, failure)
      return true
    })
    assert.equal(auth.mock.callCount(), 1)
    assert.equal(query.mock.callCount(), 0)
  })

  test('returns healthy diagnostics, deployment metadata, and a timestamp without the password', async () => {
    process.env.VERCEL_ENV = 'preview'
    process.env.VERCEL_GIT_COMMIT_SHA = '0123456789abcdef'
    process.env.VERCEL_REGION = 'iad1'
    const before = Date.now()
    const response = await GET()
    const after = Date.now()
    const body = await response.json()

    assert.equal(response.status, 200)
    assert.equal(body.ok, true)
    assert.deepEqual(body.database, {
      configured: true,
      host: 'db.example.test',
      name: 'crm',
      user: 'health_reader',
      reachable: true,
      contacts: 42,
      error: null,
    })
    assert.deepEqual(body.deployment, { env: 'preview', commit: '0123456', region: 'iad1' })
    assert.equal(new Date(body.checkedAt).toISOString(), body.checkedAt)
    assert.ok(Date.parse(body.checkedAt) >= before && Date.parse(body.checkedAt) <= after)
    assert.ok(!JSON.stringify(body).includes('private-password'))
    assert.ok(!JSON.stringify(body).includes(GOOD))
    assert.equal(query.mock.callCount(), 1)
    const [strings, ...values] = query.mock.calls[0].arguments as [TemplateStringsArray, ...unknown[]]
    assert.equal(strings.join(''), 'SELECT count(*)::int AS n FROM contacts')
    assert.deepEqual(values, [])
  })

  test('treats an empty contacts table as healthy and missing deployment metadata as null', async () => {
    query.mock.mockImplementation(async () => [{ n: 0 }])
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.equal(body.ok, true)
    assert.equal(body.database.reachable, true)
    assert.equal(body.database.contacts, 0)
    assert.equal(body.database.error, null)
    assert.deepEqual(body.deployment, { env: null, commit: null, region: null })
    assert.equal(query.mock.callCount(), 1)
  })

  test('accepts dashboard wrappers and decodes connection metadata', async () => {
    process.env.DATABASE_URL = ' PSQL "postgres://health%40reader:private-password@db.example.test/tenant%20db"\n'
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.equal(body.database.configured, true)
    assert.equal(body.database.host, 'db.example.test')
    assert.equal(body.database.name, 'tenant db')
    assert.equal(body.database.user, 'health@reader')
    assert.equal(query.mock.callCount(), 1)
    assert.ok(!JSON.stringify(body).includes('private-password'))
  })

  test('returns unavailable diagnostics for missing or invalid configuration without running SQL', async (t) => {
    for (const [label, raw, message] of [
      ['unset', undefined, /not set/],
      ['empty', '', /not set/],
      ['whitespace', ' \t\n ', /not set/],
      ['invalid URL', 'not a URL with private-password', /not a valid URL/],
      ['unsupported protocol', 'https://reader:private-password@db.example.test/crm', /must start with postgresql/],
      ['missing username', 'postgresql://db.example.test/crm', /missing the user, host, or database/],
      ['missing database', 'postgresql://reader:private-password@db.example.test/', /missing the user, host, or database/],
      ['invalid encoding', 'postgresql://reader:private-password@db.example.test/crm%ZZ', /URI malformed/],
      ['invalid username encoding', 'postgresql://reader%ZZ:private-password@db.example.test/crm', /URI malformed/],
    ] as const) {
      await t.test(label, async () => {
        if (raw === undefined) delete process.env.DATABASE_URL
        else process.env.DATABASE_URL = raw
        const response = await GET()
        const body = await response.json()
        assert.equal(response.status, 503)
        assert.equal(body.ok, false)
        assert.match(body.database.error, message)
        assert.deepEqual(body.database, {
          configured: false, host: null, name: null, user: null,
          reachable: false, contacts: null, error: body.database.error,
        })
        assert.equal(query.mock.callCount(), 0)
        assert.ok(!JSON.stringify(body).includes('private-password'))
      })
    }
  })

  test('preserves parsed metadata when a query fails and redacts both error messages', async () => {
    query.mock.mockImplementation(async () => {
      throw Object.assign(new Error(`primary failed: ${GOOD}`), {
        sourceError: new Error('backup failed: postgres://backup:back@up@backup.example.test/crm'),
      })
    })
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 503)
    assert.equal(body.ok, false)
    assert.deepEqual(body.database, {
      configured: true,
      host: 'db.example.test',
      name: 'crm',
      user: 'health_reader',
      reachable: false,
      contacts: null,
      error: 'primary failed: postgresql://health_reader:***@db.example.test:5432/crm?sslmode=require: ' +
        'backup failed: postgres://backup:***@backup.example.test/crm',
    })
    assert.equal(query.mock.callCount(), 1)
    assert.ok(!JSON.stringify(body).includes('private-password'))
    assert.ok(!JSON.stringify(body).includes('back@up'))
  })

  test('handles a non-Error query rejection without leaking its connection password', async () => {
    query.mock.mockImplementation(async () => { throw `connection refused: ${GOOD}` })
    const response = await GET()
    const body = await response.json()
    assert.equal(response.status, 503)
    assert.equal(body.ok, false)
    assert.equal(body.database.configured, true)
    assert.equal(body.database.reachable, false)
    assert.equal(body.database.contacts, null)
    assert.equal(body.database.error, 'connection refused: postgresql://health_reader:***@db.example.test:5432/crm?sslmode=require')
  })

  test('recomputes diagnostics after a failed request when the next query succeeds', async () => {
    query.mock.mockImplementationOnce(async () => { throw new Error('temporary connection failure') })
    const failed = await GET()
    assert.equal(failed.status, 503)
    assert.equal((await failed.json()).database.error, 'temporary connection failure')

    const recovered = await GET()
    const body = await recovered.json()
    assert.equal(recovered.status, 200)
    assert.equal(body.ok, true)
    assert.equal(body.database.contacts, 42)
    assert.equal(body.database.error, null)
    assert.equal(query.mock.callCount(), 2)
  })

  test('reports synchronous database failures with deployment metadata and a check timestamp', async () => {
    process.env.VERCEL_ENV = 'production'
    process.env.VERCEL_GIT_COMMIT_SHA = 'abc123'
    process.env.VERCEL_REGION = 'sfo1'
    query.mock.mockImplementation(() => { throw new Error(`initialization failed: ${GOOD}`) })
    const before = Date.now()
    const response = await GET()
    const after = Date.now()
    const body = await response.json()

    assert.equal(response.status, 503)
    assert.equal(body.ok, false)
    assert.deepEqual(body.database, {
      configured: true,
      host: 'db.example.test',
      name: 'crm',
      user: 'health_reader',
      reachable: false,
      contacts: null,
      error: 'initialization failed: postgresql://health_reader:***@db.example.test:5432/crm?sslmode=require',
    })
    assert.deepEqual(body.deployment, { env: 'production', commit: 'abc123', region: 'sfo1' })
    assert.equal(new Date(body.checkedAt).toISOString(), body.checkedAt)
    assert.ok(Date.parse(body.checkedAt) >= before && Date.parse(body.checkedAt) <= after)
    assert.equal(query.mock.callCount(), 1)
    assert.ok(!JSON.stringify(body).includes('private-password'))
  })

  test('clears previous metadata on invalid configuration and recovers after it is corrected', async () => {
    const healthy = await GET()
    assert.equal(healthy.status, 200)
    assert.equal(query.mock.callCount(), 1)

    delete process.env.DATABASE_URL
    const unavailable = await GET()
    const unavailableBody = await unavailable.json()
    assert.equal(unavailable.status, 503)
    assert.equal(unavailableBody.ok, false)
    assert.match(unavailableBody.database.error, /DATABASE_URL environment variable is not set/)
    assert.deepEqual(unavailableBody.database, {
      configured: false, host: null, name: null, user: null,
      reachable: false, contacts: null, error: unavailableBody.database.error,
    })
    assert.equal(query.mock.callCount(), 1)

    process.env.DATABASE_URL = 'postgres://backup@backup.example.test/archive'
    const recovered = await GET()
    const body = await recovered.json()
    assert.equal(recovered.status, 200)
    assert.equal(body.ok, true)
    assert.deepEqual(body.database, {
      configured: true,
      host: 'backup.example.test',
      name: 'archive',
      user: 'backup',
      reachable: true,
      contacts: 42,
      error: null,
    })
    assert.equal(query.mock.callCount(), 2)
  })
})
