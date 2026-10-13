import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeContactInput,
  normalizeContactType,
  normalizeDate,
  normalizeSource,
  normalizeTags,
  normalizeWorkspace,
} from '../../lib/contacts/normalize.ts'

test('enum coercion is case-insensitive and falls back to defaults', () => {
  assert.equal(normalizeContactType('Lead'), 'lead')
  assert.equal(normalizeContactType('CLIENT'), 'client')
  assert.equal(normalizeContactType('prospect'), 'lead')
  assert.equal(normalizeWorkspace('consulting'), 'Consulting')
  assert.equal(normalizeWorkspace('real estate'), 'Real Estate')
  assert.equal(normalizeWorkspace('real_estate'), 'Real Estate')
  assert.equal(normalizeWorkspace('gravitas index'), 'GravitasIndex')
  assert.equal(normalizeWorkspace('Nope', 'Consulting'), 'Consulting')
  assert.equal(normalizeSource('Other'), 'other')
  // Values not allowed by the DB CHECK constraint never pass through
  assert.equal(normalizeSource('valuation'), 'manual')
  assert.equal(normalizeSource('fin_ai', 'import'), 'import')
})

test('tags accept arrays, semicolons and commas, and dedupe', () => {
  assert.deepEqual(normalizeTags('vip; warm ;vip'), ['vip', 'warm'])
  assert.deepEqual(normalizeTags('a, b'), ['a', 'b'])
  assert.deepEqual(normalizeTags(['x', ' y ', '']), ['x', 'y'])
  assert.deepEqual(normalizeTags(undefined), [])
})

test('dates: empty becomes null, YYYY-MM-DD passes, US format converts, garbage throws', () => {
  assert.equal(normalizeDate(''), null)
  assert.equal(normalizeDate(undefined), null)
  assert.equal(normalizeDate('2026-10-20'), '2026-10-20')
  assert.equal(normalizeDate('2026-10-20T08:00:00.000Z'), '2026-10-20')
  assert.equal(normalizeDate('3/7/2026'), '2026-03-07')
  assert.throws(() => normalizeDate('next tuesday'), /Invalid date/)
})

test('Add Contact modal payload (camelCase) keeps nextAction, notes, company and title', () => {
  const c = normalizeContactInput({
    name: 'Jane Doe',
    email: 'Jane@Example.com',
    phone: '',
    company: 'Acme',
    title: 'CEO',
    workspace: 'Consulting',
    contactType: 'lead',
    status: 'active',
    source: 'manual',
    nextAction: 'Schedule showing',
    nextActionDate: '',
    tags: ['warm'],
    notes: 'Scoring breakdown',
  })
  assert.equal(c.email, 'jane@example.com')
  assert.equal(c.phone, null)
  assert.equal(c.company, 'Acme')
  assert.equal(c.title, 'CEO')
  assert.equal(c.nextAction, 'Schedule showing')
  assert.equal(c.nextActionDate, null)
  assert.equal(c.notes, 'Scoring breakdown')
  assert.equal(c.workspace, 'Consulting')
})

test('CSV import row (snake_case) uses Consulting/import defaults and coerces "Lead"', () => {
  const c = normalizeContactInput(
    { name: 'Jane', email: 'jane@x.com', workspace: 'Consulting', contact_type: 'Lead', source: 'Other', tags: 'vip;warm', notes: 'n' },
    { workspace: 'Consulting', source: 'import' },
  )
  assert.equal(c.contactType, 'lead')
  assert.equal(c.source, 'other')
  assert.deepEqual(c.tags, ['vip', 'warm'])

  const d = normalizeContactInput({ name: 'X', email: 'x@x.com' }, { workspace: 'Consulting', source: 'import' })
  assert.equal(d.workspace, 'Consulting')
  assert.equal(d.source, 'import')
  assert.equal(d.contactType, 'lead')
  assert.equal(d.status, 'active')
})

test('missing name or email is rejected with a readable message', () => {
  assert.throws(() => normalizeContactInput({ name: 'X' }), /name and email are required/)
  assert.throws(() => normalizeContactInput({ email: 'x@x.com', name: '   ' }), /name and email are required/)
})
