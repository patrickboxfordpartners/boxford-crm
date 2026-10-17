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

test('normalizes empty values and dashboard wrappers consistently', () => {
  for (const raw of [undefined, null, '', ' \t\r\n ', "''", '""', "psql ''"]) {
    assert.equal(sanitizeDatabaseUrl(raw), '', `input: ${String(raw)}`)
    assert.throws(() => parseDatabaseUrl(raw), /DATABASE_URL environment variable is not set/)
  }

  for (const raw of [
    `'${GOOD}'`,
    `  PSQL\t"${GOOD}"\r\n`,
    `psql\n  '${GOOD}'`,
    `"  ${GOOD}  "`,
  ]) {
    assert.equal(sanitizeDatabaseUrl(raw), GOOD, `input: ${raw}`)
    assert.equal(sanitizeDatabaseUrl(sanitizeDatabaseUrl(raw)), GOOD)
    assert.equal(parseDatabaseUrl(raw).url, GOOD)
  }
})

test('decodes metadata for postgres URLs without changing the connection string', () => {
  const url = 'postgres://app%40example.com:p%40ss%3Aword@[::1]:5433/tenant%20db?sslmode=require'
  assert.deepEqual(parseDatabaseUrl(url), {
    url,
    host: '[::1]',
    database: 'tenant db',
    user: 'app@example.com',
  })
})

test('allows passwordless URLs and reports the hostname without the port', () => {
  const url = 'postgresql://reader@db.example.test:5432/crm'
  assert.deepEqual(parseDatabaseUrl(url), {
    url,
    host: 'db.example.test',
    database: 'crm',
    user: 'reader',
  })
})

test('validates each required connection component independently', () => {
  for (const raw of [
    'postgresql://db.example.test/crm',
    'postgresql://reader:private-password@db.example.test',
    'postgresql://reader:private-password@db.example.test/',
  ]) {
    assert.throws(() => parseDatabaseUrl(raw), /missing the user, host, or database name/, raw)
  }
  assert.throws(
    () => parseDatabaseUrl('postgresql://reader:private-password@/crm'),
    /DATABASE_URL is not a valid URL/,
  )
})

test('rejects unsupported protocols and malformed input without echoing passwords', () => {
  for (const [raw, message] of [
    ['mysql://reader:private-password@db.example.test/crm', /must start with postgresql/],
    ['https://reader:private-password@db.example.test/crm', /must start with postgresql/],
    ['reader:private-password@db.example.test/crm', /must start with postgresql/],
    ['not a url with private-password', /not a valid URL/],
  ] as const) {
    assert.throws(() => parseDatabaseUrl(raw), (error: unknown) => {
      assert.ok(error instanceof Error)
      assert.match(error.message, message)
      assert.ok(!error.message.includes('private-password'))
      return true
    })
  }
})

test('rejects invalid percent encoding in usernames and database names', () => {
  for (const raw of [
    'postgresql://reader%ZZ:secret@db.example.test/crm',
    'postgresql://reader:secret@db.example.test/crm%ZZ',
  ]) {
    assert.throws(() => parseDatabaseUrl(raw), URIError)
  }
})

test('redacts every connection string in a message, regardless of protocol casing', () => {
  const message = 'primary POSTGRES://reader:p%40ss%2Fword@db.example.test:5432/crm?sslmode=require; ' +
    'fallback postgresql://writer:other:password@backup.example.test/archive#status'
  assert.equal(
    redactConnectionStrings(message),
    'primary POSTGRES://reader:***@db.example.test:5432/crm?sslmode=require; ' +
      'fallback postgresql://writer:***@backup.example.test/archive#status',
  )
})

test('leaves messages without passwords intact and redaction is idempotent', () => {
  for (const message of ['', 'connection refused', 'postgresql://reader@db.example.test/crm']) {
    assert.equal(redactConnectionStrings(message), message)
  }
  const redacted = redactConnectionStrings(GOOD)
  assert.equal(redactConnectionStrings(redacted), redacted)
})

test('redacts credentials in both the top-level error and its source', () => {
  const error = Object.assign(new Error(`primary failed: ${GOOD}`), {
    sourceError: new Error('backup failed: postgres://backup:backup-secret@backup.example.test/crm'),
  })
  assert.equal(
    describeDbError(error),
    'primary failed: postgresql://neondb_owner:***@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require: ' +
      'backup failed: postgres://backup:***@backup.example.test/crm',
  )
})

test('does not duplicate a source message already included in the outer error', () => {
  const error = Object.assign(new Error('connection failed: getaddrinfo ENOTFOUND db.example.test'), {
    sourceError: new Error('getaddrinfo ENOTFOUND db.example.test'),
  })
  assert.equal(describeDbError(error), error.message)
})

test('ignores empty or non-Error sourceError values', () => {
  for (const sourceError of [undefined, null, '', 'not an Error', { message: 'not an Error' }, new Error('')]) {
    assert.equal(describeDbError(Object.assign(new Error('connection failed'), { sourceError })), 'connection failed')
  }
})

test('formats unknown thrown values and still redacts connection strings', () => {
  for (const value of [undefined, null, 503, false]) {
    assert.equal(describeDbError(value), String(value))
  }
  const redacted = 'postgresql://neondb_owner:***@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'
  assert.equal(describeDbError(GOOD), redacted)
  assert.equal(describeDbError({ toString: () => `failed: ${GOOD}` }), `failed: ${redacted}`)
})

test('decodes metadata exactly once and preserves literal plus signs and URL options', () => {
  const url = 'postgresql://reader%252F+team:p%ZZ%40ss@db.example.test:6543/tenant%252F+db%3Farchive%23old?sslmode=require&application_name=health#status'
  assert.deepEqual(parseDatabaseUrl(`psql '${url}'`), {
    url,
    host: 'db.example.test',
    database: 'tenant%2F+db?archive#old',
    user: 'reader%2F+team',
  })
})

test('rejects invalid UTF-8 in otherwise percent-encoded metadata', () => {
  for (const raw of [
    'postgresql://reader%C3%28:secret@db.example.test/crm',
    'postgresql://reader:secret@db.example.test/crm%E0%A4',
  ]) {
    assert.throws(() => parseDatabaseUrl(raw), URIError)
  }
})

test('redacts passwords across lines without changing encoded users or URL suffixes', () => {
  const message = 'primary: postgres://reader%40example.com:first%2Fsecret@[::1]:5433/tenant%20db?application_name=reader@example.com\n' +
    'fallback: postgresql://backup:second@secret@backup.example.test/archive#reader@example.com'
  assert.equal(
    redactConnectionStrings(message),
    'primary: postgres://reader%40example.com:***@[::1]:5433/tenant%20db?application_name=reader@example.com\n' +
      'fallback: postgresql://backup:***@backup.example.test/archive#reader@example.com',
  )
})

test('propagates errors from converting a non-Error thrown value to a string', () => {
  const conversionError = new Error('string conversion failed')
  const value = {
    toString() {
      throw conversionError
    },
  }
  assert.throws(() => describeDbError(value), (error: unknown) => {
    assert.equal(error, conversionError)
    return true
  })
})
