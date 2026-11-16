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
}

const buckets = new Map<string, Bucket>()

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
    buckets.set(key, { timestamps })
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
    }
  }

  timestamps.push(now)
  buckets.set(key, { timestamps })
  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetAt: (timestamps[0] ?? now) + windowMs,
  }
}

/**
 * Clears all rate-limit buckets (useful for unit tests).
 */
export function resetRateLimitBuckets(): void {
  buckets.clear()
}
