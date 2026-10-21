import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanCompanyName,
  extractOrganic,
  hostMatchPattern,
  isBlockedDomain,
  normalizeWebsiteUrl,
  pickTownForToday,
  searchGoogle,
  toProspects,
} from '../../lib/prospecting/sources/brightdata.ts'
import { SOURCING_TOWNS } from '../../lib/prospecting/sources/markets.ts'

const TOWN = { town: 'Portsmouth', state: 'NH', market: 'nh-seacoast' }

test('blocks portals, social sites, national brokerages, and government domains', () => {
  for (const host of ['zillow.com', 'm.zillow.com', 'kw.com', 'compass.com', 'facebook.com', 'town.nh.gov', 'unh.edu']) {
    assert.equal(isBlockedDomain(host), true, host)
  }
  assert.equal(isBlockedDomain('janesmithhomes.com'), false)
  // A lookalike must not be caught by suffix matching.
  assert.equal(isBlockedDomain('notzillow.com'), false)
})

test('normalizes to an origin-only URL without www and drops blocked or invalid URLs', () => {
  assert.equal(normalizeWebsiteUrl('https://www.JaneSmithHomes.com/about?x=1'), 'https://janesmithhomes.com')
  assert.equal(normalizeWebsiteUrl('https://www.zillow.com/profile/jane'), null)
  assert.equal(normalizeWebsiteUrl('not a url'), null)
  assert.equal(normalizeWebsiteUrl('https://localhost/'), null)
})

test('host match pattern is anchored to the whole host', () => {
  const re = new RegExp(hostMatchPattern('rye.com'), 'i')
  for (const stored of [
    'https://rye.com', 'http://www.rye.com', 'https://WWW.Rye.com/', 'https://rye.com/about?x=1',
    'https://rye.com:8080/', 'rye.com', 'WWW.Rye.com/', 'rye.com?x=1', 'www.rye.com#about',
  ]) {
    assert.equal(re.test(stored), true, stored)
  }
  // Substring, suffix, and lookalike hosts must not match.
  for (const stored of [
    'https://tiarye.com', 'https://rye.com.au', 'https://sub.rye.com', 'https://ryexcom',
    'https://xrye.com/rye.com', 'tiarye.com', 'rye.com.au', 'sub.rye.com', 'ryexcom',
    'ftp://rye.com', 'https://other.com/rye.com',
  ]) {
    assert.equal(re.test(stored), false, stored)
  }
  // Regex metacharacters in a host are escaped, not interpreted.
  assert.equal(new RegExp(hostMatchPattern('a.b-c.com'), 'i').test('https://aXb-c.com'), false)
})

test('cleans a page title down to a company name', () => {
  assert.equal(cleanCompanyName('Jane Smith Homes | Portsmouth NH Real Estate', 'janesmithhomes.com'), 'Jane Smith Homes')
  assert.equal(cleanCompanyName('Seacoast Realty - Buy & Sell', 'seacoastrealty.com'), 'Seacoast Realty')
  assert.equal(cleanCompanyName('', 'seacoastrealty.com'), 'seacoastrealty.com')
})

test('extracts organic results from both documented payload shapes', () => {
  const a = extractOrganic({ organic: [{ link: 'https://a.com', title: 'A', description: 'd' }, { title: 'no link' }] })
  assert.deepEqual(a, [{ title: 'A', url: 'https://a.com', description: 'd' }])

  const b = extractOrganic({ results: [{ type: 'organic', url: 'https://b.com', title: 'B' }, { type: 'ad', url: 'https://ad.com', title: 'Ad' }] })
  assert.deepEqual(b, [{ title: 'B', url: 'https://b.com', description: '' }])

  assert.equal(extractOrganic({ something: 'else' }), null)
  assert.equal(extractOrganic(null), null)
  assert.deepEqual(extractOrganic({ organic: [] }), [])
})

test('builds prospects, skipping blocked domains and duplicates', () => {
  const prospects = toProspects(
    [
      { title: 'Jane Smith Homes | Portsmouth', url: 'https://www.janesmithhomes.com/', description: '' },
      { title: 'Jane Smith Homes again', url: 'https://janesmithhomes.com/listings', description: '' },
      { title: 'Zillow agent', url: 'https://www.zillow.com/profile/jane', description: '' },
    ],
    TOWN,
    'real estate agent Portsmouth NH'
  )
  assert.equal(prospects.length, 1)
  assert.deepEqual(prospects[0], {
    companyName: 'Jane Smith Homes',
    websiteUrl: 'https://janesmithhomes.com',
    location: 'Portsmouth, NH',
    market: 'nh-seacoast',
    query: 'real estate agent Portsmouth NH',
  })
})

test('rotates through every town and wraps around', () => {
  const day = (n: number) => new Date(n * 86_400_000)
  const seen = new Set<string>()
  for (let i = 0; i < SOURCING_TOWNS.length; i++) seen.add(pickTownForToday(SOURCING_TOWNS, day(20000 + i)).town)
  assert.equal(seen.size, SOURCING_TOWNS.length)
  assert.equal(
    pickTownForToday(SOURCING_TOWNS, day(20000)).town,
    pickTownForToday(SOURCING_TOWNS, day(20000 + SOURCING_TOWNS.length)).town
  )
})

test('searchGoogle sends the documented request and parses a direct JSON body', async () => {
  let captured: { url: string; init: RequestInit } | undefined
  const fakeFetch = (async (url: string, init: RequestInit) => {
    captured = { url, init }
    return new Response(JSON.stringify({ organic: [{ link: 'https://a.com', title: 'A' }] }), { status: 200 })
  }) as unknown as typeof fetch

  const out = await searchGoogle('real estate agent Portsmouth NH', { apiKey: 'k', zone: 'serp1', fetchImpl: fakeFetch })

  assert.equal(captured?.url, 'https://api.brightdata.com/request')
  const headers = captured?.init.headers as Record<string, string>
  assert.equal(headers.Authorization, 'Bearer k')
  const body = JSON.parse(captured?.init.body as string)
  assert.equal(body.zone, 'serp1')
  assert.equal(body.format, 'raw')
  assert.match(body.url, /^https:\/\/www\.google\.com\/search\?q=real%20estate%20agent%20Portsmouth%20NH/)
  assert.match(body.url, /brd_json=1/)
  assert.ok(captured?.init.signal, 'request must carry a timeout signal')
  assert.equal(out.recognized, true)
  assert.equal(out.results.length, 1)
})

test('searchGoogle unwraps a { body } envelope and flags unknown or non-JSON responses', async () => {
  const respond = (text: string, status = 200) => (async () => new Response(text, { status })) as unknown as typeof fetch

  const wrapped = await searchGoogle('q', {
    apiKey: 'k', zone: 'z',
    fetchImpl: respond(JSON.stringify({ status_code: 200, body: JSON.stringify({ organic: [{ link: 'https://w.com', title: 'W' }] }) })),
  })
  assert.equal(wrapped.recognized, true)
  assert.equal(wrapped.results[0].url, 'https://w.com')

  const unknown = await searchGoogle('q', { apiKey: 'k', zone: 'z', fetchImpl: respond(JSON.stringify({ weird: true })) })
  assert.deepEqual(unknown, { results: [], recognized: false })

  const html = await searchGoogle('q', { apiKey: 'k', zone: 'z', fetchImpl: respond('<html>blocked</html>') })
  assert.deepEqual(html, { results: [], recognized: false })

  await assert.rejects(() => searchGoogle('q', { apiKey: 'k', zone: 'z', fetchImpl: respond('nope', 401) }), /HTTP 401/)
})
