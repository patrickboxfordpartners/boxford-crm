import { describe, it, expect } from 'vitest'
import { cn, extractDomain } from '../utils'

describe('cn', () => {
  it('joins class names', () => {
    expect(cn('a', 'b')).toBe('a b')
  })

  it('drops falsy values', () => {
    expect(cn('a', false, undefined, null, 'b')).toBe('a b')
  })

  it('merges conflicting tailwind classes (last wins)', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4')
  })
})

describe('extractDomain', () => {
  it('returns null for empty/blank input', () => {
    expect(extractDomain(null)).toBeNull()
    expect(extractDomain(undefined)).toBeNull()
    expect(extractDomain('   ')).toBeNull()
  })

  it('extracts the domain from an email address', () => {
    expect(extractDomain('jane@example.com')).toBe('example.com')
    expect(extractDomain('jane@mail.example.co.uk')).toBe('mail.example.co.uk')
  })

  it('strips a leading www.', () => {
    expect(extractDomain('https://www.example.com/path')).toBe('example.com')
    expect(extractDomain('bob@www.example.com')).toBe('example.com')
  })

  it('parses bare and protocol-prefixed URLs', () => {
    expect(extractDomain('example.com')).toBe('example.com')
    expect(extractDomain('https://example.com')).toBe('example.com')
    expect(extractDomain('http://sub.example.com/a/b?c=d')).toBe('sub.example.com')
  })

  it('appends .com to a single bare word', () => {
    expect(extractDomain('acme')).toBe('acme.com')
  })

  it('returns null for multi-word input with no dot', () => {
    expect(extractDomain('Acme Corporation')).toBeNull()
  })
})
