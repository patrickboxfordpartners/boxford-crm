export interface SiteAnalysis {
  url: string
  title: string
  description: string
  techStack: string[]
  analytics: string[]
  socialLinks: string[]
  issues: { category: string; severity: 'critical' | 'warning' | 'info'; detail: string }[]
  mobile: { hasViewport: boolean; hasResponsiveHints: boolean }
  seo: {
    hasTitle: boolean; hasDescription: boolean; hasOgTags: boolean; hasCanonical: boolean
    hasRobotsTxt: boolean; hasSitemap: boolean; hasSchema: boolean
    h1Count: number; h2Count: number; titleLength: number; descriptionLength: number
  }
  performance: {
    htmlSize: number; externalScripts: number; externalStylesheets: number
    imageCount: number; imagesWithoutAlt: number; hasLazyLoading: boolean; hasWebP: boolean
  }
  security: { ssl: boolean; hasHSTS: boolean; hasCSP: boolean; hasXFrame: boolean }
  content: {
    hasContactInfo: boolean; hasCookieBanner: boolean; hasLiveChat: boolean
    hasBlog: boolean; hasEmailCapture: boolean; hasCTA: boolean
    copyrightYear: string | null
  }
  ssl: boolean
  loadTimeMs: number
  scores: { seo: number; performance: number; mobile: number; security: number; content: number; overall: number }
}

export async function analyzeSite(url: string): Promise<SiteAnalysis> {
  const startTime = Date.now()
  let html = ''
  let ssl = url.startsWith('https://')
  const responseHeaders: Record<string, string> = {}

  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
    signal: AbortSignal.timeout(15000),
    redirect: 'follow',
  })

  const headers = response.headers
  headers.forEach((value, key) => {
    responseHeaders[key.toLowerCase()] = value
  })

  html = await response.text()
  const loadTimeMs = Date.now() - startTime

  const isSPA = /id=["']root["']|id=["']__next["']|__NEXT_DATA__|react-root|ng-app/i.test(html)

  const baseUrl = new URL(url).origin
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
  const hasTailwindCSS = /tailwind/i.test(html)
  const hasResponsiveHints = hasTailwindClasses || hasMediaQueries || hasTailwindCSS || isSPA

  const issues: SiteAnalysis['issues'] = []
  if (!ssl)                     issues.push({ category: 'Security',     severity: 'critical', detail: 'Site does not use HTTPS' })
  if (!hasHSTS)                 issues.push({ category: 'Security',     severity: 'warning',  detail: 'Missing HSTS header — browsers can still load over HTTP' })
  if (!hasCSP)                  issues.push({ category: 'Security',     severity: 'info',     detail: 'No Content Security Policy header' })
  if (!hasXFrame)               issues.push({ category: 'Security',     severity: 'info',     detail: 'Missing X-Frame-Options — vulnerable to clickjacking' })
  if (!responseHeaders['x-content-type-options']) issues.push({ category: 'Security', severity: 'info', detail: 'Missing X-Content-Type-Options header' })

  if (!html.match(/<meta[^>]+viewport/i))
                                issues.push({ category: 'Mobile',       severity: 'critical', detail: 'Missing viewport meta tag — not mobile-friendly' })
  if (!hasResponsiveHints && !isSPA)
                                issues.push({ category: 'Mobile',       severity: 'warning',  detail: 'No responsive breakpoints detected' })

  if (!title)                   issues.push({ category: 'SEO',          severity: 'critical', detail: 'Missing page title' })
  else if (title.length < 30)   issues.push({ category: 'SEO',          severity: 'warning',  detail: `Title too short (${title.length} chars) — aim for 50–60` })
  else if (title.length > 65)   issues.push({ category: 'SEO',          severity: 'warning',  detail: `Title too long (${title.length} chars) — gets truncated in SERPs` })
  if (!description)             issues.push({ category: 'SEO',          severity: 'critical', detail: 'Missing meta description — search engines show a random snippet' })
  else if (description.length < 100) issues.push({ category: 'SEO',     severity: 'warning',  detail: `Meta description too short (${description.length} chars)` })
  if (!hasOgTags)               issues.push({ category: 'SEO',          severity: 'warning',  detail: 'Missing Open Graph tags — links look poor when shared on social' })
  if (!hasCanonical)            issues.push({ category: 'SEO',          severity: 'info',     detail: 'No canonical URL tag — duplicate content risk' })
  if (!hasSchema)               issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No structured data / schema markup — missing rich results eligibility' })
  if (!hasRobotsTxt)            issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No robots.txt found' })
  if (!hasSitemap)              issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No sitemap.xml found — search crawlers work harder to discover pages' })
  if (h1Count === 0 && !isSPA)  issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No H1 tag found on page' })
  if (h1Count > 1)              issues.push({ category: 'SEO',          severity: 'info',     detail: `Multiple H1 tags (${h1Count}) — can dilute page focus` })

  if (loadTimeMs > 5000)        issues.push({ category: 'Performance',  severity: 'critical', detail: `Very slow load: ${(loadTimeMs / 1000).toFixed(1)}s — users abandon at 3s` })
  else if (loadTimeMs > 3000)   issues.push({ category: 'Performance',  severity: 'warning',  detail: `Slow load: ${(loadTimeMs / 1000).toFixed(1)}s` })
  if (htmlSize > 500000)        issues.push({ category: 'Performance',  severity: 'warning',  detail: `Large HTML payload: ${(htmlSize / 1024).toFixed(0)}KB — compress and streamline` })
  if (scriptMatches.length > 15) issues.push({ category: 'Performance', severity: 'warning',  detail: `${scriptMatches.length} external scripts — significant render-blocking risk` })
  if (!hasLazyLoading && imgMatches.length > 5)
                                issues.push({ category: 'Performance',  severity: 'warning',  detail: `${imgMatches.length} images with no lazy loading detected` })
  if (!hasWebP)                 issues.push({ category: 'Performance',  severity: 'info',     detail: 'No WebP images detected — modern formats reduce load by 25–35%' })
  if (imagesWithoutAlt > 0)     issues.push({ category: 'Accessibility', severity: 'warning', detail: `${imagesWithoutAlt} image(s) missing alt text — accessibility and SEO impact` })

  if (/jquery/i.test(html))     issues.push({ category: 'Tech Debt',    severity: 'info',     detail: 'Uses jQuery — legacy dependency, harder to modernize' })
  if (/<table[^>]*>[\s\S]*?<tr[\s\S]*?<td/i.test(html))
                                issues.push({ category: 'Design',       severity: 'warning',  detail: 'HTML table-based layout detected — pre-2010 approach' })
  if (copyrightYear && parseInt(copyrightYear) < new Date().getFullYear() - 1)
                                issues.push({ category: 'Content',      severity: 'info',     detail: `Copyright year shows ${copyrightYear} — looks unmaintained` })
  if (analytics.length === 0)   issues.push({ category: 'Analytics',    severity: 'critical', detail: 'No analytics platform detected — flying blind on traffic and conversions' })
  if (!hasContactInfo && !isSPA) issues.push({ category: 'Conversion',  severity: 'warning',  detail: 'No visible phone number or email address detected on page' })
  if (!hasCTA && !isSPA)        issues.push({ category: 'Conversion',   severity: 'warning',  detail: 'No clear call-to-action detected — visitors have nowhere to go' })
  if (!hasEmailCapture && !isSPA) issues.push({ category: 'Conversion', severity: 'info',     detail: 'No email capture form — missing lead generation opportunity' })
  if (!hasLiveChat)             issues.push({ category: 'Conversion',   severity: 'info',     detail: 'No live chat tool — conversion rate lift of 10–30% typical' })

  const seoScore = Math.max(0, 100
    - (!title ? 20 : title.length < 30 || title.length > 65 ? 8 : 0)
    - (!description ? 20 : description.length < 100 ? 8 : 0)
    - (!hasOgTags ? 10 : 0) - (!hasCanonical ? 5 : 0) - (!hasSchema ? 10 : 0)
    - (!hasRobotsTxt ? 8 : 0) - (!hasSitemap ? 8 : 0)
    - (h1Count === 0 ? 10 : h1Count > 1 ? 3 : 0))

  const perfScore = Math.max(0, 100
    - (loadTimeMs > 5000 ? 30 : loadTimeMs > 3000 ? 20 : loadTimeMs > 2000 ? 10 : 0)
    - (htmlSize > 500000 ? 15 : 0) - (scriptMatches.length > 15 ? 15 : scriptMatches.length > 10 ? 8 : 0)
    - (!hasLazyLoading && imgMatches.length > 5 ? 10 : 0) - (!hasWebP ? 5 : 0))

  const mobileScore = Math.max(0, 100
    - (!html.match(/<meta[^>]+viewport/i) ? 50 : 0)
    - (!hasResponsiveHints && !isSPA ? 30 : 0))

  const secScore = Math.max(0, 100
    - (!ssl ? 50 : 0) - (!hasHSTS ? 20 : 0) - (!hasCSP ? 15 : 0) - (!hasXFrame ? 10 : 0))

  const contentScore = Math.max(0, 100
    - (!hasContactInfo && !isSPA ? 20 : 0) - (!hasCTA && !isSPA ? 20 : 0) - (!hasEmailCapture && !isSPA ? 15 : 0)
    - (analytics.length === 0 ? 25 : 0) - (!hasLiveChat ? 10 : 0))

  const overall = Math.round((seoScore + perfScore + mobileScore + secScore + contentScore) / 5)

  return {
    url, title, description, techStack, analytics, socialLinks, issues,
    mobile: { hasViewport: !!(html.match(/<meta[^>]+viewport/i)), hasResponsiveHints },
    seo: { hasTitle: !!title, hasDescription: !!description, hasOgTags, hasCanonical, hasRobotsTxt, hasSitemap, hasSchema, h1Count, h2Count, titleLength: title.length, descriptionLength: description.length },
    performance: { htmlSize, externalScripts: scriptMatches.length, externalStylesheets: styleMatches.length, imageCount: imgMatches.length, imagesWithoutAlt, hasLazyLoading, hasWebP },
    security: { ssl, hasHSTS, hasCSP, hasXFrame },
    content: { hasContactInfo, hasCookieBanner, hasLiveChat, hasBlog, hasEmailCapture, hasCTA, copyrightYear },
    ssl, loadTimeMs,
    scores: { seo: seoScore, performance: perfScore, mobile: mobileScore, security: secScore, content: contentScore, overall },
  }
}
