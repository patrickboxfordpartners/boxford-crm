/**
 * Contact search query.
 * Run: npx tsx --test tests/contacts-search.test.ts
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import type { NeonQueryFunction } from '@neondatabase/serverless'
import { queryContacts, queryContactsPage, contactPagination, literalContactPattern } from '../lib/contacts-query'

type Sql = NeonQueryFunction<false, false>

type ContactRow = {
  id: string
  name: string
  email: string
  company: string | null
  title: string | null
  tags: string[] | null
  created_at: string
  workspace: string
  contact_type: string
  status: string
}

const contacts: ContactRow[] = [
  { id: 'literal', name: '100% Wins', email: 'under_score@example.com', company: String.raw`C:\Clients`,
    title: '50! off', tags: [('tag_%' + String.fromCharCode(92))], workspace: 'Consulting', contact_type: 'lead', status: 'active', created_at: '2025-01-01T00:00:00.000Z' },
  ...Array.from({ length: 150 }, (_, i) => ({
    id: `older-${String(i).padStart(3, '0')}`, name: `Older ${String(i).padStart(3, '0')}`, email: `old${i}@example.com`,
    company: 'Company', title: i >= 145 ? 'Unloaded match' : 'Other', tags: [],
    workspace: i % 2 === 0 ? 'Consulting' : 'Real Estate', contact_type: 'lead', status: 'active',
    created_at: '2025-01-01T00:00:00.000Z',
  })),
  {
    id: 'tag-only', workspace: 'Consulting', contact_type: 'lead', status: 'active',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    company: 'Analytical Engines',
    title: 'Mathematician',
    tags: ['gravitas-alumni'],
    created_at: '2026-02-02T00:00:00.000Z',
  },
  {
    id: 'name-only', workspace: 'Real Estate', contact_type: 'client', status: 'inactive',
    name: 'Grace Hopper',
    email: 'grace@navy.mil',
    company: 'Navy',
    title: 'Admiral',
    tags: ['cobol'],
    created_at: '2026-01-01T00:00:00.000Z',
  },
]

// Model PostgreSQL LIKE with the explicit ! escape. Unlike a plain substring
// mock, this fails if a bound pattern leaves % or _ accidentally unescaped.
function matchesPattern(value: string | null | undefined, pattern: string) {
  const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  let regex = '^'
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i]
    if (char === '!') regex += literal(pattern[++i])
    else if (char === '%') regex += '.*'
    else if (char === '_') regex += '.'
    else regex += literal(char)
  }
  return new RegExp(regex + '$', 'isu').test(value || '')
}

// Applies the list query's search rules. Tag matching is enabled only when the
// SQL itself searches c.tags, so dropping that clause fails the tag-only case.
function searchContacts(strings: TemplateStringsArray, ...rawValues: unknown[]) {
  // sql.unsafe fragments (the allowlisted ORDER BY) splice into the text;
  // drop them so only real bound parameters are inspected.
  const values = rawValues.filter(v => !(typeof v === 'object' && v !== null && 'sql' in (v as Record<string, unknown>)))
  const queryText = strings.join('')
  if (!queryText.includes('FROM contacts')) {
    throw new Error('expected the contacts list query')
  }

  const q = values[0]
  const pattern = values[1] as string
  assert.equal((queryText.match(/ESCAPE '!'/g) || []).length, 5)
  if (typeof q === 'string' && q.includes("'")) assert.ok(!queryText.includes(q))
  const searchesTags = /c\.tags[\s\S]{0,200}ILIKE/i.test(queryText)
  let rows = contacts.slice()

  if (typeof q === 'string' && q.length > 0) {
    rows = rows.filter(contact =>
      matchesPattern(contact.name, pattern) ||
      matchesPattern(contact.email, pattern) ||
      matchesPattern(contact.company, pattern) ||
      matchesPattern(contact.title, pattern) ||
      (searchesTags && (contact.tags ?? []).some(tag => matchesPattern(tag, pattern)))
    )
  }

  assert.match(queryText, /AND \(::text IS NULL OR c.workspace = \)/)
  assert.ok(queryText.indexOf('WHERE') < queryText.indexOf('LIMIT'))
  for (const [index, field] of [[6, 'contact_type'], [8, 'workspace'], [10, 'status']] as const) {
    const value = values[index]
    if (typeof value === 'string') rows = rows.filter(row => row[field] === value)
  }
  const order = rawValues.find(v => typeof v === 'object' && v !== null && 'sql' in v) as { sql: string } | undefined
  rows.sort(order?.sql.includes('c.name ASC')
    ? (a, b) => a.name.localeCompare(b.name)
    : (a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id))

  const limit = values[values.length - 2]
  const offset = values[values.length - 1]
  if (typeof limit === 'number' && typeof offset === 'number') {
    rows = rows.slice(offset, offset + limit)
  }

  return Promise.resolve(rows)
}

// The real Neon function interpolates sql.unsafe fragments as raw SQL; the
// mock tags them with `.sql` so they can be filtered out of bound values.
const searchContactsSql = searchContacts as unknown as Sql & {
  unsafe: (raw: string) => unknown
}
searchContactsSql.unsafe = (raw: string) => ({ sql: raw })

const filters = {
  type: null,
  workspace: null,
  status: null,
  limit: 100,
  offset: 0,
}

test('returns a contact when the query matches only a tag', async () => {
  const rows = await queryContacts(searchContactsSql, {
    ...filters,
    q: 'Alumni',
  })

  assert.deepEqual(rows.map(row => row.id), ['tag-only'])
})

test('still returns a contact matched by name', async () => {
  const rows = await queryContacts(searchContactsSql, {
    ...filters,
    q: 'Hopper',
  })

  assert.deepEqual(rows.map(row => row.id), ['name-only'])
})


test('search finds an otherwise unloaded match; workspace/type/status constrain every sorted page before limit', async () => {
  const initial = await queryContacts(searchContactsSql, { ...filters, q: null })
  assert.ok(!initial.some(row => row.id === 'older-146'))
  const scoped = { ...filters, q: 'Unloaded match', workspace: 'Consulting', type: 'lead', status: 'active', limit: 1 }
  const first = await queryContacts(searchContactsSql, scoped, 'c.name ASC NULLS LAST, c.created_at DESC, c.id ASC')
  const second = await queryContacts(searchContactsSql, { ...scoped, offset: 1 }, 'c.name ASC NULLS LAST, c.created_at DESC, c.id ASC')
  assert.deepEqual(first.map(row => row.id), ['older-146'])
  assert.deepEqual(second.map(row => row.id), ['older-148'])
  const wrongStatus = await queryContacts(searchContactsSql, { ...scoped, status: 'inactive' })
  const wrongType = await queryContacts(searchContactsSql, { ...scoped, type: 'client' })
  assert.equal(wrongStatus.length, 0)
  assert.equal(wrongType.length, 0)
})


test('percent, underscore, backslash and escape marker are literal in bound ILIKE searches', async () => {
  for (const q of ['%', '_', String.fromCharCode(92), '!', ('tag_%' + String.fromCharCode(92))]) {
    const rows = await queryContacts(searchContactsSql, { ...filters, q })
    assert.deepEqual(rows.map(row => row.id), ['literal'], q)
  }
  assert.equal(literalContactPattern('%_!'), '%!%!_!!%')
  assert.equal(literalContactPattern(String.raw`a\b`), String.raw`%a\b%`)
  const injected = await queryContacts(searchContactsSql, { ...filters, q: "x' OR TRUE --" })
  assert.equal(injected.length, 0)
})

test('pagination defaults only missing values; rejects zero/invalid and caps positive limits', () => {
  assert.deepEqual(contactPagination(new URLSearchParams()), { limit: 100, offset: 0 })
  assert.deepEqual(contactPagination(new URLSearchParams('limit=1&offset=0')), { limit: 1, offset: 0 })
  assert.deepEqual(contactPagination(new URLSearchParams('limit=501&offset=200')), { limit: 500, offset: 200 })
  for (const value of ['0', '-1', '', 'wat', '10garbage', '1.5', 'Infinity', '9007199254740992']) {
    assert.ok('error' in contactPagination(new URLSearchParams({ limit: value })), value)
  }
  for (const value of ['-1', '', 'wat', '1.5', '9007199254740992']) {
    assert.ok('error' in contactPagination(new URLSearchParams({ offset: value })), value)
  }
})

test('bounded lookahead returns exact hasMore without emitting or skipping the extra row', async () => {
  const scoped = { ...filters, q: 'Unloaded match', workspace: 'Consulting', limit: 1 }
  const first = await queryContactsPage(searchContactsSql, scoped, 'c.name ASC, c.id ASC')
  const final = await queryContactsPage(searchContactsSql, { ...scoped, offset: 1 }, 'c.name ASC, c.id ASC')
  assert.deepEqual(first.contacts.map(row => row.id), ['older-146'])
  assert.equal(first.hasMore, true)
  assert.deepEqual(final.contacts.map(row => row.id), ['older-148'])
  assert.equal(final.hasMore, false) // full final page, no redundant click
  const empty = await queryContactsPage(searchContactsSql, { ...scoped, offset: 2 }, 'c.name ASC, c.id ASC')
  assert.equal(empty.contacts.length, 0)
  assert.equal(empty.hasMore, false)
})
