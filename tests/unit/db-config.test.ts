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
