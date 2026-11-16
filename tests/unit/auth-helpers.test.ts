import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { verifySecret } from '../../lib/auth-helpers.ts'

describe('verifySecret', () => {
  it('returns true for matching non-empty secrets', () => {
    assert.equal(verifySecret('my-secret-123', 'my-secret-123'), true)
  })

  it('returns false for mismatched secrets', () => {
    assert.equal(verifySecret('wrong-secret', 'my-secret-123'), false)
    assert.equal(verifySecret('short', 'much-longer-secret'), false)
  })

  it('returns false when either secret is missing or empty', () => {
    assert.equal(verifySecret(undefined, 'secret'), false)
    assert.equal(verifySecret('secret', undefined), false)
    assert.equal(verifySecret(undefined, undefined), false)
    assert.equal(verifySecret(null, null), false)
    assert.equal(verifySecret('', ''), false)
  })

  it('returns false for non-string values without throwing', () => {
    assert.equal(verifySecret(123, 'secret'), false)
    assert.equal(verifySecret({ secret: 'x' }, 'secret'), false)
    assert.equal(verifySecret(true, 'secret'), false)
  })
})
