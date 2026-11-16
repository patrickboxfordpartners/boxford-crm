import type { NextRequest } from 'next/server'

export interface RateLimitOptions {
  /** Maximum number of requests allowed within `windowMs`. */
  limit: number
  /** Time window in milliseconds. */
  windowMs: number
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: number
}

interface Bucket {
  timestamps: number[]
  expiresAt: number
}

const MAX_BUCKETS = 10_000
const buckets = new Map<string, Bucket>()

function pruneExpiredBuckets(now: number): void {
  for (const [k, bucket] of buckets) {
    if (bucket.expiresAt <= now) {
      buckets.delete(k)
    }
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value
    if (oldestKey === undefined) break
    buckets.delete(oldestKey)
  }
}

/**
 * Extracts a best-effort client IP from standard proxy headers.
 */
export function getClientIp(request: NextRequest | Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  return 'unknown'
}

/**
 * In-memory sliding-window rate limiter.
 * Note: In serverless environments, each warm instance maintains its own window,
 * which still mitigates bursty spam/abuse without external Redis dependencies.
 */
export function checkRateLimit(
  key: string,
  { limit, windowMs }: RateLimitOptions,
  now = Date.now()
): RateLimitResult {
  const windowStart = now - windowMs
  const existing = buckets.get(key)
  const timestamps = existing
    ? existing.timestamps.filter((t) => t > windowStart)
    : []

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now
    buckets.set(key, { timestamps, expiresAt: now + windowMs })
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
    }
  }

  if (!existing && buckets.size >= MAX_BUCKETS) {
    pruneExpiredBuckets(now)
  } else if (buckets.size > 0 && buckets.size % 100 === 0) {
    pruneExpiredBuckets(now)
  }

  timestamps.push(now)
  buckets.set(key, { timestamps, expiresAt: now + windowMs })
  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetAt: (timestamps[0] ?? now) + windowMs,
  }
}

/**
 * Returns the current number of tracked buckets (useful for unit tests).
 */
export function getRateLimitBucketCount(): number {
  return buckets.size
}

/**
 * Clears all rate-limit buckets (useful for unit tests).
 */
export function resetRateLimitBuckets(): void {
  buckets.clear()
}
