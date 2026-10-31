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
  ['@/lib/prospecting/webhook', real('lib/prospecting/webhook.ts')],
  ['@/lib/prospecting/drip', real('lib/prospecting/drip.ts')],
])
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = dependencies.get(specifier)
    return url ? { url, shortCircuit: true } : nextResolve(specifier, context)
  },
})
const unsubscribe = await import('../../app/api/unsubscribe/route.ts')
const webhook = await import('../../app/api/webhooks/prospecting/postmark/route.ts')
const send = await import('../../app/api/prospecting/outreach/[id]/send/route.ts').finally(() => hooks.deregister())

const SECRET = 'route-test-secret'
const ENV_KEYS = [
  'UNSUBSCRIBE_SECRET', 'COMPANY_POSTAL_ADDRESS', 'APP_BASE_URL', 'POSTMARK_OUTREACH_STREAM',
  'DRIP_ENGINE_URL', 'DRIP_ENGINE_API_KEY', 'POSTMARK_WEBHOOK_SECRET',
] as const

type Call = { text: string; values: unknown[] }
let calls: Call[]
let previousEnv: Record<string, string | undefined>

function installEnv() {
  previousEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  process.env.UNSUBSCRIBE_SECRET = SECRET
  process.env.COMPANY_POSTAL_ADDRESS = '345 California Street, Suite 600 | San Francisco, CA 94104'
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

describe('/api/unsubscribe', { concurrency: false }, () => {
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

  const url = (token?: string) => `https://crm.test/api/unsubscribe${token === undefined ? '' : `?t=${encodeURIComponent(token)}`}`
  const get = (token?: string) => unsubscribe.GET({ url: url(token) } as unknown as NextRequest) as Promise<Response>
  const post = (token?: string, accept?: string) =>
    unsubscribe.POST({ url: url(token), headers: new Headers(accept ? { accept } : {}) } as unknown as NextRequest)
  const validToken = () => signUnsubscribeToken('Jane@Example.com', SECRET)

  test('a link click only asks for confirmation and writes nothing', async () => {
    const res = await get(validToken())
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') ?? '', /text\/html/)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const html = await res.text()
    assert.match(html, /Unsubscribe from these emails\?/)
    assert.match(html, /<form method="post" action="\/api\/unsubscribe\?t=/)
    assert.doesNotMatch(html, /You have been unsubscribed/)
    assert.equal(has('email_suppressions').length, 0, 'a prefetching mail scanner must not unsubscribe anyone')
    assert.equal(has('prospect_watchlist').length, 0)
  })

  test('repeated GETs, as from a link scanner, still change nothing', async () => {
    for (let i = 0; i < 3; i++) await get(validToken())
    assert.equal(has('email_suppressions').length, 0)
  })

  test('the confirmation form POST suppresses the normalized address, disqualifies prospects, and shows a page', async () => {
    const res = (await post(validToken(), 'text/html,application/xhtml+xml')) as unknown as Response
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') ?? '', /text\/html/)
    assert.match(await res.text(), /You have been unsubscribed/)

    const insert = has('INSERT INTO email_suppressions')
    assert.equal(insert.length, 1)
    assert.deepEqual(insert[0].values, ['jane@example.com', 'unsubscribed', 'post'])

    const update = has('UPDATE prospect_watchlist')
    assert.equal(update.length, 1)
    assert.match(update[0].text, /status <> 'converted'/)
    assert.deepEqual(update[0].values, ['jane@example.com'])
  })

  test('the RFC 8058 one-click POST from a mail client or another service gets JSON', async () => {
    const res = await post(validToken())
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { ok: true })
    assert.equal(has('INSERT INTO email_suppressions').length, 1)
  })

  test('forged, missing, or malformed tokens are rejected everywhere and write nothing', async () => {
    const tampered = `${Buffer.from('victim@example.com').toString('base64url')}.${validToken().split('.')[1]}`
    for (const token of [tampered, 'garbage', '', undefined]) {
      const page = await get(token)
      assert.equal(page.status, 400)
      assert.match(await page.text(), /not valid/)
      assert.equal((await post(token)).status, 400)
      assert.equal(((await post(token, 'text/html')) as unknown as Response).status, 400)
    }
    assert.equal(has('email_suppressions').length, 0)
    assert.equal(has('prospect_watchlist').length, 0)
  })

  test('with no UNSUBSCRIBE_SECRET configured it refuses rather than trusting any token', async () => {
    const token = validToken()
    delete process.env.UNSUBSCRIBE_SECRET
    assert.equal((await get(token)).status, 500)
    assert.equal((await post(token)).status, 500)
    assert.equal(has('INSERT INTO email_suppressions').length, 0)
  })

  test('if the suppression cannot be recorded it reports failure and does not claim success', async (t) => {
    t.mock.method(console, 'error', () => {})
    failSuppression = true
    const res = (await post(validToken(), 'text/html')) as unknown as Response
    assert.equal(res.status, 500)
    assert.doesNotMatch(await res.text(), /You have been unsubscribed/)
    assert.equal(has('UPDATE prospect_watchlist').length, 0)
  })

  test('it cancels the drip follow-up sequence, and still succeeds if that call fails', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key'
    t.mock.method(console, 'error', () => {})

    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    assert.equal((await post(validToken())).status, 200)
    assert.equal(fetchMock.mock.callCount(), 1)
    const [dripUrl, init] = fetchMock.mock.calls[0].arguments as [string, RequestInit]
    assert.equal(dripUrl, 'https://drip.test/api/drip/cancel')
    assert.deepEqual(JSON.parse(init.body as string), {
      product: 'boxford-outbound', sequence: 'cold-outreach-follow-up', email: 'jane@example.com',
    })

    fetchMock.mock.restore()
    t.mock.method(globalThis, 'fetch', async () => { throw new Error('drip down') })
    assert.equal((await post(validToken())).status, 200)
  })

  test('a GET never calls the drip engine', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key'
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    await get(validToken())
    assert.equal(fetchMock.mock.callCount(), 0)
  })
})

describe('POST /api/webhooks/prospecting/postmark', { concurrency: false }, () => {
  let failSuppression = false
  const outreachRow = { id: 'o1', prospect_id: 'p1', to_email: 'Jane@Example.com' }

  beforeEach(() => {
    installEnv()
    calls = []
    failSuppression = false
    __setSql(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join('?')
      calls.push({ text, values })
      if (text.includes('FROM outreach_queue')) return [outreachRow]
      if (text.includes('INSERT INTO email_suppressions') && failSuppression) throw new Error('db down')
      return []
    })
  })
  afterEach(restoreEnv)

  const call = (body: Record<string, unknown>, authorization?: string) =>
    webhook.POST({
      headers: new Headers(authorization ? { authorization } : {}),
      json: async () => ({ MessageID: 'm-1', Tag: 'prospecting-outreach', ...body }),
    } as unknown as NextRequest)
  const basic = (password: string) => `Basic ${Buffer.from(`postmark:${password}`).toString('base64')}`
  const suppressions = () => has('INSERT INTO email_suppressions').map(c => c.values)

  test('without POSTMARK_WEBHOOK_SECRET it accepts requests, as before', async () => {
    assert.equal((await call({ RecordType: 'Open' })).status, 200)
    assert.equal(has('INSERT INTO outreach_engagement').length, 1)
  })

  test('with POSTMARK_WEBHOOK_SECRET set it rejects missing or wrong credentials before touching anything', async () => {
    process.env.POSTMARK_WEBHOOK_SECRET = 'hook-secret'
    for (const auth of [undefined, 'Bearer hook-secret', basic('wrong'), 'Basic !!!notbase64']) {
      assert.equal((await call({ RecordType: 'SpamComplaint' }, auth)).status, 401, String(auth))
    }
    assert.equal(calls.length, 0)
  })

  test('a blank POSTMARK_WEBHOOK_SECRET fails closed, rejects everything, and says why', async (t) => {
    const errors = t.mock.method(console, 'error', () => {})
    for (const blank of ['', '   ']) {
      process.env.POSTMARK_WEBHOOK_SECRET = blank
      for (const auth of [undefined, basic(''), basic(blank), basic('anything')]) {
        assert.equal((await call({ RecordType: 'SpamComplaint' }, auth)).status, 401, `${JSON.stringify(blank)} / ${String(auth)}`)
      }
    }
    assert.equal(calls.length, 0, 'nothing may be read or written')
    assert.match(String(errors.mock.calls[0].arguments[0]), /set but blank/)
  })

  test('with the right basic-auth password the event is processed', async () => {
    process.env.POSTMARK_WEBHOOK_SECRET = 'hook-secret'
    assert.equal((await call({ RecordType: 'SpamComplaint' }, basic('hook-secret'))).status, 200)
    assert.deepEqual(suppressions(), [['jane@example.com', 'spam_complaint', 'postmark']])
  })

  test('a failed suppression write returns an error so Postmark retries, and writes nothing else first', async (t) => {
    t.mock.method(console, 'error', () => {})
    failSuppression = true
    const res = await call({ RecordType: 'SpamComplaint' })
    assert.equal(res.status, 500)
    assert.equal(has('INSERT INTO outreach_engagement').length, 0, 'a retry must not duplicate engagement rows')
    assert.equal(has('UPDATE prospect_watchlist').length, 0)
  })

  test('hard bounces, and bounces where Postmark deactivated the address, are suppressed and the prospect paused', async () => {
    await call({ RecordType: 'Bounce', Type: 'HardBounce' })
    await call({ RecordType: 'Bounce', Type: 'BadEmailAddress', Inactive: true })
    assert.equal(suppressions().length, 2)
    assert.ok(suppressions().every(v => v[1] === 'hard_bounce'))
    assert.equal(has('UPDATE prospect_watchlist').length, 2)
  })

  test('soft and transient bounces that left the address active are logged but not suppressed', async () => {
    await call({ RecordType: 'Bounce', Type: 'SoftBounce', Inactive: false })
    await call({ RecordType: 'Bounce', Type: 'Transient' })
    assert.equal(suppressions().length, 0)
    assert.equal(has('INSERT INTO outreach_engagement').length, 2)
  })

  test('a recipient unsubscribing through Postmark itself is suppressed and paused, with no engagement row', async () => {
    const res = await call({ RecordType: 'SubscriptionChange', SuppressSending: true })
    assert.equal(res.status, 200)
    assert.deepEqual(suppressions(), [['jane@example.com', 'unsubscribed', 'postmark']])
    assert.equal(has('INSERT INTO outreach_engagement').length, 0)
    assert.equal(has('UPDATE prospect_watchlist').length, 1)
  })

  test('a re-subscribe event changes nothing', async () => {
    await call({ RecordType: 'SubscriptionChange', SuppressSending: false })
    assert.equal(suppressions().length, 0)
    assert.equal(has('UPDATE prospect_watchlist').length, 0)
  })

  test('opens, clicks, and deliveries never suppress, even with stray fields', async () => {
    for (const RecordType of ['Open', 'Click', 'Delivery']) await call({ RecordType, Inactive: true, Type: 'HardBounce' })
    assert.equal(suppressions().length, 0)
  })

  test('suppression is keyed to the recipient on record, not to any address in the request body', async () => {
    await call({ RecordType: 'SpamComplaint', Email: 'victim@example.com' })
    assert.equal(suppressions()[0][0], 'jane@example.com')
  })

  test('the drip cancel uses the normalized address', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key'
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    await call({ RecordType: 'SpamComplaint' })
    assert.equal(JSON.parse((fetchMock.mock.calls[0].arguments[1] as RequestInit).body as string).email, 'jane@example.com')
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

  test('a blank or separator-only postal address counts as missing', async () => {
    for (const blank of ['', '   ', ' | | ', '\n\n']) {
      process.env.COMPANY_POSTAL_ADDRESS = blank
      const res = await call()
      assert.equal(res.status, 500, JSON.stringify(blank))
      assert.deepEqual((await res.json()).missing, ['COMPANY_POSTAL_ADDRESS'])
    }
    assert.equal(sent.length, 0)
    assert.equal(statusUpdates().length, 0)
  })

  test('refuses a non-https APP_BASE_URL, because one-click unsubscribe requires https', async () => {
    process.env.APP_BASE_URL = 'http://crm.test'
    const res = await call()
    assert.equal(res.status, 500)
    assert.match((await res.json()).error, /https/)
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
    assert.match(email.htmlBody, /345 California Street, Suite 600<br>San Francisco, CA 94104/)
    assert.match(email.textBody, /^Hello/)
    assert.match(email.textBody, /San Francisco, CA 94104/)
    assert.equal(email.messageStream, 'outbound')
    assert.equal(email.tag, 'prospecting-outreach')

    const link = /href="(https:\/\/crm\.test\/api\/unsubscribe\?t=[^"]+)"/.exec(email.htmlBody)?.[1]
    assert.ok(link, 'html contains the unsubscribe link')
    const token = decodeURIComponent(new URL(link!).searchParams.get('t')!)
    assert.equal(verifyUnsubscribeToken(token, SECRET), 'jane@example.com')

    assert.equal(email.headers.find(h => h.Name === 'List-Unsubscribe')?.Value, `<${link}>`)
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

  test('follow-ups are enrolled under the normalized address that the cancel paths use', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key'
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    await call()
    assert.equal(fetchMock.mock.callCount(), 1)
    const [enqueueUrl, init] = fetchMock.mock.calls[0].arguments as [URL | string, RequestInit]
    assert.equal(String(enqueueUrl), 'https://drip.test/api/drip/enqueue')
    assert.equal(JSON.parse(init.body as string).email, 'jane@example.com')
    assert.equal(has('drip_enrolled = true').length, 1, 'a successful enrollment is recorded')
  })

  test('when the follow-up enrollment is rejected, the email still counts as sent and the log says why', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key-value'
    t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Invalid API key or product' }, { status: 401 }))
    const errors = t.mock.method(console, 'error', () => {})

    const res = await call()
    assert.equal(res.status, 200)
    assert.match(statusUpdates()[0], /status = 'sent'/)
    assert.equal(has('drip_enrolled = true').length, 0, 'a failed enrollment must not be recorded as enrolled')

    const logged = errors.mock.calls.map(c => String(c.arguments[0])).join('\n')
    assert.match(logged, /Follow-up enrollment failed for outreach q1/)
    assert.match(logged, /drip\.test answered HTTP 401: Invalid API key or product/)
    assert.ok(!logged.includes('drip-key-value'), 'the API key must never be logged')
  })

  test('when the drip settings are missing, the email is sent and the log names the missing setting', async (t) => {
    process.env.DRIP_ENGINE_URL = '   '
    process.env.DRIP_ENGINE_API_KEY = 'drip-key-value'
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
    const errors = t.mock.method(console, 'error', () => {})

    const res = await call()
    assert.equal(res.status, 200)
    assert.equal(fetchMock.mock.callCount(), 0)
    assert.match(errors.mock.calls.map(c => String(c.arguments[0])).join('\n'), /DRIP_ENGINE_URL is missing or blank/)
  })

  test('a network failure reaching the drip engine is logged and does not fail the send', async (t) => {
    process.env.DRIP_ENGINE_URL = 'https://drip.test'
    process.env.DRIP_ENGINE_API_KEY = 'drip-key-value'
    t.mock.method(globalThis, 'fetch', async () => { throw new Error('getaddrinfo ENOTFOUND drip.test') })
    const errors = t.mock.method(console, 'error', () => {})

    assert.equal((await call()).status, 200)
    assert.match(errors.mock.calls.map(c => String(c.arguments[0])).join('\n'), /request to drip\.test failed: getaddrinfo ENOTFOUND/)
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
