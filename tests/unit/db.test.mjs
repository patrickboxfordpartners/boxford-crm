// Run: node --experimental-strip-types --test tests/unit/db.test.mjs
import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, mock, test } from 'node:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const GOOD = 'postgresql://reader:unit-test-secret@db.example.test/crm?sslmode=require'

describe('database client configuration', { concurrency: 1 }, () => {
  let dir
  let setFactory
  let factory
  let client
  let moduleId = 0

  before(async () => {
    // Follow the admin-migrate tests: change only imports in a temporary copy,
    // keeping the real DB module and parser while replacing the Neon boundary.
    dir = mkdtempSync(join(tmpdir(), 'db-config-unit-'))
    writeFileSync(join(dir, 'neon.mjs'), `
      let factory
      export function setFactory(fn) { factory = fn }
      export function neon(url) { return factory(url) }
    `)
    const source = readFileSync(new URL('../../lib/db.ts', import.meta.url), 'utf8')
      .replace("from '@neondatabase/serverless'", "from './neon.mjs'")
      .replace("from '@/lib/db-config'", `from '${new URL('../../lib/db-config.ts', import.meta.url).href}'`)
    writeFileSync(join(dir, 'db.ts'), source)
    ;({ setFactory } = await import(pathToFileURL(join(dir, 'neon.mjs')).href))
  })

  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
  })

  beforeEach((t) => {
    const previous = process.env.DATABASE_URL
    t.after(() => {
      if (previous === undefined) delete process.env.DATABASE_URL
      else process.env.DATABASE_URL = previous
    })
    delete process.env.DATABASE_URL
    client = mock.fn(async () => [{ id: 'contact-1' }])
    factory = mock.fn(() => client)
    setFactory(factory)
  })

  async function loadSql() {
    // Each test gets a fresh module cache, as a new server process would.
    // Return the module namespace: returning the SQL proxy from an async helper
    // would probe its `then` property and initialize the client prematurely.
    return import(`${pathToFileURL(join(dir, 'db.ts')).href}?test=${++moduleId}`)
  }

  test('can be imported without DATABASE_URL or initializing Neon', async () => {
    const { sql } = await loadSql()
    assert.equal(typeof sql, 'function')
    assert.equal(factory.mock.callCount(), 0)
  })

  for (const [label, raw] of [
    ['a clean URL', GOOD],
    ['surrounding whitespace', ` \t${GOOD}\n`],
    ['a quoted URL', `"${GOOD}"`],
    ['a dashboard psql snippet', `PSQL\t'${GOOD}'\r\n`],
  ]) {
    test(`passes the normalized URL to Neon for ${label}`, async () => {
      process.env.DATABASE_URL = raw
      const { sql } = await loadSql()
      const result = await sql`SELECT id FROM contacts WHERE id = ${'contact-1'}`

      assert.deepEqual(result, [{ id: 'contact-1' }])
      assert.equal(factory.mock.callCount(), 1)
      assert.deepEqual(factory.mock.calls[0].arguments, [GOOD])
      assert.equal(client.mock.callCount(), 1)
      const [strings, id] = client.mock.calls[0].arguments
      assert.deepEqual([...strings], ['SELECT id FROM contacts WHERE id = ', ''])
      assert.deepEqual([...strings.raw], [...strings])
      assert.equal(id, 'contact-1')
    })
  }

  for (const [label, raw, message] of [
    ['unset', undefined, /DATABASE_URL environment variable is not set/],
    ['empty', '', /not set/],
    ['only whitespace', ' \n\t', /not set/],
    ['malformed', 'not a url', /not a valid URL/],
    ['the wrong protocol', 'https://reader:secret@db.example.test/crm', /must start with postgresql/],
    ['missing a database', 'postgresql://reader:secret@db.example.test/', /missing the user, host, or database/],
  ]) {
    test(`rejects ${label} configuration before calling Neon`, async () => {
      if (raw !== undefined) process.env.DATABASE_URL = raw
      const { sql } = await loadSql()
      assert.throws(() => sql`SELECT 1`, message)
      assert.throws(() => sql.query, message)
      assert.equal(factory.mock.callCount(), 0)
      assert.equal(client.mock.callCount(), 0)
    })
  }

  test('can initialize after an invalid configuration is corrected', async () => {
    process.env.DATABASE_URL = 'not a url'
    const { sql } = await loadSql()
    assert.throws(() => sql`SELECT 1`, /not a valid URL/)
    process.env.DATABASE_URL = `psql '${GOOD}'`
    assert.deepEqual(await sql`SELECT 1`, [{ id: 'contact-1' }])
    assert.equal(factory.mock.callCount(), 1)
    assert.deepEqual(factory.mock.calls[0].arguments, [GOOD])
  })

  test('uses the validated connection for property-based queries too', async () => {
    process.env.DATABASE_URL = ` '${GOOD}' `
    client.query = mock.fn(function (text, values) {
      assert.equal(this, client)
      return Promise.resolve([{ text, values }])
    })
    const { sql } = await loadSql()
    assert.deepEqual(await sql.query('SELECT $1::int', [7]), [{ text: 'SELECT $1::int', values: [7] }])
    assert.equal(factory.mock.callCount(), 1)
    assert.deepEqual(factory.mock.calls[0].arguments, [GOOD])
    assert.equal(client.query.mock.callCount(), 1)
  })

  test('reuses the successfully initialized client across both query APIs', async () => {
    process.env.DATABASE_URL = GOOD
    client.query = mock.fn(async () => [{ n: 0 }])
    const { sql } = await loadSql()
    await sql`SELECT 1`
    process.env.DATABASE_URL = 'invalid after initialization'
    await sql.query('SELECT 2')
    await sql`SELECT 3`
    assert.equal(factory.mock.callCount(), 1)
    assert.equal(client.mock.callCount(), 2)
    assert.equal(client.query.mock.callCount(), 1)
  })

  test('retries initialization when Neon itself fails to create a client', async () => {
    process.env.DATABASE_URL = `psql '${GOOD}'`
    const error = new Error('client initialization failed')
    factory.mock.mockImplementationOnce(() => { throw error })
    const { sql } = await loadSql()
    assert.throws(() => sql`SELECT 1`, (actual) => actual === error)
    assert.deepEqual(await sql`SELECT 1`, [{ id: 'contact-1' }])
    assert.equal(factory.mock.callCount(), 2)
    for (const call of factory.mock.calls) assert.deepEqual(call.arguments, [GOOD])
  })
})
