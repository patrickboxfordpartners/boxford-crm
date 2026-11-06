/**
 * Contact search query.
 * Run: npx tsx --test tests/contacts-search.test.ts
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import type { NeonQueryFunction } from '@neondatabase/serverless'
import { queryContacts } from '../lib/contacts-query'

type Sql = NeonQueryFunction<false, false>

type ContactRow = {
  id: string
  name: string
  email: string
  company: string | null
  title: string | null
  tags: string[] | null
  created_at: string
}

const contacts: ContactRow[] = [
  {
    id: 'tag-only',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    company: 'Analytical Engines',
    title: 'Mathematician',
    tags: ['gravitas-alumni'],
    created_at: '2026-02-02T00:00:00.000Z',
  },
  {
    id: 'name-only',
    name: 'Grace Hopper',
    email: 'grace@navy.mil',
    company: 'Navy',
    title: 'Admiral',
    tags: ['cobol'],
    created_at: '2026-01-01T00:00:00.000Z',
  },
]

function includesQuery(value: string | null | undefined, q: string) {
  return (value ?? '').toLowerCase().includes(q.toLowerCase())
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
  const searchesTags = /c\.tags[\s\S]{0,200}ILIKE/i.test(queryText)
  let rows = contacts.slice()

  if (typeof q === 'string' && q.length > 0) {
    rows = rows.filter(contact =>
      includesQuery(contact.name, q) ||
      includesQuery(contact.email, q) ||
      includesQuery(contact.company, q) ||
      includesQuery(contact.title, q) ||
      (searchesTags && (contact.tags ?? []).some(tag => includesQuery(tag, q)))
    )
  }

  rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))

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
