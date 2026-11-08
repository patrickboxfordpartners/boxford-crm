/**
 * Freshness arbitration for opening contact rows.
 * Run: npx tsx --test tests/contact-freshness.test.ts
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { chooseContact } from '../lib/contact-freshness'

type Fresh = Parameters<typeof chooseContact>[0]

// The finding's exact scenario: another user edits a field (name, notes, …)
// via PATCH, which bumps updated_at but not last_activity_at (date-only,
// activity-logging only). The row the search returns must beat the cached
// shared record even though both carry the same lastActivityAt.
const sameActivity = { lastActivityAt: '2026-11-08' }
const server: Fresh = {
  id: 'c1',
  name: 'Robin Edited',
  updatedAt: '2026-11-08T19:30:00.000Z',
  ...sameActivity,
} as Fresh
const existing: Fresh = {
  id: 'c1',
  name: 'Robin Original',
  updatedAt: '2026-11-07T10:00:00.000Z',
  ...sameActivity,
} as Fresh

test('a server row newer by field edit wins over the cached record', () => {
  const chosen = chooseContact(server, existing, false)
  assert.equal(chosen.name, 'Robin Edited')
})

test('a locally edited contact keeps its shared record', () => {
  const chosen = chooseContact(server, existing, true)
  assert.equal(chosen.name, 'Robin Original')
})

test('a cached record the user edited stays put even against a same-moment row', () => {
  // The API snapshot was read before the local edit was saved, so its
  // updatedAt always predates the shared record's, but a same-moment
  // snapshot must not flip the choice either.
  const snapshot: Fresh = { ...server, name: 'Robin Snapshot', updatedAt: '2026-11-08T19:30:00.000Z' } as Fresh
  const edited: Fresh = { ...existing, name: 'Robin Local Edit', updatedAt: '2026-11-08T18:00:00.000Z' } as Fresh
  assert.equal(chooseContact(snapshot, edited, true).name, 'Robin Local Edit')
})

test('equal updatedAt falls back to the cached record, not the row', () => {
  const sameTime: Fresh = { ...server, updatedAt: existing.updatedAt } as Fresh
  assert.equal(chooseContact(sameTime, existing, false).name, 'Robin Original')
})

test('a row with no updatedAt on either side falls back to lastActivityAt', () => {
  const olderRow: Fresh = { ...server, updatedAt: '', lastActivityAt: '2026-11-07' } as Fresh
  const newerCache: Fresh = { ...existing, updatedAt: '', lastActivityAt: '2026-11-08' } as Fresh
  assert.equal(chooseContact(olderRow, newerCache, false), newerCache)
  const newerRow: Fresh = { ...server, updatedAt: '', lastActivityAt: '2026-11-09' } as Fresh
  assert.equal(chooseContact(newerRow, newerCache, false), newerRow)
  // Equal activity falls to the cache (the pre-existing rule).
  assert.equal(chooseContact({ ...olderRow, lastActivityAt: '2026-11-08' }, newerCache, false), newerCache)
})

test('updatedAt presence alone breaks a lastActivityAt tie in either direction', () => {
  // Server has a timestamp, cache predates it: row wins.
  const stampedRow: Fresh = { ...server, updatedAt: '2026-11-08T19:30:00.000Z', lastActivityAt: '' } as Fresh
  const activityOnlyCache: Fresh = { ...existing, updatedAt: '', lastActivityAt: '2026-11-08' } as Fresh
  assert.equal(chooseContact(stampedRow, activityOnlyCache, false), stampedRow)
  // Cache has a timestamp, row predates it: cache wins.
  const staleRow: Fresh = { ...server, updatedAt: '2026-11-06T00:00:00.000Z', lastActivityAt: '' } as Fresh
  const stampedCache: Fresh = { ...existing, updatedAt: '2026-11-08T19:00:00.000Z', lastActivityAt: '' } as Fresh
  assert.equal(chooseContact(staleRow, stampedCache, false), stampedCache)
})

test('a contact the shared cache has never seen is taken from the row', () => {
  assert.equal(chooseContact(server, undefined, false), server)
  // …unless the local edit already upserted a record this session.
  assert.equal(chooseContact(server, existing, true), existing)
})

test('a server row newer by both signals wins; never the reverse', () => {
  const newer: Fresh = { ...server, updatedAt: '2026-11-09T00:00:00.000Z', lastActivityAt: '2026-11-09' } as Fresh
  const older: Fresh = { ...existing, updatedAt: '2026-11-07T00:00:00.000Z', lastActivityAt: '2026-11-08' } as Fresh
  assert.equal(chooseContact(newer, older, false), newer)
})


test('saved field patches use database time, ignoring an ahead-of-server client clock', async () => {
  const { savedContactPatch } = await import('../lib/contact-fields')
  const saved = savedContactPatch({ name: 'Saved', updatedAt: '2099-01-01T00:00:00Z' }, '2026-11-08T19:00:00Z')
  assert.equal(saved.updatedAt, '2026-11-08T19:00:00Z')
  const cached = { ...existing, ...saved } as Fresh
  const newer = { ...server, updatedAt: '2026-11-08T20:00:00Z' } as Fresh
  assert.equal(chooseContact(newer, cached, false), newer)
  assert.deepEqual(savedContactPatch({}, undefined), { updatedAt: '' })
  assert.deepEqual(savedContactPatch({}, 'bad timestamp'), { updatedAt: '' })
})


test('successful save response keeps acknowledged fields even when optional metadata is invalid or unavailable', async () => {
  const { savedContactResponsePatch } = await import('../lib/contact-fields')
  for (const body of ['', 'not-json', 'null', '{}', '{"success":true}', '{"updatedAt":"invalid"}', '{"updatedAt":123}']) {
    const response = new Response(body, { status: 200 })
    const saved = await savedContactResponsePatch({ name: 'Saved name', notes: 'Saved notes', updatedAt: '2099-01-01T00:00:00Z' }, response)
    assert.equal(saved.name, 'Saved name', body)
    assert.equal(saved.notes, 'Saved notes', body)
    assert.equal(saved.updatedAt, '', body) // unknown, never fabricated client time
  }
  const valid = await savedContactResponsePatch({ name: 'Saved' }, new Response('{"updatedAt":"2026-11-08T21:00:00Z"}'))
  assert.equal(valid.updatedAt, '2026-11-08T21:00:00Z')
  const interrupted = await savedContactResponsePatch({ name: 'Committed' }, { json: async () => { throw new Error('Response stream interrupted') } })
  assert.equal(interrupted.name, 'Committed')
  assert.equal(interrupted.updatedAt, '')
})
