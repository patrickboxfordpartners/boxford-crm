/**
 * Lead intake idempotency interval binding.
 *
 * @neondatabase/serverless@1.0.2 turns every sql`...${value}...` interpolation
 * into a positional parameter. INTERVAL '${hours} hours' therefore becomes
 * INTERVAL '$n hours': the placeholder sits inside a string, Postgres does
 * not see a parameter, and the statement throws.
 *
 * This runs the interval queries in app/api/leads/route.ts through that
 * driver and checks the placeholders are real parameters.
 *
 * Run: node tests/leads-idempotency-interval.mjs
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const routePath = join(root, 'app/api/leads/route.ts')
const routeSource = readFileSync(routePath, 'utf8')

const { neon } = require('@neondatabase/serverless')

const IDEMPOTENCY_TTL_HOURS = 2
const idempotencyKey = 'lead@example.com-2026-10-12T18'
const contactId = '11111111-1111-4111-8111-111111111111'

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

function extractSqlTemplates(source) {
  const templates = []
  let cursor = 0
  while (cursor < source.length) {
    const start = source.indexOf('sql`', cursor)
    if (start === -1) break
    let i = start + 4
    let body = ''
    while (i < source.length) {
      if (source[i] === '\\') {
        body += source[i] + (source[i + 1] ?? '')
        i += 2
        continue
      }
      if (source[i] === '`') break
      body += source[i]
      i += 1
    }
    assert(source[i] === '`', 'unterminated sql template in app/api/leads/route.ts')
    templates.push(body)
    cursor = i + 1
  }
  return templates
}

function parameterize(templateBody, bindings) {
  const names = Object.keys(bindings)
  const sql = neon('postgresql://user:pass@localhost/neondb')
  const pending = new Function(...names, 'sql', `return sql\`${templateBody}\``)(
    ...names.map((name) => bindings[name]),
    sql,
  )
  assert(pending.queryData?.toParameterizedQuery, 'neon did not return a parameterized query template')
  return pending.queryData.toParameterizedQuery()
}

function placeholdersInsideStrings(query) {
  const buried = []
  let inString = false
  for (let i = 0; i < query.length; i++) {
    const char = query[i]
    if (char === "'") {
      if (inString && query[i + 1] === "'") {
        i += 1
        continue
      }
      inString = !inString
      continue
    }
    if (inString && char === '$' && /\d/.test(query[i + 1] ?? '')) {
      const match = query.slice(i).match(/^\$(\d+)/)
      buried.push(match[0])
    }
  }
  return buried
}

const intervalTemplates = extractSqlTemplates(routeSource).filter((body) =>
  body.includes('IDEMPOTENCY_TTL_HOURS'),
)

assert(
  intervalTemplates.length === 2,
  `expected 2 idempotency interval queries, found ${intervalTemplates.length}`,
)
assert(
  !routeSource.includes("INTERVAL '${"),
  'app/api/leads/route.ts still interpolates the interval inside a SQL string',
)

const bindings = { IDEMPOTENCY_TTL_HOURS, idempotencyKey, contactId }
const parameterized = intervalTemplates.map((body) => parameterize(body, bindings))

for (const { query, params } of parameterized) {
  const buried = placeholdersInsideStrings(query)
  assert(buried.length === 0, `placeholder inside a SQL string: ${query}`)
  assert(query.includes('MAKE_INTERVAL(hours => $'), `interval is not a bound parameter: ${query}`)
  assert(!query.includes("INTERVAL '"), `legacy INTERVAL string is still present: ${query}`)
  const numbers = [...query.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]))
  assert(numbers.length > 0, `query has no parameters: ${query}`)
  assert(params.length === Math.max(...numbers), `parameter count does not match placeholders: ${query} params=${JSON.stringify(params)}`)
  assert(params.includes(IDEMPOTENCY_TTL_HOURS), `hours value was not bound: ${JSON.stringify(params)}`)
  const withoutPlaceholders = query.replace(/\$\d+/g, '')
  assert(
    !withoutPlaceholders.includes(String(IDEMPOTENCY_TTL_HOURS)),
    `hours value was inlined into SQL: ${query}`,
  )
}

const broken = parameterize("SELECT 1 WHERE NOW() > NOW() - INTERVAL '${IDEMPOTENCY_TTL_HOURS} hours'", {
  IDEMPOTENCY_TTL_HOURS,
})
assert(
  placeholdersInsideStrings(broken.query).length === 1,
  'expected the old INTERVAL string form to hide its placeholder',
)
assert(
  broken.query.includes("INTERVAL '$1 hours'") && broken.params.length === 1,
  `old form should bind a parameter inside the interval string: ${broken.query}`,
)

const [lookup, cleanup] = parameterized
assert(
  JSON.stringify(lookup.params) === JSON.stringify([idempotencyKey, IDEMPOTENCY_TTL_HOURS]),
  `lookup params: ${JSON.stringify(lookup.params)}`,
)
assert(
  JSON.stringify(cleanup.params) === JSON.stringify([IDEMPOTENCY_TTL_HOURS]),
  `cleanup params: ${JSON.stringify(cleanup.params)}`,
)

console.log('leads idempotency interval binding')
for (const { query, params } of parameterized) {
  console.log(`  ${query.replace(/\s+/g, ' ').trim()}`)
  console.log(`  params: ${JSON.stringify(params)}`)
}
console.log('passed')
