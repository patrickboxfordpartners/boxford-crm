import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  sanitizePhoneForSms,
  buildImessageHref,
  buildProposalSmsBody,
} from '../../lib/imessage.ts'

describe('sanitizePhoneForSms', () => {
  it('preserves leading + and strips formatting', () => {
    assert.equal(sanitizePhoneForSms('+1 (603) 555-1234'), '+16035551234')
  })

  it('strips formatting without leading +', () => {
    assert.equal(sanitizePhoneForSms('(603) 555-1234'), '6035551234')
  })

  it('returns empty string for too-short or empty numbers', () => {
    assert.equal(sanitizePhoneForSms(''), '')
    assert.equal(sanitizePhoneForSms(null), '')
    assert.equal(sanitizePhoneForSms('12345'), '')
  })

  it('returns empty string for too-long numbers', () => {
    assert.equal(sanitizePhoneForSms('1234567890123456'), '')
  })

  it('strips trailing phone extensions before extracting digits', () => {
    assert.equal(sanitizePhoneForSms('+1 (603) 555-1234 x45'), '+16035551234')
    assert.equal(sanitizePhoneForSms('603-555-1234 ext. 102'), '6035551234')
    assert.equal(sanitizePhoneForSms('+1 603 555 1234, extension 9'), '+16035551234')
    assert.equal(sanitizePhoneForSms('603-555-1234 #12'), '6035551234')
  })
})

describe('buildImessageHref', () => {
  it('builds sms: URI without body', () => {
    assert.equal(buildImessageHref('+1 (603) 555-1234'), 'sms:+16035551234')
  })

  it('builds sms: URI with encoded body', () => {
    assert.equal(
      buildImessageHref('+16035551234', 'Hi there!'),
      'sms:+16035551234?body=Hi%20there!'
    )
  })

  it('returns null for invalid phone', () => {
    assert.equal(buildImessageHref('abc', 'Hello'), null)
  })
})

describe('buildProposalSmsBody', () => {
  it('formats default proposal message with first name and company', () => {
    const msg = buildProposalSmsBody({
      contactName: 'Jane Doe',
      companyName: 'Acme Corp',
      trackingUrl: 'https://example.com/p/123',
    })
    assert.match(msg, /^Hi Jane, I've prepared a proposal for Acme Corp\./)
    assert.match(msg, /https:\/\/example\.com\/p\/123/)
  })

  it('uses custom message when provided', () => {
    const msg = buildProposalSmsBody({
      contactName: 'Jane Doe',
      customMessage: 'Quick follow-up on our call',
      trackingUrl: 'https://example.com/p/123',
    })
    assert.equal(msg, 'Quick follow-up on our call\n\nhttps://example.com/p/123')
  })
})
