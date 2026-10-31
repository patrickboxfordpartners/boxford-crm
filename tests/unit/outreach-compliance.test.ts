import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COMPLIANCE_FOOTER_MARKER,
  appendComplianceFooter,
  buildComplianceFooter,
  buildUnsubscribeHeaders,
  buildUnsubscribeUrl,
  hasPostalAddress,
  normalizeEmail,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from '../../lib/prospecting/compliance.ts'
import { isWebhookAuthorized, suppressionReason } from '../../lib/prospecting/webhook.ts'

const SECRET = 'test-secret-value'

test('a signed token verifies and returns the normalized email', () => {
  const token = signUnsubscribeToken('  Jane.Smith@Example.COM ', SECRET)
  assert.equal(verifyUnsubscribeToken(token, SECRET), 'jane.smith@example.com')
  assert.equal(normalizeEmail(' A@B.com '), 'a@b.com')
})

test('tokens are rejected when tampered with, signed with another secret, or malformed', () => {
  const token = signUnsubscribeToken('jane@example.com', SECRET)
  const [emailPart, macPart] = token.split('.')

  const otherEmail = Buffer.from('victim@example.com').toString('base64url')
  assert.equal(verifyUnsubscribeToken(`${otherEmail}.${macPart}`, SECRET), null, 'swapped email')
  assert.equal(verifyUnsubscribeToken(`${emailPart}.${macPart.slice(0, -2)}AA`, SECRET), null, 'altered mac')
  assert.equal(verifyUnsubscribeToken(`${emailPart}.`, SECRET), null, 'empty mac')
  assert.equal(verifyUnsubscribeToken(token, 'a-different-secret'), null, 'wrong secret')
  assert.equal(verifyUnsubscribeToken(`${token}.extra`, SECRET), null, 'extra segment')
  assert.equal(verifyUnsubscribeToken('', SECRET), null)
  assert.equal(verifyUnsubscribeToken('garbage', SECRET), null)
})

test('a token for a non-normalized email is rejected even with a valid-looking mac', () => {
  // Guards against two spellings of one address becoming two different suppression entries.
  const emailPart = Buffer.from('Jane@Example.com').toString('base64url')
  assert.equal(verifyUnsubscribeToken(`${emailPart}.AAAA`, SECRET), null)
})

test('the unsubscribe URL targets the API route and encodes the token', () => {
  assert.equal(buildUnsubscribeUrl('https://crm.example.com/', 'a.b'), 'https://crm.example.com/api/unsubscribe?t=a.b')
  assert.equal(buildUnsubscribeUrl('https://crm.example.com', 'a b'), 'https://crm.example.com/api/unsubscribe?t=a%20b')
})

test('the footer carries the sender, postal address, commercial-message notice, and opt-out link', () => {
  const footer = buildComplianceFooter({
    unsubscribeUrl: 'https://crm.example.com/api/unsubscribe?t=abc',
    postalAddress: '345 California St | Suite 600 | San Francisco, CA 94104',
  })

  assert.ok(footer.html.includes(COMPLIANCE_FOOTER_MARKER))
  assert.match(footer.html, /commercial message from Boxford Partners LLC/)
  assert.match(footer.html, /345 California St<br>Suite 600<br>San Francisco, CA 94104/)
  assert.match(footer.html, /href="https:\/\/crm\.example\.com\/api\/unsubscribe\?t=abc"/)

  assert.match(footer.text, /commercial message from Boxford Partners LLC/)
  assert.match(footer.text, /345 California St\nSuite 600\nSan Francisco, CA 94104/)
  assert.match(footer.text, /https:\/\/crm\.example\.com\/api\/unsubscribe\?t=abc/)
})

test('the footer escapes HTML in the address and URL', () => {
  const footer = buildComplianceFooter({
    unsubscribeUrl: 'https://x.test/u?a=1&b="2"',
    postalAddress: '1 Main St <script>alert(1)</script>',
  })
  assert.ok(!footer.html.includes('<script>'))
  assert.match(footer.html, /&lt;script&gt;/)
  assert.match(footer.html, /a=1&amp;b=&quot;2&quot;/)
})

test('the footer is inserted before </body>, or appended when there is no body tag', () => {
  const footer = buildComplianceFooter({ unsubscribeUrl: 'https://x.test/u', postalAddress: '1 Main St' })

  const withBody = appendComplianceFooter({ html: '<html><body><p>Hi</p></body></html>', text: 'Hi' }, footer)
  assert.ok(withBody.html.indexOf(COMPLIANCE_FOOTER_MARKER) < withBody.html.indexOf('</body>'))
  assert.ok(withBody.html.startsWith('<html><body><p>Hi</p>'))
  assert.ok(withBody.text.startsWith('Hi'))

  const bare = appendComplianceFooter({ html: '<p>Hi</p>', text: 'Hi' }, footer)
  assert.ok(bare.html.startsWith('<p>Hi</p>'))
  assert.ok(bare.html.includes(COMPLIANCE_FOOTER_MARKER))
})

test('appending is idempotent and does not invent a plain-text part', () => {
  const footer = buildComplianceFooter({ unsubscribeUrl: 'https://x.test/u', postalAddress: '1 Main St' })

  const once = appendComplianceFooter({ html: '<p>Hi</p>', text: 'Hi' }, footer)
  const twice = appendComplianceFooter({ html: once.html, text: once.text }, footer)
  assert.equal(twice.html, once.html)
  assert.equal(twice.text, once.text)
  assert.equal(once.html.split(COMPLIANCE_FOOTER_MARKER).length - 1, 1)

  // No stored text version means HTML only, never a text part made of just the footer.
  assert.equal(appendComplianceFooter({ html: '<p>Hi</p>', text: null }, footer).text, '')
  assert.equal(appendComplianceFooter({ html: '<p>Hi</p>' }, footer).text, '')
})

test('a postal address only counts when it has at least one real line', () => {
  assert.equal(hasPostalAddress('1 Main St'), true)
  assert.equal(hasPostalAddress('1 Main St | Boston, MA 02110'), true)
  assert.equal(hasPostalAddress('\n1 Main St\n'), true)
  for (const blank of [undefined, '', '   ', '|', ' | | ', '\n\n', ' \n | \n ']) {
    assert.equal(hasPostalAddress(blank), false, JSON.stringify(blank))
  }
})

test('webhook authorization is opt-in, uses basic-auth passwords, and rejects anything else', () => {
  const basic = (user: string, password: string) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`

  // Variable absent: auth is not configured, so accept everything, as before.
  assert.equal(isWebhookAuthorized(null, undefined), true)
  assert.equal(isWebhookAuthorized('anything', undefined), true)

  // Variable present but blank: a misconfiguration, so fail closed rather than silently disabling auth.
  for (const blank of ['', ' ', '   ', '\t', '\n']) {
    assert.equal(isWebhookAuthorized(null, blank), false, `no header, secret ${JSON.stringify(blank)}`)
    assert.equal(isWebhookAuthorized('anything', blank), false, `junk header, secret ${JSON.stringify(blank)}`)
    assert.equal(isWebhookAuthorized(basic('postmark', ''), blank), false, `empty password, secret ${JSON.stringify(blank)}`)
    assert.equal(isWebhookAuthorized(basic('postmark', blank), blank), false, `matching blank password, secret ${JSON.stringify(blank)}`)
  }

  // Secret configured: only the matching basic-auth password passes, whatever the username.
  assert.equal(isWebhookAuthorized(basic('postmark', 's3cret'), 's3cret'), true)
  assert.equal(isWebhookAuthorized(basic('', 's3cret'), 's3cret'), true)
  assert.equal(isWebhookAuthorized(basic('postmark', 's3cret:with:colons'), 's3cret:with:colons'), true)
  for (const header of [null, '', 'Bearer s3cret', basic('postmark', 'wrong'), basic('postmark', ''), 'Basic', 'Basic !!!', `Basic ${Buffer.from('nocolon').toString('base64')}`]) {
    assert.equal(isWebhookAuthorized(header, 's3cret'), false, String(header))
  }
})

test('only events that mean "never email again" produce a suppression reason', () => {
  assert.equal(suppressionReason({ RecordType: 'SpamComplaint' }), 'spam_complaint')
  assert.equal(suppressionReason({ RecordType: 'Bounce', Type: 'HardBounce' }), 'hard_bounce')
  assert.equal(suppressionReason({ RecordType: 'Bounce', Type: 'BadEmailAddress', Inactive: true }), 'hard_bounce')
  assert.equal(suppressionReason({ RecordType: 'SubscriptionChange', SuppressSending: true }), 'unsubscribed')

  assert.equal(suppressionReason({ RecordType: 'Bounce', Type: 'SoftBounce', Inactive: false }), null)
  assert.equal(suppressionReason({ RecordType: 'Bounce', Type: 'Transient' }), null)
  assert.equal(suppressionReason({ RecordType: 'SubscriptionChange', SuppressSending: false }), null)
  for (const RecordType of ['Open', 'Click', 'Delivery', undefined]) {
    assert.equal(suppressionReason({ RecordType, Type: 'HardBounce', Inactive: true, SuppressSending: true }), null, String(RecordType))
  }
})

test('one-click headers follow RFC 8058 and use only an https target', () => {
  assert.deepEqual(buildUnsubscribeHeaders('https://x.test/u?t=1'), [
    { Name: 'List-Unsubscribe', Value: '<https://x.test/u?t=1>' },
    { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' },
  ])
})
