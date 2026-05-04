import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { trackedAICall } from '@/lib/ai-usage'
import puppeteer from 'puppeteer-core'
import chromium from '@sparticuz/chromium'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const XAI_API_KEY = process.env.XAI_API_KEY

// ── Types ─────────────────────────────────────────────────────

interface SiteAnalysis {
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

// ── Site Analysis ─────────────────────────────────────────────

async function analyzeSite(url: string): Promise<SiteAnalysis> {
  const startTime = Date.now()
  let html = ''
  let ssl = url.startsWith('https://')
  const responseHeaders: Record<string, string> = {}

  // Launch headless browser to render JavaScript
  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: { width: 1920, height: 1080 },
    executablePath: await chromium.executablePath(),
    headless: true,
  })

  try {
    const page = await browser.newPage()

    // Set mobile viewport to test responsiveness
    await page.setViewport({ width: 375, height: 667 })

    // Navigate and wait for JavaScript to execute
    const response = await page.goto(url, {
      waitUntil: 'networkidle0',
      timeout: 15000,
    })

    // Get response headers
    if (response) {
      const headers = response.headers()
      Object.keys(headers).forEach(key => {
        responseHeaders[key.toLowerCase()] = headers[key]
      })
    }

    // Get rendered HTML after JavaScript execution
    html = await page.content()

  } finally {
    await browser.close()
  }

  const loadTimeMs = Date.now() - startTime

  // Fetch robots.txt and sitemap in parallel (best-effort)
  const baseUrl = new URL(url).origin
  const [robotsRes, sitemapRes] = await Promise.allSettled([
    fetch(`${baseUrl}/robots.txt`, { signal: AbortSignal.timeout(5000) }).then(r => r.ok),
    fetch(`${baseUrl}/sitemap.xml`, { signal: AbortSignal.timeout(5000) }).then(r => r.ok),
  ])
  const hasRobotsTxt = robotsRes.status === 'fulfilled' && robotsRes.value
  const hasSitemap = sitemapRes.status === 'fulfilled' && sitemapRes.value

  // ── Basic meta ──
  const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/i)
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["'](.*?)["']/i)
    || html.match(/<meta[^>]+content=["'](.*?)["'][^>]+name=["']description["']/i)
  const title = titleMatch?.[1]?.trim() || ''
  const description = descMatch?.[1]?.trim() || ''

  // ── Tech stack ──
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

  // ── Analytics ──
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
  ]
  const analytics = analyticsPatterns.filter(([p]) => p.test(html)).map(([, n]) => n)

  // ── Social links ──
  const socialPatterns: [RegExp, string][] = [
    [/linkedin\.com\/company/i, 'LinkedIn'],
    [/twitter\.com|x\.com/i, 'X / Twitter'],
    [/facebook\.com/i, 'Facebook'],
    [/instagram\.com/i, 'Instagram'],
    [/youtube\.com/i, 'YouTube'],
    [/tiktok\.com/i, 'TikTok'],
  ]
  const socialLinks = socialPatterns.filter(([p]) => p.test(html)).map(([, n]) => n)

  // ── SEO ──
  const hasOgTags = /<meta[^>]+property=["']og:/i.test(html)
  const hasCanonical = /<link[^>]+rel=["']canonical/i.test(html)
  const hasSchema = /application\/ld\+json|itemtype=["']https?:\/\/schema\.org/i.test(html)
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length
  const h2Count = (html.match(/<h2[\s>]/gi) || []).length

  // ── Performance ──
  const scriptMatches = html.match(/<script[^>]+src=/gi) || []
  const styleMatches = html.match(/<link[^>]+stylesheet/gi) || []
  const htmlSize = new Blob([html]).size
  const imgMatches = html.match(/<img[^>]+>/gi) || []
  const imagesWithoutAlt = imgMatches.filter(img => !/alt=["'][^"']+["']/i.test(img)).length
  const hasLazyLoading = /loading=["']lazy["']/i.test(html)
  const hasWebP = /\.webp/i.test(html)

  // ── Security ──
  const hasHSTS = !!(responseHeaders['strict-transport-security'])
  const hasCSP = !!(responseHeaders['content-security-policy'])
  const hasXFrame = !!(responseHeaders['x-frame-options'])

  // ── Content signals ──
  const hasContactInfo = /(\+1[\s\-.]?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}|[a-z0-9.]+@[a-z0-9.]+\.[a-z]{2,})/i.test(html)
  const hasCookieBanner = /cookie|gdpr|consent/i.test(html)
  const hasLiveChat = /intercom|drift\.com|tawk\.to|zendesk|livechat|crisp\.chat|freshchat/i.test(html)
  const hasBlog = /\/blog|\/news|\/articles|\/insights/i.test(html)
  const hasEmailCapture = /<input[^>]+type=["']email["']/i.test(html)
  const hasCTA = /book a call|get started|schedule|contact us|free consultation|request a demo/i.test(html)
  const copyrightMatch = html.match(/(?:copyright|©)\s*(\d{4})/i)
  const copyrightYear = copyrightMatch?.[1] || null

  // ── Build issues list ──
  const issues: SiteAnalysis['issues'] = []
  if (!ssl)                     issues.push({ category: 'Security',     severity: 'critical', detail: 'Site does not use HTTPS' })
  if (!hasHSTS)                 issues.push({ category: 'Security',     severity: 'warning',  detail: 'Missing HSTS header — browsers can still load over HTTP' })
  if (!hasCSP)                  issues.push({ category: 'Security',     severity: 'info',     detail: 'No Content Security Policy header' })
  if (!hasXFrame)               issues.push({ category: 'Security',     severity: 'info',     detail: 'Missing X-Frame-Options — vulnerable to clickjacking' })
  if (!responseHeaders['x-content-type-options']) issues.push({ category: 'Security', severity: 'info', detail: 'Missing X-Content-Type-Options header' })

  if (!html.match(/<meta[^>]+viewport/i))
                                issues.push({ category: 'Mobile',       severity: 'critical', detail: 'Missing viewport meta tag — not mobile-friendly' })
  if (!/@media|max-width|min-width/i.test(html))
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
  if (h1Count === 0)            issues.push({ category: 'SEO',          severity: 'warning',  detail: 'No H1 tag found on page' })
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
  if (!hasContactInfo)          issues.push({ category: 'Conversion',   severity: 'warning',  detail: 'No visible phone number or email address detected on page' })
  if (!hasCTA)                  issues.push({ category: 'Conversion',   severity: 'warning',  detail: 'No clear call-to-action detected — visitors have nowhere to go' })
  if (!hasEmailCapture)         issues.push({ category: 'Conversion',   severity: 'info',     detail: 'No email capture form — missing lead generation opportunity' })
  if (!hasLiveChat)             issues.push({ category: 'Conversion',   severity: 'info',     detail: 'No live chat tool — conversion rate lift of 10–30% typical' })

  // ── Scores (0–100) ──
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
    - (!/@media|max-width|min-width/i.test(html) ? 30 : 0))

  const secScore = Math.max(0, 100
    - (!ssl ? 50 : 0) - (!hasHSTS ? 20 : 0) - (!hasCSP ? 15 : 0) - (!hasXFrame ? 10 : 0))

  const contentScore = Math.max(0, 100
    - (!hasContactInfo ? 20 : 0) - (!hasCTA ? 20 : 0) - (!hasEmailCapture ? 15 : 0)
    - (analytics.length === 0 ? 25 : 0) - (!hasLiveChat ? 10 : 0))

  const overall = Math.round((seoScore + perfScore + mobileScore + secScore + contentScore) / 5)

  // Enhanced responsive detection: check for @media queries, Tailwind classes, or viewport breakpoints
  const hasTailwindClasses = /class="[^"]*\b(sm:|md:|lg:|xl:|2xl:)/i.test(html)
  const hasMediaQueries = /@media|max-width|min-width/i.test(html)
  const hasResponsiveHints = hasTailwindClasses || hasMediaQueries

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

// ── AI Generation (client-facing, 30k ft view) ───────────────

async function generateProposal(
  companyName: string, contactName: string, contactEmail: string,
  brief: string, analysis: SiteAnalysis, discountTier: 'none' | 'friends' | 'family'
) {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

  const criticalCount = analysis.issues.filter(i => i.severity === 'critical').length
  const warningCount = analysis.issues.filter(i => i.severity === 'warning').length
  const topIssues = analysis.issues
    .filter(i => i.severity === 'critical' || i.severity === 'warning')
    .slice(0, 6)
    .map(i => `- ${i.category}: ${i.detail}`)
    .join('\n')

  const hasWebsite = analysis.url && analysis.scores.overall > 0

  const prompt = `You are a senior consultant at Boxford Partners, a technology consulting firm that modernizes businesses through website rebuilds, AI integration, CRM systems, and marketing automation.

Generate a client-facing proposal as JSON. The tone is professional and strategic — speak in business outcomes, not technical jargon. The client does not need to know about meta tags or HSTS headers; they need to understand what is costing them leads, customers, and revenue.

## Client
- Company: ${companyName}
- Contact: ${contactName} (${contactEmail || 'no email'})
- Website: ${analysis.url || 'No website currently (greenfield opportunity)'}
- Brief: ${brief}
${hasWebsite ? `- Overall digital health score: ${analysis.scores.overall}/100` : '- Status: No existing website — greenfield build'}

${hasWebsite ? `## Key Business Signals
- Analytics: ${analysis.analytics.length ? analysis.analytics.join(', ') : 'None detected — no visibility into traffic or conversions'}
- Load time: ${analysis.loadTimeMs}ms${analysis.loadTimeMs > 3000 ? ' (visitors are leaving before the page loads)' : ''}
- Mobile-ready: ${analysis.mobile.hasViewport ? 'Yes' : 'No — over 60% of web traffic is mobile'}
- Platform: ${analysis.techStack.join(', ')}
- Social presence: ${analysis.socialLinks.length ? analysis.socialLinks.join(', ') : 'Not detected'}
- ${criticalCount} critical issue(s), ${warningCount} warnings identified

## Top Issues (frame as business problems, not technical ones)
${topIssues || 'No major issues detected'}` : `## Opportunity
This is a greenfield build — no legacy technical debt, no migration constraints. You can build the right foundation from day one:
- Modern tech stack optimized for performance and SEO
- Analytics and conversion tracking baked in from launch
- Mobile-first design (60%+ of traffic is mobile)
- Scalable architecture that grows with the business
- No compromise on security or best practices`}

## Output Format
Return ONLY a JSON object:
{
  "executiveSummary": "2-3 paragraphs. Frame the current situation as a business opportunity — what they are losing, what is possible, why now is the right time. Be specific to ${companyName}. ${hasWebsite ? 'Mention the digital health score naturally.' : 'Frame the greenfield opportunity positively — no legacy debt, clean slate, modern foundation.'} Do NOT use technical terms.",
  "currentState": {
    "overview": "Plain-language description of where their digital presence is today and what it means for their business.${hasWebsite ? '' : ' For greenfield: explain the competitive advantage of starting fresh vs inheriting legacy problems.'}",
    "strengths": ["${hasWebsite ? 'genuine business strengths visible from the site and brief' : 'business strengths from brief, industry positioning, market opportunity'}"],
    "issues": ["${hasWebsite ? 'business-impact framing of top problems — e.g. \'No analytics means every marketing dollar is a guess\' not \'missing gtag.js\'' : 'business gaps without a website — e.g. \'No online presence means missing 70% of customers who research before buying\', \'Relying on word-of-mouth limits growth velocity\''}"]
  },
  "proposedSolution": {
    "overview": "Strategic overview of the recommended approach — phases, priorities, and why this sequence.",
    "phases": [{ "name": "...", "description": "...", "deliverables": ["..."], "timeline": "X weeks" }]
  },
  "pricing": [
    { "name": "Foundation", "price": "$X,XXX", "timeline": "X weeks", "description": "...", "deliverables": ["..."], "highlighted": false },
    { "name": "Growth", "price": "$X,XXX", "timeline": "X weeks", "description": "...", "deliverables": ["..."], "highlighted": true },
    { "name": "Enterprise", "price": "$XX,XXX", "timeline": "X weeks", "description": "...", "deliverables": ["..."], "highlighted": false }
  ],
  "whyBoxford": ["3-5 reasons — outcomes-focused, not feature lists"],
  "nextSteps": ["3-4 concrete steps"]
}

## Pricing
- Base ranges: Simple rebuild $3k–$8k | Site + CRM/email $8k–$15k | Full transformation $15k–$35k | Enterprise $25k–$60k+
${discountTier === 'friends' ? '- Friends Discount: Apply 20% discount to ALL tiers. Format: "$X,XXX (Friends: $X,XXX)" where second number is 80% of first. Mention friends pricing warmly in the executive summary.' : ''}
${discountTier === 'family' ? '- Family Discount: Apply 35% discount to ALL tiers. Format: "$X,XXX (Family: $X,XXX)" where second number is 65% of first. Mention family pricing warmly in the executive summary.' : ''}
- Mark recommended tier as highlighted: true

## Always Include
Add to nextSteps or whyBoxford: "Referral Reward: For every client you refer to Boxford Partners, $200 comes off your monthly rebilling for 6 months — $1,200 in savings per referral."

Return ONLY JSON, no markdown.`

  // Wrapped in AI usage tracking
  const proposal = await trackedAICall(
    {
      provider: 'xai',
      model: 'grok-3',
      operation: 'text-generation',
      project: 'boxford-crm',
      feature: 'proposals',
    },
    async () => {
      const res = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
        body: JSON.stringify({
          model: 'grok-3-latest',
          messages: [
            { role: 'system', content: 'You respond with valid JSON only. No markdown, no explanation.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 4000,
        }),
      })

      if (!res.ok) throw new Error(`Grok API error: ${res.status}`)
      const data = await res.json()
      const content = data.choices?.[0]?.message?.content?.trim()
      if (!content) throw new Error('Empty AI response')

      const jsonStr = content.replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
      const proposalData = JSON.parse(jsonStr)

      // Extract token usage from response
      const inputTokens = data.usage?.prompt_tokens || prompt.length / 4
      const outputTokens = data.usage?.completion_tokens || content.length / 4

      return {
        result: { ...proposalData, date: today, companyName, contactName, contactEmail },
        inputTokens,
        outputTokens,
      }
    }
  )

  return proposal
}

// ── Internal Audit Email ──────────────────────────────────────

function scoreColor(score: number) {
  if (score >= 80) return '#16a34a'
  if (score >= 60) return '#d97706'
  return '#dc2626'
}

function scoreBg(score: number) {
  if (score >= 80) return '#f0fdf4'
  if (score >= 60) return '#fffbeb'
  return '#fef2f2'
}

function severityColor(severity: string) {
  if (severity === 'critical') return '#dc2626'
  if (severity === 'warning') return '#d97706'
  return '#6b7280'
}

async function sendInternalAuditEmail(
  companyName: string, contactName: string, contactEmail: string,
  companyUrl: string, brief: string, analysis: SiteAnalysis, proposalId: string
) {
  const proposalUrl = `https://boxford-crm.vercel.app/proposals/${proposalId}`
  const issuesBySeverity = {
    critical: analysis.issues.filter(i => i.severity === 'critical'),
    warning: analysis.issues.filter(i => i.severity === 'warning'),
    info: analysis.issues.filter(i => i.severity === 'info'),
  }

  const scoreCard = (label: string, score: number) => `
    <td style="padding:0 6px;text-align:center;min-width:90px;">
      <div style="background:${scoreBg(score)};border:1px solid ${scoreColor(score)}33;border-radius:8px;padding:10px 6px;">
        <div style="font-size:22px;font-weight:700;color:${scoreColor(score)};line-height:1;">${score}</div>
        <div style="font-size:10px;color:#6b7280;margin-top:3px;text-transform:uppercase;letter-spacing:0.05em;">${label}</div>
      </div>
    </td>`

  const issueRows = (issues: typeof analysis.issues) => issues.map(issue => `
    <tr>
      <td style="padding:6px 0;border-bottom:1px solid #f3f4f6;">
        <span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:600;background:${severityColor(issue.severity)}18;color:${severityColor(issue.severity)};text-transform:uppercase;margin-right:6px;">${issue.category}</span>
        <span style="font-size:13px;color:#374151;">${issue.detail}</span>
      </td>
    </tr>`).join('')

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border-radius:12px;border:1px solid #e5e7eb;overflow:hidden;">

  <!-- Header -->
  <tr><td style="background:#111827;padding:24px 32px;">
    <p style="margin:0;font-size:11px;font-weight:700;color:#9ca3af;letter-spacing:0.1em;text-transform:uppercase;">Internal Audit Report</p>
    <p style="margin:6px 0 0;font-size:20px;font-weight:700;color:#fff;">${companyName}</p>
    <p style="margin:4px 0 0;font-size:13px;color:#9ca3af;">${contactName}${contactEmail ? ` · ${contactEmail}` : ''} · <a href="${companyUrl}" style="color:#60a5fa;">${companyUrl}</a></p>
  </td></tr>

  <tr><td style="padding:28px 32px 0;">

    <!-- Overall score + scorecard -->
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
      <tr>
        <td style="vertical-align:middle;padding-right:20px;">
          <div style="display:inline-block;width:72px;height:72px;border-radius:50%;background:${scoreBg(analysis.scores.overall)};border:3px solid ${scoreColor(analysis.scores.overall)};text-align:center;line-height:66px;">
            <span style="font-size:26px;font-weight:700;color:${scoreColor(analysis.scores.overall)};">${analysis.scores.overall}</span>
          </div>
        </td>
        <td style="vertical-align:middle;">
          <p style="margin:0;font-size:15px;font-weight:600;color:#111827;">Overall Digital Health Score</p>
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">${issuesBySeverity.critical.length} critical · ${issuesBySeverity.warning.length} warnings · ${issuesBySeverity.info.length} notes</p>
        </td>
      </tr>
    </table>

    <table cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
      <tr>
        ${scoreCard('SEO', analysis.scores.seo)}
        ${scoreCard('Speed', analysis.scores.performance)}
        ${scoreCard('Mobile', analysis.scores.mobile)}
        ${scoreCard('Security', analysis.scores.security)}
        ${scoreCard('Conversion', analysis.scores.content)}
      </tr>
    </table>

    <!-- Brief -->
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;background:#f9fafb;border-radius:8px;border:1px solid #e5e7eb;">
      <tr><td style="padding:14px 16px;">
        <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#9ca3af;text-transform:uppercase;letter-spacing:0.08em;">Engagement Brief</p>
        <p style="margin:0;font-size:13px;color:#374151;line-height:1.5;">${brief}</p>
      </td></tr>
    </table>

    <!-- Tech + Analytics -->
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
      <tr>
        <td style="vertical-align:top;padding-right:12px;width:50%;">
          <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.08em;">Tech Stack</p>
          ${analysis.techStack.map(t => `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;background:#f3f4f6;border-radius:4px;font-size:12px;color:#374151;">${t}</span>`).join('')}
        </td>
        <td style="vertical-align:top;padding-left:12px;width:50%;">
          <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.08em;">Analytics / Tracking</p>
          ${analysis.analytics.length
            ? analysis.analytics.map(a => `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:4px;font-size:12px;color:#166534;">${a}</span>`).join('')
            : '<span style="font-size:13px;color:#dc2626;font-weight:600;">None detected</span>'}
        </td>
      </tr>
    </table>

    <!-- Performance metrics -->
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <tr style="background:#f9fafb;">
        <td style="padding:8px 14px;font-size:11px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #e5e7eb;" colspan="4">Performance Metrics</td>
      </tr>
      <tr>
        <td style="padding:10px 14px;font-size:12px;border-right:1px solid #f3f4f6;"><span style="color:#6b7280;display:block;margin-bottom:2px;">Load Time</span><strong style="color:${analysis.loadTimeMs > 3000 ? '#dc2626' : '#16a34a'};">${(analysis.loadTimeMs / 1000).toFixed(2)}s</strong></td>
        <td style="padding:10px 14px;font-size:12px;border-right:1px solid #f3f4f6;"><span style="color:#6b7280;display:block;margin-bottom:2px;">HTML Size</span><strong>${(analysis.performance.htmlSize / 1024).toFixed(0)}KB</strong></td>
        <td style="padding:10px 14px;font-size:12px;border-right:1px solid #f3f4f6;"><span style="color:#6b7280;display:block;margin-bottom:2px;">Ext. Scripts</span><strong style="color:${analysis.performance.externalScripts > 15 ? '#dc2626' : '#111827'};">${analysis.performance.externalScripts}</strong></td>
        <td style="padding:10px 14px;font-size:12px;"><span style="color:#6b7280;display:block;margin-bottom:2px;">Images (no alt)</span><strong style="color:${analysis.performance.imagesWithoutAlt > 0 ? '#d97706' : '#111827'};">${analysis.performance.imageCount} (${analysis.performance.imagesWithoutAlt} missing alt)</strong></td>
      </tr>
    </table>

    <!-- Social presence -->
    ${analysis.socialLinks.length ? `
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
      <tr><td>
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.08em;">Social Presence</p>
        ${analysis.socialLinks.map(s => `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;background:#eff6ff;border-radius:4px;font-size:12px;color:#1d4ed8;">${s}</span>`).join('')}
      </td></tr>
    </table>` : ''}

    <!-- Critical issues -->
    ${issuesBySeverity.critical.length ? `
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border:1px solid #fecaca;border-radius:8px;overflow:hidden;">
      <tr style="background:#fef2f2;">
        <td style="padding:10px 16px;border-bottom:1px solid #fecaca;">
          <span style="font-size:11px;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.08em;">Critical — ${issuesBySeverity.critical.length} issue${issuesBySeverity.critical.length > 1 ? 's' : ''}</span>
        </td>
      </tr>
      <tr><td style="padding:8px 16px 12px;">${issuesBySeverity.critical.map(i => `
        <div style="padding:6px 0;border-bottom:1px solid #fef2f2;font-size:13px;color:#374151;">
          <span style="display:inline-block;padding:1px 6px;border-radius:3px;font-size:10px;font-weight:700;background:#fecaca;color:#dc2626;margin-right:6px;">${i.category}</span>${i.detail}
        </div>`).join('')}
      </td></tr>
    </table>` : ''}

    <!-- Warnings -->
    ${issuesBySeverity.warning.length ? `
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border:1px solid #fde68a;border-radius:8px;overflow:hidden;">
      <tr style="background:#fffbeb;">
        <td style="padding:10px 16px;border-bottom:1px solid #fde68a;">
          <span style="font-size:11px;font-weight:700;color:#d97706;text-transform:uppercase;letter-spacing:0.08em;">Warnings — ${issuesBySeverity.warning.length}</span>
        </td>
      </tr>
      <tr><td style="padding:8px 16px 12px;">${issuesBySeverity.warning.map(i => `
        <div style="padding:6px 0;border-bottom:1px solid #fffbeb;font-size:13px;color:#374151;">
          <span style="display:inline-block;padding:1px 6px;border-radius:3px;font-size:10px;font-weight:700;background:#fde68a;color:#92400e;margin-right:6px;">${i.category}</span>${i.detail}
        </div>`).join('')}
      </td></tr>
    </table>` : ''}

    <!-- Notes -->
    ${issuesBySeverity.info.length ? `
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <tr style="background:#f9fafb;">
        <td style="padding:10px 16px;border-bottom:1px solid #e5e7eb;">
          <span style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:0.08em;">Notes — ${issuesBySeverity.info.length}</span>
        </td>
      </tr>
      <tr><td style="padding:8px 16px 12px;">${issuesBySeverity.info.map(i => `
        <div style="padding:5px 0;font-size:13px;color:#6b7280;">
          <span style="display:inline-block;padding:1px 6px;border-radius:3px;font-size:10px;font-weight:600;background:#f3f4f6;color:#6b7280;margin-right:6px;">${i.category}</span>${i.detail}
        </div>`).join('')}
      </td></tr>
    </table>` : ''}

    <!-- CTA -->
    <table cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
      <tr>
        <td style="background:#111827;border-radius:8px;padding:13px 24px;">
          <a href="${proposalUrl}" style="font-size:14px;font-weight:600;color:#fff;text-decoration:none;">View Generated Proposal &rarr;</a>
        </td>
      </tr>
    </table>

  </td></tr>
  <tr><td style="padding:16px 32px 20px;border-top:1px solid #f3f4f6;">
    <p style="margin:0;font-size:11px;color:#9ca3af;">Boxford Partners · Internal Use Only · Generated ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`

  await sendEmail({
    to: 'patrick@boxfordpartners.com',
    subject: `[Audit] ${companyName} — ${analysis.scores.overall}/100 · ${issuesBySeverity.critical.length} critical`,
    htmlBody: html,
    tag: 'internal-audit',
    trackOpens: false,
  })
}

// ── POST Handler ──────────────────────────────────────────────

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!XAI_API_KEY) {
    return NextResponse.json({ error: 'XAI_API_KEY not configured' }, { status: 500 })
  }

  try {
    const body = await request.json()
    const { contactId, pipelineItemId, companyName, contactName, contactEmail, companyUrl, brief, discountTier } = body

    if (!companyName || !contactName || !brief) {
      return NextResponse.json({ error: 'companyName, contactName, and brief are required' }, { status: 400 })
    }

    const fallbackAnalysis: SiteAnalysis = {
      url: companyUrl || '', title: '', description: '',
      techStack: ['No website provided'], analytics: [], socialLinks: [],
      issues: [],
      mobile: { hasViewport: false, hasResponsiveHints: false },
      seo: { hasTitle: false, hasDescription: false, hasOgTags: false, hasCanonical: false, hasRobotsTxt: false, hasSitemap: false, hasSchema: false, h1Count: 0, h2Count: 0, titleLength: 0, descriptionLength: 0 },
      performance: { htmlSize: 0, externalScripts: 0, externalStylesheets: 0, imageCount: 0, imagesWithoutAlt: 0, hasLazyLoading: false, hasWebP: false },
      security: { ssl: false, hasHSTS: false, hasCSP: false, hasXFrame: false },
      content: { hasContactInfo: false, hasCookieBanner: false, hasLiveChat: false, hasBlog: false, hasEmailCapture: false, hasCTA: false, copyrightYear: null },
      ssl: false, loadTimeMs: 0,
      scores: { seo: 0, performance: 0, mobile: 0, security: 0, content: 0, overall: 0 },
    }

    // Step 1: Analyze site
    let analysis: SiteAnalysis = fallbackAnalysis
    if (companyUrl) {
      try {
        analysis = await analyzeSite(companyUrl)
      } catch (error) {
        console.error('[proposals/generate] Site analysis failed:', error)
        analysis = {
          ...fallbackAnalysis,
          url: companyUrl,
          issues: [{ category: 'Access', severity: 'warning', detail: `Could not fetch website: ${error instanceof Error ? error.message : 'Unknown error'}` }],
          ssl: companyUrl.startsWith('https://'),
        }
      }
    }

    // Step 2: Generate client-facing proposal
    const proposalData = await generateProposal(
      companyName, contactName, contactEmail || '', brief, analysis, discountTier || 'none'
    )

    // Step 3: Save to database
    const result = await sql`
      INSERT INTO proposals (contact_id, pipeline_item_id, company_name, contact_name, contact_email, company_url, brief, proposal_data, analysis_data)
      VALUES (${contactId || null}, ${pipelineItemId || null}, ${companyName}, ${contactName}, ${contactEmail || null}, ${companyUrl || null}, ${brief}, ${JSON.stringify(proposalData)}, ${JSON.stringify(analysis)})
      RETURNING *`

    const proposal = result[0]

    // Step 4: Move pipeline item to "proposal" stage
    if (pipelineItemId) {
      await sql`
        UPDATE pipeline_items SET stage = 'proposal', last_touch = NOW(), updated_at = NOW()
        WHERE id = ${pipelineItemId} AND stage IN ('lead', 'qualified')`
    }

    // Step 5: Log activity on contact
    if (contactId) {
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        VALUES (${contactId}, 'note', ${'Proposal generated: ' + companyName}, NOW())`
      await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${contactId}`
    }

    // Step 6: Send internal audit email (fire-and-forget — don't block the response)
    if (companyUrl && analysis.url) {
      sendInternalAuditEmail(companyName, contactName, contactEmail || '', companyUrl, brief, analysis, proposal.id)
        .catch(err => console.error('[audit-email] Failed to send:', err))
    }

    return NextResponse.json({ proposal })
  } catch (error) {
    console.error('POST /api/proposals/generate error:', error)
    return NextResponse.json({ error: 'Proposal generation failed' }, { status: 500 })
  }
}
