/**
 * Parse a price string like "$5,000" or "$5,000 (F&F: $3,250)" into cents.
 * Takes the first dollar amount found. Returns 0 for null/unmatched input.
 */
export function parsePriceCents(priceStr: string | null | undefined): number {
  if (!priceStr) return 0
  const m = priceStr.match(/\$([0-9,]+)/)
  if (!m) return 0
  return parseInt(m[1].replace(/,/g, ''), 10) * 100
}
