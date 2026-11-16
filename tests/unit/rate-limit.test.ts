import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkRateLimit,
  getRateLimitBucketCount,
  resetRateLimitBuckets,
} from '../../lib/rate-limit.ts'

describe('checkRateLimit', () => {
  beforeEach(() => {
    resetRateLimitBuckets()
  })

  it('allows requests up to the limit and blocks the next one', () => {
    const opts = { limit: 3, windowMs: 60_000 }
    assert.equal(checkRateLimit('ip:1', opts, 1000).allowed, true)
    assert.equal(checkRateLimit('ip:1', opts, 2000).allowed, true)
    const third = checkRateLimit('ip:1', opts, 3000)
    assert.equal(third.allowed, true)
    assert.equal(third.remaining, 0)

    const fourth = checkRateLimit('ip:1', opts, 4000)
    assert.equal(fourth.allowed, false)
    assert.equal(fourth.remaining, 0)
  })

  it('allows requests again after the window expires', () => {
    const opts = { limit: 2, windowMs: 10_000 }
    assert.equal(checkRateLimit('ip:2', opts, 1000).allowed, true)
    assert.equal(checkRateLimit('ip:2', opts, 2000).allowed, true)
    assert.equal(checkRateLimit('ip:2', opts, 3000).allowed, false)

    // After windowMs has passed since 1000
    assert.equal(checkRateLimit('ip:2', opts, 11_001).allowed, true)
  })

  it('isolates different keys', () => {
    const opts = { limit: 1, windowMs: 60_000 }
    assert.equal(checkRateLimit('ip:a', opts, 1000).allowed, true)
    assert.equal(checkRateLimit('ip:a', opts, 2000).allowed, false)
    assert.equal(checkRateLimit('ip:b', opts, 2000).allowed, true)
  })

  it('prunes expired inactive keys', () => {
    const opts = { limit: 2, windowMs: 10_000 }
    for (let i = 0; i < 100; i++) {
      checkRateLimit(`old:${i}`, opts, 1000)
    }
    assert.equal(getRateLimitBucketCount(), 100)

    // Advance past windowMs so all 100 old keys are expired; next call triggers prune
    checkRateLimit('new:1', opts, 20_000)
    assert.equal(getRateLimitBucketCount(), 1)
  })
})
