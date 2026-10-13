import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { discountedPriceLabel, parsePriceCents } from '../lib/money.ts'

function depositCents(price: string): number {
  return Math.round(parsePriceCents(price) * 0.5)
}

function balanceCents(price: string, deposit: number): number {
  return Math.max(0, parsePriceCents(price) - deposit)
}

test('friends and family parentheticals are the charged price', () => {
  assert.equal(parsePriceCents('$10,000 (Friends: $8,000)'), 800_000)
  assert.equal(parsePriceCents('$10,000 (Family: $6,500)'), 650_000)
  assert.equal(parsePriceCents('$8,500 (F&F: $5,525)'), 552_500)
  assert.equal(parsePriceCents('$3,250 (F&F: $2,113)'), 211_300)

  assert.equal(depositCents('$10,000 (Friends: $8,000)'), 400_000)
  assert.equal(depositCents('$10,000 (Family: $6,500)'), 325_000)
  assert.equal(depositCents('$8,500 (F&F: $5,525)'), 276_250)

  assert.equal(balanceCents('$10,000 (Friends: $8,000)', 400_000), 400_000)
  assert.equal(balanceCents('$10,000 (Family: $6,500)', 325_000), 325_000)
})

test('plain prices and ranges still use the first dollar amount', () => {
  assert.equal(parsePriceCents('$5,000'), 500_000)
  assert.equal(parsePriceCents('$5,000 - $8,000'), 500_000)
  assert.equal(depositCents('$5,000'), 250_000)
  assert.equal(discountedPriceLabel('$5,000'), null)
  assert.equal(discountedPriceLabel('$5,000 - $8,000'), null)
})

test('discount label is case-insensitive and spacing-tolerant', () => {
  assert.equal(parsePriceCents('$10,000 (friends: $8,000)'), 800_000)
  assert.equal(parsePriceCents('$10,000 (Family:$6,500)'), 650_000)
  assert.equal(parsePriceCents('$10,000 (f&f: $6,000)'), 600_000)
})

test('missing prices are zero and discounted labels format the charged amount', () => {
  assert.equal(parsePriceCents(null), 0)
  assert.equal(parsePriceCents(undefined), 0)
  assert.equal(parsePriceCents(''), 0)
  assert.equal(parsePriceCents('call for pricing'), 0)
  assert.equal(discountedPriceLabel('$10,000 (Friends: $8,000)'), '$8,000')
  assert.equal(discountedPriceLabel('$10,000 (Family: $6,500)'), '$6,500')
  assert.equal(discountedPriceLabel('$8,500 (F&F: $5,525)'), '$5,525')
  assert.equal(discountedPriceLabel(null), null)
})

test('deposit, contract, and proposal balance share the discounted parser', () => {
  const deposit = readFileSync('app/api/proposals/deposit/route.ts', 'utf8')
  const contract = readFileSync('lib/contract-pdf.ts', 'utf8')
  const document = readFileSync('app/proposals/[id]/ProposalDocument.tsx', 'utf8')
  const generate = readFileSync('app/api/proposals/generate/route.ts', 'utf8')

  assert.match(deposit, /parsePriceCents\(priceStr\)/)
  assert.doesNotMatch(deposit, /F&F:\\s\*\\\$/)

  assert.match(contract, /parsePriceCents\(selectedTierPrice\)/)
  assert.match(contract, /discountedPriceLabel\(selectedTierPrice\)/)
  assert.doesNotMatch(contract, /function parsePriceCents/)

  assert.match(document, /parsePriceCents\(selectedTierPrice\)/)
  assert.doesNotMatch(document, /function parsePriceCents/)

  assert.match(generate, /Friends: \$X,XXX/)
  assert.match(generate, /Family: \$X,XXX/)
})
