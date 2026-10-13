// node --experimental-strip-types --experimental-test-module-mocks --import ./tests/register-alias.mjs --test tests/gravitas-webhook.test.ts
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

const PIPELINE_WORKSPACES = new Set(['Real Estate', 'Consulting', 'Product', 'GravitasIndex'])
const PIPELINE_STAGES = new Set(['lead', 'qualified', 'proposal', 'negotiation', 'closed', 'lost'])

type Row = Record<string, unknown>
type Query = { text: string; values: unknown[] }

const queries: Query[] = []
let contacts: Row[] = []
let pipeline: Row[] = []
let failPipelineInsert = false

function resetDb() {
  queries.length = 0
  contacts = []
  pipeline = []
  failPipelineInsert = false
}

function sql(strings: TemplateStringsArray, ...values: unknown[]): Promise<Row[]> {
  const text = strings.join(' ')
  queries.push({ text, values })
  const normalized = text.replace(/\s+/g, ' ').trim()

  if (normalized.startsWith('SELECT id, workspace FROM contacts')) {
    const email = String(values[0] ?? '')
    const found = contacts.find(row => String(row.email).toLowerCase() === email.toLowerCase())
    return Promise.resolve(found ? [{ id: found.id, workspace: found.workspace }] : [])
  }

  if (normalized.startsWith('UPDATE contacts SET')) {
    return Promise.resolve([])
  }

  if (normalized.startsWith('INSERT INTO contacts')) {
    const row = {
      id: `contact-${contacts.length + 1}`,
      name: values[0],
      email: values[1],
      workspace: 'Real Estate',
    }
    contacts.push(row)
    return Promise.resolve([{ id: row.id, workspace: row.workspace }])
  }

  if (normalized.startsWith('SELECT id FROM pipeline_items')) {
    const contactId = values[0]
    const found = pipeline.find(row => row.contact_id === contactId)
    return Promise.resolve(found ? [{ id: found.id }] : [])
  }

  if (normalized.startsWith('INSERT INTO pipeline_items')) {
    if (normalized.includes('pipeline_type')) {
      throw new Error('column "pipeline_type" of relation "pipeline_items" does not exist')
    }
    const columns = normalized.match(/INSERT INTO pipeline_items \(([^)]+)\)/i)?.[1]
      .split(',')
      .map(column => column.trim()) ?? []
    const allowed = new Set(['contact_id', 'workspace', 'stage', 'last_touch', 'next_action', 'deal_name', 'deal_value', 'probability'])
    for (const column of columns) {
      if (!allowed.has(column)) {
        throw new Error(`column "${column}" of relation "pipeline_items" does not exist`)
      }
    }
    if (failPipelineInsert) {
      throw new Error('pipeline insert failed')
    }
    const workspace = values[1]
    const stageMatch = normalized.match(/,\s*'([^']+)'\s*,/)
    const stage = stageMatch?.[1]
    if (!PIPELINE_WORKSPACES.has(String(workspace))) {
      throw new Error(`new row for relation "pipeline_items" violates check constraint "pipeline_items_workspace_check"`)
    }
    if (!stage || !PIPELINE_STAGES.has(stage)) {
      throw new Error(`stage "${stage}" is not a pipeline board column`)
    }
    const row = {
      id: `deal-${pipeline.length + 1}`,
      contact_id: values[0],
      workspace,
      stage,
      last_touch: values[2],
      next_action: values[3],
    }
    pipeline.push(row)
    return Promise.resolve([])
  }

  if (normalized.startsWith('INSERT INTO activities') || normalized.startsWith('INSERT INTO inbox_items')) {
    return Promise.resolve([])
  }

  throw new Error(`unexpected query: ${normalized}`)
}

mock.module('@/lib/db', {
  namedExports: { sql },
})

process.env.GRAVITAS_WEBHOOK_SECRET = 'gravitas-test-secret'

const { POST } = await import('../app/api/webhooks/gravitas/route.ts')

function webhook(body: unknown, apiKey = 'gravitas-test-secret') {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (apiKey) headers.set('x-api-key', apiKey)
  return POST({
    headers,
    json: async () => body,
  } as never)
}

const opportunity = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  phone: '555-0100',
  classification: 'opportunity',
  signals: { score: 91 },
  rationale: 'Clear buying intent',
  recommended_action: 'Call today',
  subject: 'Looking for a buyer consult',
  full_text: 'We want to buy this quarter.',
}

test('rejects a missing webhook key', async () => {
  resetDb()
  const res = await webhook(opportunity, '')
  assert.equal(res.status, 401)
  assert.equal(queries.length, 0)
})

test('new opportunity inserts a lead on a real workspace column', async () => {
  resetDb()
  const res = await webhook(opportunity)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.success, true)
  assert.equal(body.contact_id, 'contact-1')
  assert.equal(pipeline.length, 1)
  assert.equal(pipeline[0].workspace, 'Real Estate')
  assert.equal(pipeline[0].stage, 'lead')
  assert.equal(pipeline[0].next_action, 'Call today')
  assert.equal(pipeline[0].contact_id, 'contact-1')

  const insert = queries.find(query => query.text.includes('INSERT INTO pipeline_items'))
  assert.ok(insert)
  assert.match(insert.text, /workspace/)
  assert.doesNotMatch(insert.text, /pipeline_type/)
  assert.equal(queries.some(query => query.text.includes('pipeline_type') || query.values.includes('buyer') || query.values.includes('prospect')), false)
})

test('retry after the contact was saved still creates the deal', async () => {
  resetDb()
  contacts.push({ id: 'contact-saved', email: 'ada@example.com', workspace: 'Real Estate' })
  const res = await webhook(opportunity)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.contact_id, 'contact-saved')
  assert.equal(contacts.length, 1)
  assert.equal(pipeline.length, 1)
  assert.equal(pipeline[0].contact_id, 'contact-saved')
  assert.equal(pipeline[0].workspace, 'Real Estate')
  assert.equal(pipeline[0].stage, 'lead')
  assert.equal(queries.some(query => query.text.includes('INSERT INTO contacts')), false)
})

test('retry does not create a second deal', async () => {
  resetDb()
  contacts.push({ id: 'contact-saved', email: 'ada@example.com', workspace: 'Consulting' })
  pipeline.push({ id: 'deal-existing', contact_id: 'contact-saved', workspace: 'Consulting', stage: 'lead' })
  const res = await webhook(opportunity)
  assert.equal(res.status, 200)
  assert.equal(pipeline.length, 1)
  assert.equal(queries.some(query => query.text.includes('INSERT INTO pipeline_items')), false)
})

test('uses the contact workspace when it is a real workspace', async () => {
  resetDb()
  contacts.push({ id: 'contact-saved', email: 'ada@example.com', workspace: 'GravitasIndex' })
  const res = await webhook(opportunity)
  assert.equal(res.status, 200)
  assert.equal(pipeline[0].workspace, 'GravitasIndex')
})

test('falls back to Real Estate when the stored workspace is not allowed', async () => {
  resetDb()
  contacts.push({ id: 'contact-saved', email: 'ada@example.com', workspace: 'buyer' })
  const res = await webhook(opportunity)
  assert.equal(res.status, 200)
  assert.equal(pipeline[0].workspace, 'Real Estate')
})

test('non-opportunity classifications do not create a deal', async () => {
  resetDb()
  const res = await webhook({ ...opportunity, classification: 'noise' })
  assert.equal(res.status, 200)
  assert.equal(pipeline.length, 0)
  assert.equal(queries.some(query => query.text.includes('pipeline_items')), false)
})

test('a failed pipeline insert still returns 500 and a later retry creates the deal', async () => {
  resetDb()
  failPipelineInsert = true
  const first = await webhook(opportunity)
  assert.equal(first.status, 500)
  assert.equal(contacts.length, 1)
  assert.equal(pipeline.length, 0)

  failPipelineInsert = false
  queries.length = 0
  const retry = await webhook(opportunity)
  assert.equal(retry.status, 200)
  assert.equal(contacts.length, 1)
  assert.equal(pipeline.length, 1)
  assert.equal(pipeline[0].stage, 'lead')
})
