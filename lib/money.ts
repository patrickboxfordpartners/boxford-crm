/**
 * Parse a proposal price string into cents.
 *
 * Friends, family, and legacy F&F discounts are the amount that gets charged:
 *   "$10,000 (Friends: $8,000)" → 800000   (20% off)
 *   "$10,000 (Family: $6,500)"  → 650000   (35% off)
 *   "$8,500 (F&F: $5,525)"      → 552500
 * Otherwise the first dollar amount is used:
 *   "$5,000" → 500000
 *   "$5,000 - $8,000" → 500000
 * Returns 0 for null, empty, or unmatched input.
 *
 * Generate prompts in app/api/proposals/generate/route.ts must keep the
 * "Friends:" / "Family:" labels. Deposit, the contract, and the balance
 * all go through this parser.
 */
const DISCOUNTED_PRICE = /(?:F&F|Friends|Family):\s*\$([0-9,]+)/i
const FIRST_PRICE = /\$([0-9,]+)/

function dollarsToCents(raw: string): number {
  return parseInt(raw.replace(/,/g, ''), 10) * 100
}

export function parsePriceCents(priceStr: string | null | undefined): number {
  if (!priceStr) return 0
  const match = priceStr.match(DISCOUNTED_PRICE) || priceStr.match(FIRST_PRICE)
  if (!match) return 0
  return dollarsToCents(match[1])
}

/**
 * Charged dollar label when a friends/family discount is present.
 * Returns null when the string should be shown as written (plain price or a range).
 */
export function discountedPriceLabel(priceStr: string | null | undefined): string | null {
  if (!priceStr) return null
  const discounted = priceStr.match(DISCOUNTED_PRICE)
  if (!discounted) return null
  const dollars = parseInt(discounted[1].replace(/,/g, ''), 10)
  return `$${dollars.toLocaleString('en-US')}`
}
