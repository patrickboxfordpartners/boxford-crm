import assert from 'node:assert/strict'
import { describe, test, before, after } from 'node:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const routeSource = readFileSync(join(root, 'app/api/admin/migrate/route.ts'), 'utf8')
const referralsMigration = readFileSync(join(root, 'migrations/create_referrals.sql'), 'utf8')

const OLD_DEFAULT_PASSWORD = 'change-me-in-production'

function normalizeSql(sql) {
  return sql.replace(/\s+/g, ' ').replace(/\s*;\s*$/, '').trim()
}

function referralsCreateTable(sql) {
  const match = sql.match(/CREATE TABLE IF NOT EXISTS referrals\s*\([\s\S]*?\)\s*;?/)
  assert.ok(match, 'referrals CREATE TABLE not found')
  return normalizeSql(match[0])
}

describe('POST /api/admin/migrate', { concurrency: 1 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'admin-migrate-'))
  let POST
  let calls
  let previousSecret

  before(async () => {
    previousSecret = process.env.ADMIN_SECRET
    writeFileSync(join(dir, 'next-server-stub.mjs'), `
      export class NextRequest extends Request {}
      export class NextResponse extends Response {
        static json(data, init) {
          return Response.json(data, init)
        }
      }
    `)
    writeFileSync(join(dir, 'db-stub.mjs'), `
      export const calls = []
      export function sql(strings, ...values) {
        calls.push({ text: String.raw({ raw: strings }, ...values), values })
        return Promise.resolve([])
      }
    `)
    const rewritten = routeSource
      .replace("from 'next/server'", "from './next-server-stub.mjs'")
      .replace("from '@/lib/db'", "from './db-stub.mjs'")
    writeFileSync(join(dir, 'route.ts'), rewritten)

    const route = await import(pathToFileURL(join(dir, 'route.ts')).href)
    const db = await import(pathToFileURL(join(dir, 'db-stub.mjs')).href)
    POST = route.POST
    calls = db.calls
  })

  after(() => {
    if (previousSecret === undefined) delete process.env.ADMIN_SECRET
    else process.env.ADMIN_SECRET = previousSecret
    rmSync(dir, { recursive: true, force: true })
  })

  function post(body) {
    calls.length = 0
    return POST(new Request('http://localhost/api/admin/migrate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }))
  }

  test('source does not fall back to a default admin password', () => {
    assert.equal(routeSource.includes(OLD_DEFAULT_PASSWORD), false)
    assert.doesNotMatch(routeSource, /ADMIN_SECRET\s*\|\|/)
    assert.match(routeSource, /if\s*\(\s*!adminSecret\s*\)/)
  })

  test('rejects every request when ADMIN_SECRET is unset or empty', async () => {
    for (const unset of [undefined, '']) {
      if (unset === undefined) delete process.env.ADMIN_SECRET
      else process.env.ADMIN_SECRET = unset

      const withOldPassword = await post({ secret: OLD_DEFAULT_PASSWORD })
      assert.equal(withOldPassword.status, 401)
      assert.deepEqual(await withOldPassword.json(), { error: 'Unauthorized' })
      assert.equal(calls.length, 0)

      const withAnyPassword = await post({ secret: 'not-a-configured-secret' })
      assert.equal(withAnyPassword.status, 401)
      assert.equal(calls.length, 0)

      calls.length = 0
      const invalidJson = await POST(new Request('http://localhost/api/admin/migrate', {
        method: 'POST',
        body: 'not-json',
      }))
      assert.equal(invalidJson.status, 401)
      assert.equal(calls.length, 0)
    }
  })

  test('rejects a wrong secret without running SQL', async () => {
    process.env.ADMIN_SECRET = 'test-admin-secret'
    const res = await post({ secret: 'wrong-secret' })
    assert.equal(res.status, 401)
    assert.deepEqual(await res.json(), { error: 'Unauthorized' })
    assert.equal(calls.length, 0)
  })

  test('runs referrals DDL that matches the real table', async () => {
    process.env.ADMIN_SECRET = 'test-admin-secret'
    const res = await post({ secret: 'test-admin-secret' })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    assert.equal(JSON.stringify(body).includes('test-admin-secret'), false)

    const texts = calls.map((call) => call.text)
    const create = texts.find((text) => text.includes('CREATE TABLE IF NOT EXISTS referrals'))
    assert.ok(create)
    assert.equal(referralsCreateTable(create), referralsCreateTable(referralsMigration))
    assert.equal(create.includes('referring_contact_id'), false)
    assert.equal(create.includes('referred_contact_id'), false)
    assert.equal(create.includes('referred_name'), false)

    const expectedIndexes = [
      'CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id)',
      'CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_id)',
    ]
    for (const index of expectedIndexes) {
      assert.equal(texts.some((text) => normalizeSql(text) === index), true)
      assert.equal(normalizeSql(referralsMigration).includes(index), true)
    }
  })
})
