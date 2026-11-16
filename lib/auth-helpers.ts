import { timingSafeEqual } from 'node:crypto'

/**
 * Constant-time secret comparison.
 * Returns `false` if either value is missing/empty or lengths differ,
 * preventing both undefined-env-var bypasses and timing attacks.
 */
export function verifySecret(
  provided: unknown,
  expected: unknown
): boolean {
  if (
    typeof provided !== 'string' ||
    typeof expected !== 'string' ||
    !provided ||
    !expected
  ) {
    return false
  }
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
