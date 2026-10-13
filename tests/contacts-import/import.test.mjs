import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { __setSql } from './stubs/db.mjs'
import { __setUserId } from './stubs/clerk.mjs'

const { POST } = await import('../../app/api/contacts/import/route.ts')

function request(body) {
  return { json: async () => body }
}

function pgText(strings, values) {
  let text = ''
  const params = []
  for (let i = 0; i < strings.length; i++) {
    text += strings[i]
    if (i < values.length) {
      params.push(values[i])
      text += `$${params.length}`
    }
  }
  return { text, params }
}

test('rejects a signed-out caller', async () => {
  __setUserId(null)
  const res = await POST(request({ rows: [{ name: 'Ada', email: 'ada@example.com' }] }))
  assert.equal(res.status, 401)
  assert.deepEqual(await res.json(), { error: 'Unauthorized' })
})

test('rejects an empty file', async () => {
  __setUserId('user_test')
  const res = await POST(request({ rows: [] }))
  assert.equal(res.status, 400)
  assert.deepEqual(await res.json(), { error: 'No rows provided' })
})

test('counts inserted rows and does not count duplicates', async () => {
  __setUserId('user_test')
  const seen = new Set()
  __setSql(async (strings, ...values) => {
    const text = strings.join('')
    assert.match(text, /ON CONFLICT \(email\) DO NOTHING/)
    assert.match(text, /RETURNING id/)
    const email = values[1]
    assert.equal(email, 'ada@example.com')
    if (seen.has(email)) return []
    seen.add(email)
    return [{ id: 'row-1' }]
  })

  const res = await POST(request({
    rows: [
      { name: 'Ada', email: 'Ada@Example.com', company: 'Analytical Engines', tags: 'vip; board' },
      { name: 'Ada duplicate', email: 'ada@example.com' },
      { name: ' ', email: 'missing-name@example.com' },
      { name: 'Missing email', email: '  ' },
    ],
  }))

  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { imported: 1, skipped: 3, errors: [] })
})

test('counts a constraint error as skipped instead of imported', async () => {
  __setUserId('user_test')
  __setSql(async () => {
    throw new Error('there is no unique or exclusion constraint matching the ON CONFLICT specification')
  })

  const res = await POST(request({
    rows: [{ name: 'Ada', email: 'ada@example.com' }],
  }))
  const body = await res.json()
  assert.equal(res.status, 200)
  assert.equal(body.imported, 0)
  assert.equal(body.skipped, 1)
  assert.match(body.errors[0], /unique or exclusion constraint/)
})

test('unique email index lets import insert once and skip duplicates', async (t) => {
  let PGlite
  try {
    ;({ PGlite } = await import('@electric-sql/pglite'))
  } catch {
    t.skip('@electric-sql/pglite is not installed')
    return
  }

  __setUserId('user_test')
  const db = new PGlite()
  await db.exec(`
    CREATE TABLE contacts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      email text NOT NULL,
      phone text,
      company text,
      title text,
      workspace text NOT NULL,
      contact_type text NOT NULL,
      status text NOT NULL,
      source text,
      tags text[] DEFAULT '{}',
      notes text,
      next_action text,
      next_action_date date,
      last_activity_at timestamptz
    )
  `)

  __setSql(async (strings, ...values) => {
    const { text, params } = pgText(strings, values)
    const result = await db.query(text, params)
    return result.rows
  })

  const before = await POST(request({
    rows: [{ name: 'Ada', email: 'ada@example.com' }],
  }))
  const beforeBody = await before.json()
  assert.equal(beforeBody.imported, 0)
  assert.equal(beforeBody.skipped, 1)
  assert.match(beforeBody.errors[0], /unique or exclusion constraint|42P10/)

  const migration = readFileSync(
    new URL('../../migrations/016_contacts_email_unique.sql', import.meta.url),
    'utf8',
  )
  await db.exec(migration)

  const after = await POST(request({
    rows: [
      { name: 'Ada Lovelace', email: 'Ada@Example.com', company: 'Analytical Engines', tags: 'vip; board' },
      { name: 'Ada duplicate', email: 'ada@example.com' },
      { name: 'Grace Hopper', email: 'grace@example.com', workspace: 'Consulting', contact_type: 'partner' },
      { email: 'noname@example.com' },
    ],
  }))
  const afterBody = await after.json()
  assert.equal(after.status, 200)
  assert.deepEqual(
    { imported: afterBody.imported, skipped: afterBody.skipped, errors: afterBody.errors },
    { imported: 2, skipped: 2, errors: [] },
  )

  const stored = await db.query('SELECT email, company, tags, contact_type FROM contacts ORDER BY email')
  assert.deepEqual(stored.rows, [
    { email: 'ada@example.com', company: 'Analytical Engines', tags: ['vip', 'board'], contact_type: 'lead' },
    { email: 'grace@example.com', company: null, tags: [], contact_type: 'partner' },
  ])
})
