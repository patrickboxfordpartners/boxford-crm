const BROWSERLESS_TOKEN = process.env.BROWSER_WS_ENDPOINT
  ?.match(/token=([^&]+)/)?.[1] || process.env.BROWSERLESS_TOKEN || ''

export async function captureScreenshot(url: string): Promise<string | null> {
  if (!BROWSERLESS_TOKEN) {
    console.warn('[screenshot] No Browserless token configured')
    return null
  }

  try {
    const res = await fetch(`https://chrome.browserless.io/screenshot?token=${BROWSERLESS_TOKEN}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        options: { fullPage: true, type: 'jpeg', quality: 70 },
        gotoOptions: { waitUntil: 'networkidle2', timeout: 15000 },
        viewport: { width: 1440, height: 900 },
      }),
      signal: AbortSignal.timeout(25000),
    })

    if (!res.ok) {
      console.error('[screenshot] Browserless returned', res.status, await res.text().catch(() => ''))
      return null
    }

    const buffer = await res.arrayBuffer()
    return Buffer.from(buffer).toString('base64')
  } catch (error) {
    console.error('[screenshot] Failed:', error instanceof Error ? error.message : error)
    return null
  }
}

export async function fetchLighthouseScores(url: string): Promise<{
  performance: number
  accessibility: number
  seo: number
  bestPractices: number
} | null> {
  try {
    const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&category=performance&category=accessibility&category=seo&category=best-practices&strategy=mobile`
    const res = await fetch(apiUrl, { signal: AbortSignal.timeout(20000) })
    if (!res.ok) return null

    const data = await res.json()
    const categories = data.lighthouseResult?.categories
    if (!categories) return null

    return {
      performance: Math.round((categories.performance?.score || 0) * 100),
      accessibility: Math.round((categories.accessibility?.score || 0) * 100),
      seo: Math.round((categories.seo?.score || 0) * 100),
      bestPractices: Math.round((categories['best-practices']?.score || 0) * 100),
    }
  } catch {
    return null
  }
}
