export interface DetectedSignal {
  signalType: 'job_posting' | 'news' | 'ad_spend' | 'bad_reviews'
  title: string
  detail: string
  sourceUrl: string
  relevanceScore: number
  rawData: Record<string, unknown>
}

const TAVILY_API_KEY = process.env.TAVILY_API_KEY

async function tavilySearch(query: string, maxResults = 5): Promise<Array<{ title: string; url: string; content: string }>> {
  if (!TAVILY_API_KEY) return []

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: TAVILY_API_KEY,
        query,
        max_results: maxResults,
        search_depth: 'basic',
      }),
    })

    if (!res.ok) return []
    const data = await res.json()
    return data.results || []
  } catch {
    return []
  }
}

export async function detectJobPostings(companyName: string): Promise<DetectedSignal[]> {
  const results = await tavilySearch(
    `"${companyName}" hiring OR "job opening" site:indeed.com OR site:linkedin.com/jobs`,
    5
  )

  const signals: DetectedSignal[] = []
  const marketingKeywords = /marketing|digital|web|seo|content|e-commerce|social media|brand/i
  const devKeywords = /developer|engineer|software|full.?stack|front.?end|back.?end/i

  for (const r of results) {
    const isMarketing = marketingKeywords.test(r.title + r.content)
    const isDev = devKeywords.test(r.title + r.content)
    const relevance = isMarketing ? 80 : isDev ? 70 : 40

    signals.push({
      signalType: 'job_posting',
      title: r.title.slice(0, 200),
      detail: isMarketing ? 'Hiring for marketing/digital role' : isDev ? 'Hiring developers' : 'General hiring activity',
      sourceUrl: r.url,
      relevanceScore: relevance,
      rawData: { content: r.content.slice(0, 500) },
    })
  }

  return signals.slice(0, 2)
}

export async function detectNews(companyName: string): Promise<DetectedSignal[]> {
  const results = await tavilySearch(
    `"${companyName}" expansion OR funding OR "new location" OR rebrand OR launch`,
    5
  )

  const signals: DetectedSignal[] = []
  const highIntent = /expansion|new location|rebrand|redesign|funding|raised|series/i
  const medIntent = /launch|partnership|hire|growth/i

  for (const r of results) {
    const isHigh = highIntent.test(r.title + r.content)
    const isMed = medIntent.test(r.title + r.content)
    if (!isHigh && !isMed) continue

    signals.push({
      signalType: 'news',
      title: r.title.slice(0, 200),
      detail: isHigh ? 'Growth/expansion signal' : 'Business activity detected',
      sourceUrl: r.url,
      relevanceScore: isHigh ? 90 : 60,
      rawData: { content: r.content.slice(0, 500) },
    })
  }

  return signals.slice(0, 2)
}

export async function detectAdSpend(companyName: string, websiteUrl: string): Promise<DetectedSignal[]> {
  const results = await tavilySearch(`"${companyName}" site:google.com`, 3)

  const adIndicators = /sponsored|ad|advertisement/i
  const signals: DetectedSignal[] = []

  for (const r of results) {
    if (adIndicators.test(r.content)) {
      signals.push({
        signalType: 'ad_spend',
        title: `${companyName} appears to be running paid ads`,
        detail: 'Detected ad spend — if their landing page scores poorly, they are wasting budget',
        sourceUrl: websiteUrl,
        relevanceScore: 75,
        rawData: { searchResult: r.content.slice(0, 500) },
      })
      break
    }
  }

  return signals
}

export async function detectBadReviews(companyName: string, location?: string): Promise<DetectedSignal[]> {
  const query = location
    ? `"${companyName}" "${location}" reviews poor OR bad OR terrible OR website`
    : `"${companyName}" reviews poor OR bad OR website`

  const results = await tavilySearch(query, 5)
  const signals: DetectedSignal[] = []

  const websiteComplaint = /website|online|booking|order|slow|broken|mobile|app/i

  for (const r of results) {
    const mentionsWebsite = websiteComplaint.test(r.content)
    if (!mentionsWebsite) continue

    signals.push({
      signalType: 'bad_reviews',
      title: `Negative reviews mentioning online experience`,
      detail: r.content.slice(0, 200),
      sourceUrl: r.url,
      relevanceScore: 85,
      rawData: { content: r.content.slice(0, 500) },
    })
  }

  return signals.slice(0, 1)
}

export async function detectAllSignals(
  companyName: string,
  websiteUrl: string,
  location?: string,
  monitorTypes: string[] = ['job_posting', 'news', 'ad_spend', 'bad_reviews']
): Promise<DetectedSignal[]> {
  const allSignals: DetectedSignal[] = []

  const tasks: Promise<DetectedSignal[]>[] = []
  if (monitorTypes.includes('job_posting')) tasks.push(detectJobPostings(companyName))
  if (monitorTypes.includes('news')) tasks.push(detectNews(companyName))
  if (monitorTypes.includes('ad_spend')) tasks.push(detectAdSpend(companyName, websiteUrl))
  if (monitorTypes.includes('bad_reviews')) tasks.push(detectBadReviews(companyName, location || undefined))

  const results = await Promise.allSettled(tasks)
  for (const r of results) {
    if (r.status === 'fulfilled') allSignals.push(...r.value)
  }

  return allSignals
}
