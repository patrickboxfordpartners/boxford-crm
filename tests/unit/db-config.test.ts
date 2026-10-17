import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  describeDbError,
  parseDatabaseUrl,
  redactConnectionStrings,
  sanitizeDatabaseUrl,
} from '../../lib/db-config.ts'

const GOOD = 'postgresql://neondb_owner:s3cret@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'

test('accepts a clean Neon connection string', () => {
  const info = parseDatabaseUrl(GOOD)
  assert.equal(info.url, GOOD)
  assert.equal(info.host, 'ep-example-pooler.us-east-2.aws.neon.tech')
  assert.equal(info.database, 'neondb')
  assert.equal(info.user, 'neondb_owner')
})

test('tolerates values pasted from the Neon dashboard psql snippet or wrapped in quotes', () => {
  assert.equal(sanitizeDatabaseUrl(`psql '${GOOD}'`), GOOD)
  assert.equal(sanitizeDatabaseUrl(`"${GOOD}"\n`), GOOD)
  assert.equal(sanitizeDatabaseUrl(`  ${GOOD}  `), GOOD)
  assert.equal(parseDatabaseUrl(`psql '${GOOD}'`).url, GOOD)
})

test('explains a missing or malformed DATABASE_URL', () => {
  assert.throws(() => parseDatabaseUrl(undefined), /DATABASE_URL environment variable is not set/)
  assert.throws(() => parseDatabaseUrl(''), /not set/)
  assert.throws(() => parseDatabaseUrl('not a url'), /not a valid URL/)
  assert.throws(() => parseDatabaseUrl('https://example.com/db'), /must start with postgresql/)
  assert.throws(() => parseDatabaseUrl('postgresql://host.tld/'), /missing the user, host, or database/)
})

test('never leaks credentials in error details', () => {
  assert.equal(
    redactConnectionStrings(`failed for ${GOOD}`),
    'failed for postgresql://neondb_owner:***@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
  )
  const err = new Error(`Error connecting to database: ${GOOD}`)
  ;(err as Error & { sourceError?: Error }).sourceError = new Error('getaddrinfo ENOTFOUND')
  const described = describeDbError(err)
  assert.ok(!described.includes('s3cret'))
  assert.ok(described.includes('getaddrinfo ENOTFOUND'))
  assert.equal(describeDbError('plain string'), 'plain string')
})

test('redacts passwords containing @ while preserving the host and URL suffix', () => {
  const password = 's3cr@t@value'
  const host = 'ep-example-pooler.us-east-2.aws.neon.tech'
  for (const suffix of ['', '/neondb@primary?sslmode=require', '?application_name=reader@example.com', '#reader@example.com']) {
    const redacted = redactConnectionStrings(`failed for postgresql://neondb_owner:${password}@${host}${suffix}`)
    assert.equal(redacted, `failed for postgresql://neondb_owner:***@${host}${suffix}`)
    assert.ok(!redacted.includes(password))
  }
})

test('normalizes empty values and empty dashboard snippets to an empty string', () => {
  for (const raw of [undefined, null, '', ' \t\n ', "  ''  ", '""', 'psql ""']) {
    assert.equal(sanitizeDatabaseUrl(raw), '', `input: ${JSON.stringify(raw)}`)
    assert.throws(() => parseDatabaseUrl(raw), /DATABASE_URL environment variable is not set/)
  }
})

test('handles case-insensitive psql commands, tabs, and quoted inner whitespace', () => {
  for (const raw of [
    ` \tPSQL\t'${GOOD}'\r\n`,
    `psql "  ${GOOD}  "`,
    `'${GOOD}'`,
  ]) {
    assert.equal(sanitizeDatabaseUrl(raw), GOOD)
    assert.equal(parseDatabaseUrl(raw).url, GOOD)
    assert.equal(sanitizeDatabaseUrl(sanitizeDatabaseUrl(raw)), GOOD)
  }
})

test('accepts postgres URLs and decodes metadata without changing the connection URL', () => {
  const url = 'postgres://reader%40team:p%40ss%3Aword@db.example.test:5433/sales%20%26%20ops?sslmode=require&application_name=health'
  assert.deepEqual(parseDatabaseUrl(`psql '${url}'`), {
    url,
    host: 'db.example.test',
    database: 'sales & ops',
    user: 'reader@team',
  })
})

test('accepts passwordless URLs without confusing the port with the hostname', () => {
  const url = 'postgresql://reader@localhost:5432/crm'
  assert.deepEqual(parseDatabaseUrl(url), {
    url,
    host: 'localhost',
    database: 'crm',
    user: 'reader',
  })
})

for (const [label, url] of [
  ['user', 'postgresql://db.example.test/crm'],
  ['host', 'postgresql:///crm'],
  ['database path', 'postgresql://reader:secret@db.example.test'],
  ['database name', 'postgresql://reader:secret@db.example.test/?sslmode=require'],
]) {
  test(`rejects a URL missing its ${label}`, () => {
    assert.throws(() => parseDatabaseUrl(url), /missing the user, host, or database name/)
  })
}

test('rejects malformed URLs and unsupported protocols without echoing credentials', () => {
  const secret = 'private-test-password'
  for (const [url, expected] of [
    [`postgresql://reader:${secret}@/crm`, /not a valid URL/],
    [`mysql://reader:${secret}@db.example.test/crm`, /must start with postgresql/],
    [`https://reader:${secret}@db.example.test/crm`, /must start with postgresql/],
  ] as const) {
    assert.throws(() => parseDatabaseUrl(url), (error: unknown) => {
      assert.ok(error instanceof Error)
      assert.match(error.message, expected)
      assert.ok(!error.message.includes(secret))
      assert.ok(!error.message.includes(url))
      return true
    })
  }
})

test('redacts every connection string regardless of protocol casing or password encoding', () => {
  const text = 'primary POSTGRES://alice:p%40ss%3Aword@db.example.test:5432/crm?sslmode=require; replica postgresql://bob:other@replica.example.test/crm#read'
  assert.equal(
    redactConnectionStrings(text),
    'primary POSTGRES://alice:***@db.example.test:5432/crm?sslmode=require; replica postgresql://bob:***@replica.example.test/crm#read',
  )
})

test('redacts punctuation in passwords and leaves unrelated error text intact', () => {
  assert.equal(
    redactConnectionStrings('failed: postgres://reader:p:a$$!%40@db.example.test/crm'),
    'failed: postgres://reader:***@db.example.test/crm',
  )
  for (const text of ['', 'getaddrinfo ENOTFOUND db.example.test', 'postgres://reader@db.example.test/crm']) {
    assert.equal(redactConnectionStrings(text), text)
  }
})

test('redacts both the primary error and the underlying database error', () => {
  const error = Object.assign(new Error(`connection failed: ${GOOD}`), {
    sourceError: new Error('retry failed: postgres://backup:an@other@replica.example.test/crm'),
  })
  assert.equal(
    describeDbError(error),
    'connection failed: postgresql://neondb_owner:***@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require: retry failed: postgres://backup:***@replica.example.test/crm',
  )
})

test('does not duplicate a source error already present in the main message', () => {
  const error = Object.assign(new Error('connection failed: socket closed'), {
    sourceError: new Error('socket closed'),
  })
  assert.equal(describeDbError(error), 'connection failed: socket closed')
})

test('ignores empty and non-Error source errors', () => {
  for (const sourceError of [undefined, null, 'private detail', { message: 'private detail' }, new Error('')]) {
    const error = Object.assign(new Error('connection failed'), { sourceError })
    assert.equal(describeDbError(error), 'connection failed')
  }
})

test('formats non-Error thrown values and redacts stringified connection URLs', () => {
  for (const [value, expected] of [
    [undefined, 'undefined'],
    [null, 'null'],
    [42, '42'],
    [false, 'false'],
    [{ toString: () => `failed: ${GOOD}` }, 'failed: postgresql://neondb_owner:***@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'],
    [GOOD, 'postgresql://neondb_owner:***@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'],
  ] as const) {
    assert.equal(describeDbError(value), expected)
  }
})
