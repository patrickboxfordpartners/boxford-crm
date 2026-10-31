import { describeError, redactSecrets } from '../errors.ts'

export interface SourcingTown {
  town: string
  state: string
  market: string
}

export interface SerpResult {
  title: string
  url: string
  description: string
}

export interface SourcedProspect {
  companyName: string
  websiteUrl: string
  location: string
  market: string
  query: string
}

export interface SerpSearchOutcome {
  results: SerpResult[]
  recognized: boolean
}

const SERP_ENDPOINT = 'https://api.brightdata.com/request'

// Portals, social networks, directories, and national brokerages. Enrichment does a
// domain-level contact search, so any shared domain would return the wrong people,
// and prospect_watchlist allows one row per website_url.
export const BLOCKED_DOMAINS = [
  'zillow.com', 'realtor.com', 'redfin.com', 'trulia.com', 'homes.com', 'movoto.com',
  'homesnap.com', 'apartments.com', 'loopnet.com', 'yelp.com', 'facebook.com',
  'instagram.com', 'linkedin.com', 'youtube.com', 'twitter.com', 'x.com',
  'pinterest.com', 'tiktok.com', 'nextdoor.com', 'yellowpages.com', 'bbb.org',
  'mapquest.com', 'google.com', 'wikipedia.org', 'indeed.com', 'glassdoor.com',
  'thumbtack.com', 'angi.com', 'houzz.com', 'zocdoc.com', 'reddit.com',
  'kw.com', 'kellerwilliams.com', 'compass.com', 'remax.com', 'coldwellbanker.com',
  'century21.com', 'bhhs.com', 'berkshirehathawayhs.com', 'sothebysrealty.com',
  'exprealty.com', 'weichert.com', 'longandfoster.com', 'howardhanna.com',
  'realogy.com', 'era.com', 'cbrealty.com',
]

export function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
}

export function isBlockedDomain(host: string): boolean {
  if (host.endsWith('.gov') || host.endsWith('.edu')) return true
  return BLOCKED_DOMAINS.some(d => host === d || host.endsWith(`.${d}`))
}

/** Origin-only URL without "www.", or null when the URL is unusable or the domain is blocked. */
export function normalizeWebsiteUrl(url: string): string | null {
  const host = hostnameOf(url)
  if (!host || !host.includes('.') || isBlockedDomain(host)) return null
  return `https://${host}`
}

/**
 * POSIX regex matching a stored website_url for exactly this host, in any of the forms older rows
 * may use (with or without http/https, "www.", or a path). Anchored so that
 * "rye.com" does not match "tiarye.com" or "rye.com.au".
 */
export function hostMatchPattern(host: string): string {
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return `^(https?://)?(www\\.)?${escaped}([/:?#]|$)`
}

export function cleanCompanyName(title: string, host: string): string {
  const first = title.split(/\s[|\-–—•·»:]\s/)[0].trim()
  if (first.length >= 3 && first.length <= 80) return first
  return host
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

/**
 * Pull organic results out of a parsed SERP payload. Bright Data's docs show two shapes
 * (`organic[]` with link/title/description, and `results[]` with url/title), so accept both.
 * Returns null when neither is present so the caller can tell "no results" from "unknown shape".
 */
export function extractOrganic(payload: unknown): SerpResult[] | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>

  if (Array.isArray(p.organic)) {
    return (p.organic as Array<Record<string, unknown>>)
      .map(r => ({ title: asString(r.title), url: asString(r.link) || asString(r.url), description: asString(r.description) }))
      .filter(r => r.url)
  }

  if (Array.isArray(p.results)) {
    return (p.results as Array<Record<string, unknown>>)
      .filter(r => !r.type || r.type === 'organic')
      .map(r => ({ title: asString(r.title), url: asString(r.url) || asString(r.link), description: asString(r.description) }))
      .filter(r => r.url)
  }

  return null
}

export function toProspects(results: SerpResult[], town: SourcingTown, query: string): SourcedProspect[] {
  const seen = new Set<string>()
  const out: SourcedProspect[] = []

  for (const r of results) {
    const websiteUrl = normalizeWebsiteUrl(r.url)
    if (!websiteUrl || seen.has(websiteUrl)) continue
    seen.add(websiteUrl)

    out.push({
      companyName: cleanCompanyName(r.title, hostnameOf(websiteUrl) as string),
      websiteUrl,
      location: `${town.town}, ${town.state}`,
      market: town.market,
      query,
    })
  }

  return out
}

/** Stateless rotation: a different town each day, cycling through the list. */
export function pickTownForToday(towns: SourcingTown[], now: Date = new Date()): SourcingTown {
  const dayNumber = Math.floor(now.getTime() / 86_400_000)
  return towns[dayNumber % towns.length]
}

export async function searchGoogle(
  query: string,
  opts: { apiKey: string; zone: string; fetchImpl?: typeof fetch; timeoutMs?: number }
): Promise<SerpSearchOutcome> {
  const doFetch = opts.fetchImpl ?? fetch
  const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}&hl=en&gl=us&num=20&brd_json=1`

  let res: Response
  try {
    res = await doFetch(SERP_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opts.apiKey}` },
      body: JSON.stringify({ zone: opts.zone, url: googleUrl, format: 'raw' }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
    })
  } catch (error) {
    // Include the underlying cause (DNS, refused connection, timeout), not just "fetch failed".
    throw new Error(`Bright Data SERP request failed: ${describeError(error, [opts.apiKey])}`)
  }

  if (!res.ok) {
    // Bright Data explains most rejections (unknown zone, bad credentials, plan limits) in a header or
    // the body. Keep a short, redacted piece of it so the failure can be diagnosed from the logs.
    const header = res.headers.get('x-brd-err-msg') ?? res.headers.get('x-brd-error') ?? res.headers.get('x-luminati-error')
    let body = ''
    try {
      body = (await res.text()).replace(/\s+/g, ' ').trim().slice(0, 200)
    } catch {
      // Unreadable body; the status alone is reported.
    }
    const detail = redactSecrets([header, body].filter(Boolean).join(' | '), [opts.apiKey])
    throw new Error(`Bright Data SERP request failed with HTTP ${res.status}${detail ? `: ${detail}` : ''}`)
  }

  let payload: unknown
  try {
    payload = JSON.parse(await res.text())
  } catch {
    return { results: [], recognized: false }
  }

  // Some response modes wrap the page as { status_code, headers, body }.
  if (payload && typeof payload === 'object' && typeof (payload as Record<string, unknown>).body === 'string') {
    try {
      payload = JSON.parse((payload as { body: string }).body)
    } catch {
      return { results: [], recognized: false }
    }
  }

  const results = extractOrganic(payload)
  return results ? { results, recognized: true } : { results: [], recognized: false }
}
