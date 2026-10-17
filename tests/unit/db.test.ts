import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { after, beforeEach, describe, test } from 'node:test'

const GOOD = 'postgresql://reader:private-password@db.example.test/crm?sslmode=require'
const dbUrl = new URL('../../lib/db.ts', import.meta.url).href
// An in-memory Neon module keeps these unit tests independent of installed
// packages and credentials, while exercising the real lazy database client.
const neonStubUrl = `data:text/javascript,${encodeURIComponent(`
  import { mock } from 'node:test'
  export const client = mock.fn(async (...args) => ({ args }))
  export const neon = mock.fn(() => client)
`)}`
const { neon, client } = await import(neonStubUrl)
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.split('?')[0] === dbUrl) {
      if (specifier === '@neondatabase/serverless') return { url: neonStubUrl, shortCircuit: true }
      if (specifier === '@/lib/db-config') {
        return { url: new URL('../../lib/db-config.ts', import.meta.url).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  },
})
after(() => hooks.deregister())

let moduleId = 0
async function freshDb() {
  // Each module instance owns a fresh cached connection.
  return import(`${dbUrl}?test=${++moduleId}`)
}

describe('database client configuration', { concurrency: false }, () => {
  beforeEach((t) => {
    const previousUrl = process.env.DATABASE_URL
    t.after(() => {
      if (previousUrl === undefined) delete process.env.DATABASE_URL
      else process.env.DATABASE_URL = previousUrl
    })
    delete process.env.DATABASE_URL
    neon.mock.resetCalls()
    neon.mock.mockImplementation(() => client)
    client.mock.resetCalls()
  })

  test('can be imported without DATABASE_URL and creates no connection until used', async () => {
    const { sql } = await freshDb()
    assert.equal(typeof sql, 'function')
    assert.equal(neon.mock.callCount(), 0)
    assert.equal(client.mock.callCount(), 0)
    assert.throws(() => sql`SELECT 1`, /DATABASE_URL environment variable is not set/)
    assert.equal(neon.mock.callCount(), 0)
  })

  test('passes normalized dashboard pastes to Neon and forwards tagged query arguments', async (t) => {
    for (const [label, raw] of [
      ['clean', GOOD],
      ['whitespace', ` \t${GOOD}\r\n`],
      ['single quotes', `'${GOOD}'`],
      ['double quotes', `"${GOOD}"`],
      ['psql snippet', `psql '${GOOD}'`],
      ['uppercase command', ` PSQL\t"${GOOD}"\n`],
    ]) {
      await t.test(label, async () => {
        neon.mock.resetCalls()
        client.mock.resetCalls()
        process.env.DATABASE_URL = raw
        const { sql } = await freshDb()
        const result = await sql`SELECT ${123}::int AS n`
        assert.equal(neon.mock.callCount(), 1)
        assert.deepEqual(neon.mock.calls[0].arguments, [GOOD])
        assert.equal(client.mock.callCount(), 1)
        const [strings, ...values] = client.mock.calls[0].arguments
        assert.deepEqual([...strings], ['SELECT ', '::int AS n'])
        assert.deepEqual([...strings.raw], ['SELECT ', '::int AS n'])
        assert.deepEqual(values, [123])
        assert.deepEqual(result, { args: [strings, 123] })
      })
    }
  })

  test('rejects invalid configuration before calling Neon', async (t) => {
    for (const [label, raw, message] of [
      ['unset', undefined, /not set/],
      ['empty', '', /not set/],
      ['whitespace', ' \t\n', /not set/],
      ['invalid URL', 'not a URL', /not a valid URL/],
      ['unsupported protocol', 'https://reader:private-password@db.example.test/crm', /must start with postgresql/],
      ['missing username', 'postgresql://db.example.test/crm', /missing the user, host, or database/],
      ['missing database', 'postgresql://reader:private-password@db.example.test/', /missing the user, host, or database/],
    ] as const) {
      await t.test(label, async () => {
        if (raw === undefined) delete process.env.DATABASE_URL
        else process.env.DATABASE_URL = raw
        const { sql } = await freshDb()
        assert.throws(() => sql`SELECT 1`, message)
        assert.equal(neon.mock.callCount(), 0)
        assert.equal(client.mock.callCount(), 0)
      })
    }
  })

  test('retries validation on the same proxy after configuration is corrected', async () => {
    process.env.DATABASE_URL = 'not a URL'
    const { sql } = await freshDb()
    assert.throws(() => sql`SELECT 1`, /not a valid URL/)
    assert.equal(neon.mock.callCount(), 0)

    process.env.DATABASE_URL = `psql '${GOOD}'`
    await sql`SELECT 1`
    assert.equal(neon.mock.callCount(), 1)
    assert.deepEqual(neon.mock.calls[0].arguments, [GOOD])
    assert.equal(client.mock.callCount(), 1)
  })

  test('retries Neon initialization on the same proxy after initialization fails', async () => {
    process.env.DATABASE_URL = GOOD
    let attempts = 0
    neon.mock.mockImplementation(() => {
      attempts += 1
      if (attempts === 1) throw new Error('initialization failed')
      return client
    })

    const { sql } = await freshDb()
    assert.throws(() => sql`SELECT 1`, /initialization failed/)
    await sql`SELECT 1`
    assert.equal(neon.mock.callCount(), 2)
    assert.deepEqual(neon.mock.calls[1].arguments, [GOOD])
    assert.equal(client.mock.callCount(), 1)
  })

  test('also validates and normalizes the URL when accessing a client method', async () => {
    const { sql } = await freshDb()
    assert.throws(() => sql.query, /DATABASE_URL environment variable is not set/)
    assert.equal(neon.mock.callCount(), 0)

    const queryClient = {
      query(text: string, params: unknown[]) {
        assert.equal(this, queryClient)
        return { text, params }
      },
    }
    neon.mock.mockImplementation(() => queryClient)
    process.env.DATABASE_URL = ` "${GOOD}"\n`
    assert.deepEqual(sql.query('SELECT $1::int', [7]), { text: 'SELECT $1::int', params: [7] })
    assert.equal(neon.mock.callCount(), 1)
    assert.deepEqual(neon.mock.calls[0].arguments, [GOOD])
  })

  test('reuses the initialized connection across queries without revalidating the environment', async () => {
    process.env.DATABASE_URL = GOOD
    const { sql } = await freshDb()
    await sql`SELECT ${1}`
    process.env.DATABASE_URL = 'not a URL'
    await sql`SELECT ${2}`
    assert.equal(neon.mock.callCount(), 1)
    assert.deepEqual(neon.mock.calls[0].arguments, [GOOD])
    assert.equal(client.mock.callCount(), 2)
    assert.equal(client.mock.calls[1].arguments[1], 2)
  })

  test('keeps SQL-like strings and nullable or structured values as query parameters', async () => {
    process.env.DATABASE_URL = GOOD
    const { sql } = await freshDb()
    const input = "'; DROP TABLE contacts; --"
    const payload = { name: 'Example', tags: ['health', 'test'] }
    await sql`SELECT ${input}::text, ${null}::text, ${false}::boolean, ${0}::int, ${payload}::jsonb`

    assert.equal(client.mock.callCount(), 1)
    const [strings, ...values] = client.mock.calls[0].arguments
    assert.deepEqual([...strings], ['SELECT ', '::text, ', '::text, ', '::boolean, ', '::int, ', '::jsonb'])
    assert.deepEqual(values, [input, null, false, 0, payload])
    assert.equal(values[4], payload)
    assert.ok(!strings.join('').includes(input))
  })

  test('preserves a query rejection and reuses the initialized client on the next call', async () => {
    process.env.DATABASE_URL = GOOD
    const failure = new Error('temporary query failure')
    client.mock.mockImplementationOnce(async () => { throw failure })
    const { sql } = await freshDb()

    await assert.rejects(sql`SELECT ${1}`, (error: unknown) => {
      assert.equal(error, failure)
      return true
    })

    delete process.env.DATABASE_URL
    const result = await sql`SELECT ${2}`
    assert.equal(neon.mock.callCount(), 1)
    assert.equal(client.mock.callCount(), 2)
    assert.equal(result.args[1], 2)
  })

  test('returns client properties unchanged, including symbol keys and missing properties', async () => {
    process.env.DATABASE_URL = GOOD
    const options = { fullResults: false }
    const symbol = Symbol('client metadata')
    const queryClient = Object.assign(() => [], { options, [symbol]: 'metadata' })
    neon.mock.mockImplementation(() => queryClient)
    const { sql } = await freshDb()

    assert.equal(Reflect.get(sql, 'options'), options)
    assert.equal(Reflect.get(sql, symbol), 'metadata')
    assert.equal(Reflect.get(sql, 'missingProperty'), undefined)
    assert.equal(neon.mock.callCount(), 1)
    assert.deepEqual(neon.mock.calls[0].arguments, [GOOD])
  })

  test('binds detached methods and shares a client initialized by property access with tagged queries', async () => {
    process.env.DATABASE_URL = GOOD
    const queryClient = Object.assign((...args: unknown[]) => ({ args }), {
      query(text: string, params: unknown[]) {
        assert.equal(this, queryClient)
        return { text, params }
      },
    })
    neon.mock.mockImplementation(() => queryClient)
    const { sql } = await freshDb()
    const query = sql.query
    assert.equal(neon.mock.callCount(), 1)

    delete process.env.DATABASE_URL
    assert.deepEqual(query('SELECT $1::int', [7]), { text: 'SELECT $1::int', params: [7] })
    const result = await sql`SELECT ${8}::int`
    assert.equal(result.args[1], 8)
    assert.equal(neon.mock.callCount(), 1)
  })

  test('retries initialization after a property read fails using the corrected configuration', async () => {
    process.env.DATABASE_URL = GOOD
    const failure = new Error('initialization failed')
    neon.mock.mockImplementationOnce(() => { throw failure })
    const { sql } = await freshDb()
    assert.throws(() => sql.query, (error: unknown) => {
      assert.equal(error, failure)
      return true
    })

    const replacement = 'postgres://reader:replacement-password@backup.example.test/archive'
    process.env.DATABASE_URL = replacement
    await sql`SELECT 1`
    assert.equal(neon.mock.callCount(), 2)
    assert.deepEqual(neon.mock.calls[0].arguments, [GOOD])
    assert.deepEqual(neon.mock.calls[1].arguments, [replacement])
    assert.equal(client.mock.callCount(), 1)
  })
})
