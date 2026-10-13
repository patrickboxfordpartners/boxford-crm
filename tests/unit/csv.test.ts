import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCSV, parseCSVRows, normalizeHeader } from '../../lib/csv.ts'

const HEADER = 'name,email,phone,company,title,workspace,contact_type,source,tags,notes'

test('parses the documented one-row import CSV', () => {
  const csv = `${HEADER}\nJane Doe,jane@example.com,555-1234,Acme,CEO,Consulting,Lead,Other,vip;warm,Met at conf`
  const rows = parseCSV(csv)
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0], {
    name: 'Jane Doe',
    email: 'jane@example.com',
    phone: '555-1234',
    company: 'Acme',
    title: 'CEO',
    workspace: 'Consulting',
    contact_type: 'Lead',
    source: 'Other',
    tags: 'vip;warm',
    notes: 'Met at conf',
  })
})

test('handles CRLF line endings, a BOM, and trailing blank lines', () => {
  const csv = `\uFEFFname,email\r\nA,a@x.com\r\nB,b@x.com\r\n\r\n`
  const rows = parseCSV(csv)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].name, 'A')
  assert.equal(rows[1].email, 'b@x.com')
})

test('handles quoted fields with commas, newlines and escaped quotes', () => {
  const csv = `name,email,notes\n"Doe, Jane",jane@x.com,"She said ""hi""\nand left"`
  const rows = parseCSV(csv)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].name, 'Doe, Jane')
  assert.equal(rows[0].notes, 'She said "hi"\nand left')
})

test('keeps empty cells positionally aligned', () => {
  const rows = parseCSVRows('a,,c\n,,\n')
  assert.deepEqual(rows, [['a', '', 'c']])
})

test('normalizes headers to snake_case lower-case keys', () => {
  assert.equal(normalizeHeader(' Contact Type '), 'contact_type')
  assert.equal(normalizeHeader('Email'), 'email')
  const rows = parseCSV('Name,Email,Contact Type\nX,x@x.com,client')
  assert.equal(rows[0].contact_type, 'client')
})

test('returns no rows when only a header is present', () => {
  assert.deepEqual(parseCSV(HEADER), [])
  assert.deepEqual(parseCSV(''), [])
})
