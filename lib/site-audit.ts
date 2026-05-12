import { chromium, type Browser } from 'playwright-core'
import { analyzeSite, type SiteAnalysis } from './site-analyzer'

export interface DeepSiteAnalysis extends SiteAnalysis {
  screenshot: string
  coreWebVitals: { lcp: number; cls: number; inp: number }
  lighthouseScores?: { performance: number; accessibility: number; seo: number; bestPractices: number }
  renderedHtml: string
}

const BROWSER_TIMEOUT = 5000
const PAGE_TIMEOUT = 20000

async function connectBrowser(): Promise<Browser> {
  const endpoint = process.env.BROWSER_WS_ENDPOINT
  if (!endpoint) throw new Error('BROWSER_WS_ENDPOINT not configured')
  return chromium.connect(endpoint, { timeout: BROWSER_TIMEOUT })
}

async function captureWebVitals(page: import('playwright-core').Page): Promise<{ lcp: number; cls: number; inp: number }> {
  return page.evaluate(() => {
    return new Promise<{ lcp: number; cls: number; inp: number }>((resolve) => {
      const vitals = { lcp: 0, cls: 0, inp: 0 }

      new PerformanceObserver((list) => {
        const entries = list.getEntries()
        const last = entries[entries.length - 1]
        if (last) vitals.lcp = last.startTime
      }).observe({ type: 'largest-contentful-paint', buffered: true })

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if ('hadRecentInput' in entry && !(entry as any).hadRecentInput) {
            vitals.cls += (entry as any).value || 0
          }
        }
      }).observe({ type: 'layout-shift', buffered: true })

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          vitals.inp = Math.max(vitals.inp, (entry as any).duration || 0)
        }
      }).observe({ type: 'event', buffered: true })

      setTimeout(() => resolve(vitals), 3000)
    })
  })
}

async function fetchLighthouseScores(url: string): Promise<{ performance: number; accessibility: number; seo: number; bestPractices: number } | undefined> {
  try {
    const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&category=performance&category=accessibility&category=seo&category=best-practices&strategy=mobile`
    const res = await fetch(apiUrl, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return undefined

    const data = await res.json()
    const categories = data.lighthouseResult?.categories
    if (!categories) return undefined

    return {
      performance: Math.round((categories.performance?.score || 0) * 100),
      accessibility: Math.round((categories.accessibility?.score || 0) * 100),
      seo: Math.round((categories.seo?.score || 0) * 100),
      bestPractices: Math.round((categories['best-practices']?.score || 0) * 100),
    }
  } catch {
    return undefined
  }
}

export async function deepSiteAudit(url: string): Promise<DeepSiteAnalysis> {
  let browser: Browser | null = null

  try {
    browser = await connectBrowser()
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    })
    const page = await context.newPage()

    await page.goto(url, { waitUntil: 'networkidle', timeout: PAGE_TIMEOUT })

    const [screenshot, renderedHtml, vitals, lighthouseScores] = await Promise.all([
      page.screenshot({ fullPage: true, type: 'jpeg', quality: 70 })
        .then(buf => buf.toString('base64')),
      page.content(),
      captureWebVitals(page),
      fetchLighthouseScores(url),
    ])

    await context.close()
    await browser.close()
    browser = null

    const baseAnalysis = await analyzeSiteFromHtml(renderedHtml, url)

    return {
      ...baseAnalysis,
      screenshot,
      coreWebVitals: vitals,
      lighthouseScores: lighthouseScores || undefined,
      renderedHtml,
    }
  } catch (error) {
    if (browser) {
      try { await browser.close() } catch {}
    }
    console.warn('[site-audit] Browser audit failed, falling back to fetch-only:', error)
    const fallback = await analyzeSite(url)
    return {
      ...fallback,
      screenshot: '',
      coreWebVitals: { lcp: 0, cls: 0, inp: 0 },
      renderedHtml: '',
    }
  }
}

async function analyzeSiteFromHtml(html: string, url: string): Promise<SiteAnalysis> {
  const startTime = Date.now()
  const baseUrl = new URL(url).origin
  const ssl = url.startsWith('https://')

  const responseHeaders: Record<string, string> = {}
  try {
    const headRes = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000), redirect: 'follow' })
    headRes.headers.forEach((value, key) => { responseHeaders[key.toLowerCase()] = value })
  } catch {}

  const [robotsRes, sitemapRes] = await Promise.allSettled([
    fetch(`${baseUrl}/robots.txt`, { signal: AbortSignal.timeout(5000) }).then(r => r.ok),
    fetch(`${baseUrl}/sitemap.xml`, { signal: AbortSignal.timeout(5000) }).then(r => r.ok),
  ])
  const hasRobotsTxt = robotsRes.status === 'fulfilled' && robotsRes.value
  const hasSitemap = sitemapRes.status === 'fulfilled' && sitemapRes.value

  const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/i)
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["'](.*?)["']/i)
    || html.match(/<meta[^>]+content=["'](.*?)["'][^>]+name=["']description["']/i)
  const title = titleMatch?.[1]?.trim() || ''
  const description = descMatch?.[1]?.trim() || ''

  const techPatterns: [RegExp, string][] = [
    [/wp-content|wordpress/i, 'WordPress'],
    [/Shopify/i, 'Shopify'],
    [/Squarespace/i, 'Squarespace'],
    [/Wix\.com/i, 'Wix'],
    [/react/i, 'React'],
    [/next\.js|__NEXT_DATA__/i, 'Next.js'],
    [/vue/i, 'Vue.js'],
    [/angular/i, 'Angular'],
    [/jquery/i, 'jQuery'],
    [/bootstrap/i, 'Bootstrap'],
    [/tailwind/i, 'Tailwind CSS'],
    [/webflow/i, 'Webflow'],
    [/gatsby/i, 'Gatsby'],
    [/drupal/i, 'Drupal'],
    [/hubspot/i, 'HubSpot'],
    [/godaddy/i, 'GoDaddy Builder'],
    [/framer/i, 'Framer'],
    [/elementor/i, 'Elementor'],
    [/divi/i, 'Divi'],
  ]
  const techStack = techPatterns.filter(([p]) => p.test(html)).map(([, n]) => n)
  if (techStack.length === 0) techStack.push('Unknown / Custom')

  const analyticsPatterns: [RegExp, string][] = [
    [/gtag\.js|googletagmanager\.com/i, 'Google Tag Manager / GA4'],
    [/analytics\.js|_ga\b/i, 'Google Analytics (UA)'],
    [/fbevents\.js|facebook\.net\/en_US\/fbevents/i, 'Meta Pixel'],
    [/hotjar\.com/i, 'Hotjar'],
    [/clarity\.ms/i, 'Microsoft Clarity'],
    [/segment\.com|analytics\.min\.js/i, 'Segment'],
    [/heap\.io|heapanalytics/i, 'Heap'],
    [/mixpanel/i, 'Mixpanel'],
    [/intercom/i, 'Intercom'],
    [/crisp\.chat/i, 'Crisp'],
    [/cloudflareinsights\.com|cf-beacon/i, 'Cloudflare Web Analytics'],
    [/posthog/i, 'PostHog'],
    [/plausible\.io/i, 'Plausible'],
    [/umami/i, 'Umami'],
  ]
  const analytics = analyticsPatterns.filter(([p]) => p.test(html)).map(([, n]) => n)

  const socialPatterns: [RegExp, string][] = [
    [/linkedin\.com\/company/i, 'LinkedIn'],
    [/twitter\.com|x\.com/i, 'X / Twitter'],
    [/facebook\.com/i, 'Facebook'],
    [/instagram\.com/i, 'Instagram'],
    [/youtube\.com/i, 'YouTube'],
    [/tiktok\.com/i, 'TikTok'],
  ]
  const socialLinks = socialPatterns.filter(([p]) => p.test(html)).map(([, n]) => n)

  const hasOgTags = /<meta[^>]+property=["']og:/i.test(html)
  const hasCanonical = /<link[^>]+rel=["']canonical/i.test(html)
  const hasSchema = /application\/ld\+json|itemtype=["']https?:\/\/schema\.org/i.test(html)
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length
  const h2Count = (html.match(/<h2[\s>]/gi) || []).length

  const isSPA = /id=["']root["']|id=["']__next["']|__NEXT_DATA__|react-root|ng-app/i.test(html)

  const scriptMatches = html.match(/<script[^>]+src=/gi) || []
  const styleMatches = html.match(/<link[^>]+stylesheet/gi) || []
  const htmlSize = new Blob([html]).size
  const imgMatches = html.match(/<img[^>]+>/gi) || []
  const imagesWithoutAlt = imgMatches.filter(img => !/alt=["'][^"']+["']/i.test(img)).length
  const hasLazyLoading = /loading=["']lazy["']/i.test(html)
  const hasWebP = /\.webp/i.test(html)

  const hasHSTS = !!(responseHeaders['strict-transport-security'])
  const hasCSP = !!(responseHeaders['content-security-policy'])
  const hasXFrame = !!(responseHeaders['x-frame-options'])

  const hasContactInfo = /(\+1[\s\-.]?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}|[a-z0-9.]+@[a-z0-9.]+\.[a-z]{2,})/i.test(html)
  const hasCookieBanner = /cookie|gdpr|consent/i.test(html)
  const hasLiveChat = /intercom|drift\.com|tawk\.to|zendesk|livechat|crisp\.chat|freshchat/i.test(html)
  const hasBlog = /\/blog|\/news|\/articles|\/insights/i.test(html)
  const hasEmailCapture = /<input[^>]+type=["']email["']/i.test(html)
  const hasCTA = /book a call|get started|schedule|contact us|free consultation|request a demo/i.test(html)
  const copyrightMatch = html.match(/(?:copyright|©)\s*(\d{4})/i)
  const copyrightYear = copyrightMatch?.[1] || null

  const hasTailwindClasses = /class="[^"]*\b(sm:|md:|lg:|xl:|2xl:)/i.test(html)
  const hasMediaQueries = /@media|max-width|min-width/i.test(html)
  const hasResponsiveHints = hasTailwindClasses || hasMediaQueries || /tailwind/i.test(html) || isSPA
  const hasViewport = !!(html.match(/<meta[^>]+viewport/i))

  const issues: SiteAnalysis['issues'] = []
  if (!ssl)                     issues.push({ category: 'Security',     severity: 'critical', detail: 'Site does not use HTTPS' })
  if (!hasHSTS)                 issues.push({ category: 'Security',     severity: 'warning',  detail: 'Missing HSTS header' })
  if (!hasCSP)                  issues.push({ category: 'Security',     severity: 'info',     detail: 'No Content Security Policy header' })
  if (!hasXFrame)               issues.push({ category: 'Security',     severity: 'info',     detail: 'Missing X-Frame-Options' })
  if (!hasViewport)             issues.push({ category: 'Mobile',       severity: 'critical', detail: 'Missing viewport meta tag' })
  if (!hasResponsiveHints && !isSPA) issues.push({ category: 'Mobile',  severity: 'warning',  detail: 'No responsive breakpoints detected' })
  if (!title)                   issues.push({ category: 'SEO',          severity: 'critical', detail: 'Missing page title' })
  else if (title.length < 30)   issues.push({ category: 'SEO',          severity: 'warning',  detail: `Title too short (${title.length} chars)` })
  else if (title.length > 65)   issues.push({ category: 'SEO',          severity: 'warning',  detail: `Title too long (${title.length} chars)` })
  if (!description)             issues.push({ category: 'SEO',          severity: 'critical', detail: 'Missing meta description' })
  else if (description.length < 100) issues.push({ category: 'SEO',     severity: 'warning',  detail: `Meta description too short (${description.length} chars)` })
  if (!hasOgTags)               issues.push({ category: 'SEO',          severity: 'warning',  detail: 'Missing Open Graph tags' })
  if (!hasCanonical)            issues.push({ category: 'SEO',          severity: 'info',     detail: 'No canonical URL tag' })
  if (!hasSchema)               issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No structured data / schema markup' })
  if (!hasRobotsTxt)            issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No robots.txt found' })
  if (!hasSitemap)              issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No sitemap.xml found' })
  if (h1Count === 0 && !isSPA)  issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No H1 tag found' })
  if (h1Count > 1)              issues.push({ category: 'SEO',          severity: 'info',     detail: `Multiple H1 tags (${h1Count})` })
  if (htmlSize > 500000)        issues.push({ category: 'Performance',  severity: 'warning',  detail: `Large HTML payload: ${(htmlSize / 1024).toFixed(0)}KB` })
  if (scriptMatches.length > 15) issues.push({ category: 'Performance', severity: 'warning',  detail: `${scriptMatches.length} external scripts` })
  if (!hasLazyLoading && imgMatches.length > 5) issues.push({ category: 'Performance', severity: 'warning', detail: `${imgMatches.length} images with no lazy loading` })
  if (!hasWebP)                 issues.push({ category: 'Performance',  severity: 'info',     detail: 'No WebP images detected' })
  if (imagesWithoutAlt > 0)     issues.push({ category: 'Accessibility', severity: 'warning', detail: `${imagesWithoutAlt} image(s) missing alt text` })
  if (/jquery/i.test(html))     issues.push({ category: 'Tech Debt',    severity: 'info',     detail: 'Uses jQuery' })
  if (copyrightYear && parseInt(copyrightYear) < new Date().getFullYear() - 1)
                                issues.push({ category: 'Content',      severity: 'info',     detail: `Copyright year shows ${copyrightYear}` })
  if (analytics.length === 0)   issues.push({ category: 'Analytics',    severity: 'critical', detail: 'No analytics platform detected' })
  if (!hasContactInfo && !isSPA) issues.push({ category: 'Conversion',  severity: 'warning',  detail: 'No visible phone/email detected' })
  if (!hasCTA && !isSPA)        issues.push({ category: 'Conversion',   severity: 'warning',  detail: 'No clear call-to-action detected' })
  if (!hasEmailCapture && !isSPA) issues.push({ category: 'Conversion', severity: 'info',     detail: 'No email capture form' })
  if (!hasLiveChat)             issues.push({ category: 'Conversion',   severity: 'info',     detail: 'No live chat tool' })

  const loadTimeMs = Date.now() - startTime

  const seoScore = Math.max(0, 100
    - (!title ? 20 : title.length < 30 || title.length > 65 ? 8 : 0)
    - (!description ? 20 : description.length < 100 ? 8 : 0)
    - (!hasOgTags ? 10 : 0) - (!hasCanonical ? 5 : 0) - (!hasSchema ? 10 : 0)
    - (!hasRobotsTxt ? 8 : 0) - (!hasSitemap ? 8 : 0)
    - (h1Count === 0 ? 10 : h1Count > 1 ? 3 : 0))

  const perfScore = Math.max(0, 100
    - (htmlSize > 500000 ? 15 : 0) - (scriptMatches.length > 15 ? 15 : scriptMatches.length > 10 ? 8 : 0)
    - (!hasLazyLoading && imgMatches.length > 5 ? 10 : 0) - (!hasWebP ? 5 : 0))

  const mobileScore = Math.max(0, 100
    - (!hasViewport ? 50 : 0)
    - (!hasResponsiveHints && !isSPA ? 30 : 0))

  const secScore = Math.max(0, 100
    - (!ssl ? 50 : 0) - (!hasHSTS ? 20 : 0) - (!hasCSP ? 15 : 0) - (!hasXFrame ? 10 : 0))

  const contentScore = Math.max(0, 100
    - (!hasContactInfo && !isSPA ? 20 : 0) - (!hasCTA && !isSPA ? 20 : 0) - (!hasEmailCapture && !isSPA ? 15 : 0)
    - (analytics.length === 0 ? 25 : 0) - (!hasLiveChat ? 10 : 0))

  const overall = Math.round((seoScore + perfScore + mobileScore + secScore + contentScore) / 5)

  return {
    url, title, description, techStack, analytics, socialLinks, issues,
    mobile: { hasViewport, hasResponsiveHints },
    seo: { hasTitle: !!title, hasDescription: !!description, hasOgTags, hasCanonical, hasRobotsTxt, hasSitemap, hasSchema, h1Count, h2Count, titleLength: title.length, descriptionLength: description.length },
    performance: { htmlSize, externalScripts: scriptMatches.length, externalStylesheets: styleMatches.length, imageCount: imgMatches.length, imagesWithoutAlt, hasLazyLoading, hasWebP },
    security: { ssl, hasHSTS, hasCSP, hasXFrame },
    content: { hasContactInfo, hasCookieBanner, hasLiveChat, hasBlog, hasEmailCapture, hasCTA, copyrightYear },
    ssl, loadTimeMs,
    scores: { seo: seoScore, performance: perfScore, mobile: mobileScore, security: secScore, content: contentScore, overall },
  }
}
