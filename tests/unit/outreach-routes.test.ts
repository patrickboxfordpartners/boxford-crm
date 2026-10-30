import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { afterEach, beforeEach, describe, test } from 'node:test'
import type { NextRequest } from 'next/server'
import { __setSql } from '../contacts-import/stubs/db.mjs'
import { __setUserId } from '../contacts-import/stubs/clerk.mjs'
import { __setSendEmail } from '../contacts-import/stubs/email.mjs'
import { signUnsubscribeToken, verifyUnsubscribeToken } from '../../lib/prospecting/compliance.ts'

const stub = (name: string) => new URL(`../contacts-import/stubs/${name}`, import.meta.url).href
const real = (path: string) => new URL(`../../${path}`, import.meta.url).href
const dependencies = new Map([
  ['next/server', stub('next-server.mjs')],
  ['@/lib/db', stub('db.mjs')],
  ['@clerk/nextjs/server', stub('clerk.mjs')],
  ['@/lib/email', stub('email.mjs')],
  ['@/lib/prospecting/compliance', real('lib/prospecting/compliance.ts')],
  ['@/lib/prospecting/suppression', real('lib/prospecting/suppression.ts')],
])
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = dependencies.get(specifier)
    return url ? { url, shortCircuit: true } : nextResolve(specifier, context)
  },
})
const unsubscribe = await import('../../app/api/unsubscribe/route.ts')
const send = await import('../../app/api/prospecting/outreach/[id]/send/route.ts').finally(() => hooks.deregister())

const SECRET = 'route-test-secret'
const ENV_KEYS = [
  'UNSUBSCRIBE_SECRET', 'COMPANY_POSTAL_ADDRESS', 'APP_BASE_URL', 'POSTMARK_OUTREACH_STREAM',
  'DRIP_ENGINE_URL', 'DRIP_ENGINE_API_KEY',
] as const

type Call = { text: string; values: unknown[] }
let calls: Call[]
let previousEnv: Record<string, string | undefined>

function installEnv() {
  previousEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  process.env.UNSUBSCRIBE_SECRET = SECRET
  process.env.COMPANY_POSTAL_ADDRESS = '345 California St | Suite 600 | San Francisco, CA 94104'
  process.env.APP_BASE_URL = 'https://crm.test'
}

function restoreEnv() {
  for (const k of ENV_KEYS) {
    if (previousEnv[k] === undefined) delete process.env[k]
    else process.env[k] = previousEnv[k]
  }
  __setSql(async () => { throw new Error('sql stub not configured') })
  __setSendEmail(async () => { throw new Error('sendEmail stub not configured') })
  __setUserId('user_test')
}

const has = (needle: string) => calls.filter(c => c.text.includes(needle))

describe('GET/POST /api/unsubscribe', { concurrency: false }, () => {
  let failSuppression = false

  beforeEach(() => {
    installEnv()
    calls = []
    failSuppression = false
    __setSql(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join('?')
      calls.push({ text, values })
      if (text.includes('INSERT INTO email_suppressions') && failSuppression) throw new Error('db down')
      return []
    })
  })
  afterEach(restoreEnv)

  const req = (token?: string) =>
    ({ url: `https://crm.test/api/unsubscribe${token === undefined ? '' : `?t=${encodeURIComponent(token)}`}` }) as unknown as NextRequest
  const validToken = () => signUnsubscribeToken('Jane@Example.com', SECRET)

  test('a link click suppresses the normalized address, disqualifies matching prospects, and confirms', async () => {
    const res = (await unsubscribe.GET(req(validToken()))) as Response
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') ?? '', /text\/html/)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    assert.match(await res.text(), /You have been unsubscribed/)

    const insert = has('INSERT INTO email_suppressions')
    assert.equal(insert.length, 1)
    assert.deepEqual(insert[0].values, ['jane@example.com', 'unsubscribed', 'link'])

    const update = has('UPDATE prospect_watchlist')
    assert.equal(update.length, 1)
    assert.match(update[0].text, /status <> 'converted'/)
    assert.deepEqual(update[0].values, ['jane@example.com'])
  })

  test('the RFC 8058 one-click POST suppresses with the one-click source', async () => {
    const res = await unsubscribe.POST(req(validToken()))
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true })
    assert.deepEqual(has('INSERT INTO email_suppressions')[0].values, ['jane@example.com', 'unsubscribed', 'one-click'])
  })

  test('forged, missing, or malformed tokens are rejected and write nothing', async () => {
    const tampered = `${Buffer.from('victim@example.com').toString('base64url')}.${validToken().split('.')[1]}`
    for (const token of [tampered, 'garbage', '', undefined]) {
      const get = (await unsubscribe.GET(req(token))) as Response
      assert.equal(get.status, 400)
      assert.match(await get.text(), /not valid/)
      assert.equal((await unsubscribe.POST(req(token))).status, 400)
    }
    assert.equal(has('email_suppressions').length, 0)
    assert.equal(has('prospect_watchlist').length, 0)
  })

  test('with no UNSUBSCRIBE_SECRET configured it refuses rather than trusting any token', async () => {
    const token = validToken()
    delete process.env.UNSUBSCRIBE_SECRET
    assert.equal(((await unsubscribe.GET(req(token))) as Response).status, 500)
    assert.equal((await unsubscribe.POST(req(token))).status, 500)
    assert.equal(has('INSERT INTO email_suppressions').length, 0)
  })

  test('if the suppression cannot be recorded it reports failure and does not claim success', async (t) => {
    t.mock.method(console, 'error', () => {})
    failSuppression = true
    const res = (await unsubscribe.GET(req(validToken()))) as Response
    assert.equal(res.status, 500)
    assert.doesNotMatch(await res.text(), /You have been unsubscribed/)
    assert.equal(has('UPDATE prospect_watchlist').length, 0)
  })

  test('it cancels the drip follow-up sequence, and still succeeds if that call fails', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key'
    t.mock.method(console, 'error', () => {})

    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    assert.equal(((await unsubscribe.GET(req(validToken()))) as Response).status, 200)
    assert.equal(fetchMock.mock.callCount(), 1)
    const [url, init] = fetchMock.mock.calls[0].arguments as [string, RequestInit]
    assert.equal(url, 'https://drip.test/api/drip/cancel')
    assert.deepEqual(JSON.parse(init.body as string), {
      product: 'boxford-outbound', sequence: 'cold-outreach-follow-up', email: 'jane@example.com',
    })

    fetchMock.mock.restore()
    t.mock.method(globalThis, 'fetch', async () => { throw new Error('drip down') })
    assert.equal(((await unsubscribe.GET(req(validToken()))) as Response).status, 200)
  })
})

describe('POST /api/prospecting/outreach/[id]/send', { concurrency: false }, () => {
  let item: Record<string, unknown>
  let suppressed: boolean
  let sent: Array<Record<string, unknown>>
  let sendResult: { success: boolean; messageId?: string; error?: string }

  beforeEach(() => {
    installEnv()
    calls = []
    sent = []
    suppressed = false
    sendResult = { success: true, messageId: 'msg-1' }
    item = {
      id: 'q1', status: 'approved', prospect_id: 'p1', to_email: 'Jane@Example.com', to_name: 'Jane',
      subject: 'Quick note', html_body: '<p>Hello</p>', text_body: 'Hello',
      edited_subject: null, edited_body: null, trigger_summary: 'hiring',
    }
    __setUserId('user_test')
    __setSendEmail(async (params: Record<string, unknown>) => { sent.push(params); return sendResult })
    __setSql(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join('?')
      calls.push({ text, values })
      if (text.includes('SELECT * FROM outreach_queue')) return [item]
      if (text.includes('FROM email_suppressions')) return suppressed ? [{ '?column?': 1 }] : []
      return []
    })
  })
  afterEach(restoreEnv)

  const call = () =>
    send.POST({} as NextRequest, { params: Promise.resolve({ id: 'q1' }) })
  const statusUpdates = () => has('UPDATE outreach_queue').map(c => c.text)

  test('requires a signed-in user', async () => {
    __setUserId(null)
    assert.equal((await call()).status, 401)
    assert.equal(sent.length, 0)
  })

  test('fails closed when compliance settings are missing, sending nothing and changing nothing', async () => {
    delete process.env.UNSUBSCRIBE_SECRET
    let res = await call()
    assert.equal(res.status, 500)
    assert.deepEqual(await res.json(), { error: 'Outreach compliance is not configured', missing: ['UNSUBSCRIBE_SECRET'] })

    delete process.env.COMPANY_POSTAL_ADDRESS
    res = await call()
    assert.deepEqual((await res.json()).missing, ['UNSUBSCRIBE_SECRET', 'COMPANY_POSTAL_ADDRESS'])

    assert.equal(sent.length, 0)
    assert.equal(statusUpdates().length, 0)
  })

  test('skips a suppressed recipient without sending', async () => {
    suppressed = true
    const res = await call()
    assert.equal(res.status, 409)
    assert.equal(sent.length, 0)
    assert.equal(statusUpdates().length, 1)
    assert.match(statusUpdates()[0], /status = 'skipped'/)
  })

  test('sends with a verifiable unsubscribe link, postal address, commercial notice, and one-click headers', async () => {
    const res = await call()
    assert.equal(res.status, 200)
    assert.equal(sent.length, 1)

    const email = sent[0] as { htmlBody: string; textBody: string; headers: Array<{ Name: string; Value: string }>; messageStream: string; tag: string }
    assert.match(email.htmlBody, /commercial message from Boxford Partners LLC/)
    assert.match(email.htmlBody, /345 California St<br>Suite 600<br>San Francisco, CA 94104/)
    assert.match(email.textBody, /^Hello/)
    assert.match(email.textBody, /San Francisco, CA 94104/)
    assert.equal(email.messageStream, 'outbound')
    assert.equal(email.tag, 'prospecting-outreach')

    const link = /href="(https:\/\/crm\.test\/api\/unsubscribe\?t=[^"]+)"/.exec(email.htmlBody)?.[1]
    assert.ok(link, 'html contains the unsubscribe link')
    const token = decodeURIComponent(new URL(link!).searchParams.get('t')!)
    assert.equal(verifyUnsubscribeToken(token, SECRET), 'jane@example.com')

    const listUnsubscribe = email.headers.find(h => h.Name === 'List-Unsubscribe')?.Value
    assert.equal(listUnsubscribe, `<${link}>`)
    assert.equal(email.headers.find(h => h.Name === 'List-Unsubscribe-Post')?.Value, 'List-Unsubscribe=One-Click')

    assert.match(statusUpdates()[0], /status = 'sent'/)
  })

  test('uses the configured outreach message stream', async () => {
    process.env.POSTMARK_OUTREACH_STREAM = 'broadcast'
    await call()
    assert.equal((sent[0] as { messageStream: string }).messageStream, 'broadcast')
  })

  test('an edited body keeps its footer and drops the stale plain-text version', async () => {
    item.edited_body = '<p>Edited</p>'
    item.edited_subject = 'Edited subject'
    await call()
    const email = sent[0] as { htmlBody: string; textBody?: string; subject: string }
    assert.match(email.htmlBody, /^<p>Edited<\/p>/)
    assert.match(email.htmlBody, /unsubscribe here/)
    assert.equal(email.subject, 'Edited subject')
    assert.equal(email.textBody, undefined)
  })

  test('without a stored plain-text version it sends HTML only', async () => {
    item.text_body = null
    await call()
    assert.equal((sent[0] as { textBody?: string }).textBody, undefined)
  })

  test('a failed send is recorded as failed, never as sent, and is not enrolled in follow-ups', async (t) => {
    t.mock.method(console, 'error', () => {})
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key'
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    sendResult = { success: false, error: 'Postmark rejected it' }

    const res = await call()
    assert.equal(res.status, 502)
    assert.deepEqual(await res.json(), { error: 'Postmark rejected it' })
    assert.equal(statusUpdates().length, 1)
    assert.match(statusUpdates()[0], /status = 'failed'/)
    assert.equal(statusUpdates().some(s => s.includes("status = 'sent'")), false)
    assert.equal(fetchMock.mock.callCount(), 0)
  })

  test('refuses to send an already-sent item', async () => {
    item.status = 'sent'
    assert.equal((await call()).status, 400)
    assert.equal(sent.length, 0)
  })
})
