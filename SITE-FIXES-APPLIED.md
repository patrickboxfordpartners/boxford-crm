# Portfolio-Wide Site Fixes Applied (2026-05-04)

## Overview
Batch-applied security and SEO improvements across all 8 Boxford Partners product sites based on internal audit findings.

## Sites Updated
1. boxfordpartners.com
2. reviewsniper.app
3. gravitasindex.com
4. truevoicehq.com
5. loanhubos.com
6. titlewise.app
7. getstreetinsights.com
8. theroundtaible.com

---

## ✅ Security Headers (All 8 Sites)

Added via `vercel.json` to all sites:

```json
{
  "headers": [{
    "source": "/(.*)",
    "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "X-Frame-Options", "value": "DENY" },
      { "key": "X-XSS-Protection", "value": "1; mode=block" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
      { "key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains" }
    ]
  }]
}
```

**Impact:** Protects against MIME sniffing, clickjacking, XSS attacks, and enforces HTTPS.

---

## ✅ Canonical URLs

**Already had:**
- boxfordpartners.com
- gravitasindex.com
- roundtaible.com

**Added to:**
- truevoicehq.com → `<link rel="canonical" href="https://truevoicehq.com" />`
- loanhubos.com → `<link rel="canonical" href="https://loanhubos.com" />`
- getstreetinsights.com → `<link rel="canonical" href="https://getstreetinsights.com" />`

**N/A (Next.js sites):**
- reviewsniper.app (handled by Next.js metadata)
- titlewise.app (handled by Next.js metadata)

**Impact:** Prevents duplicate content penalties, improves SEO authority.

---

## ✅ Cloudflare Web Analytics

**Live:**
- boxfordpartners.com (token: `58df6c36954f475eaef1bffa9d6566a1`)

**Pending (need tokens):**
- reviewsniper.app
- gravitasindex.com
- truevoicehq.com
- loanhubos.com
- titlewise.app
- getstreetinsights.com
- theroundtaible.com

**Setup:** See `CLOUDFLARE-ANALYTICS-SETUP.md` for instructions.

**Impact:** Privacy-first analytics without cookies, GDPR compliant, real-time visitor tracking.

---

## ✅ Site Analyzer Upgrade (boxford-crm)

**Problem:** Analyzer only read raw HTML via `fetch()`, causing false positives:
- ✗ "No H1 tag" (React apps had them)
- ✗ "No CTAs" (React apps had them)  
- ✗ "No responsive breakpoints" (Tailwind classes not detected)

**Fix:** Integrated Puppeteer + Chromium for JavaScript rendering:
```typescript
import puppeteer from 'puppeteer-core'
import chromium from '@sparticuz/chromium'

async function analyzeSite(url: string): Promise<SiteAnalysis> {
  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: { width: 1920, height: 1080 },
    executablePath: await chromium.executablePath(),
    headless: true,
  })

  const page = await browser.newPage()
  await page.setViewport({ width: 375, height: 667 })
  
  await page.goto(url, {
    waitUntil: 'networkidle0',
    timeout: 15000,
  })
  
  const html = await page.content()
  await browser.close()
  // ... analysis continues with rendered HTML
}
```

**Enhanced responsive detection:**
```typescript
const hasTailwindClasses = /class="[^"]*\b(sm:|md:|lg:|xl:|2xl:)/i.test(html)
const hasMediaQueries = /@media|max-width|min-width/i.test(html)
const hasResponsiveHints = hasTailwindClasses || hasMediaQueries
```

**Impact:** Accurate site audits for React/Vue/Svelte SPAs and Next.js apps.

---

## Other Fixes Applied

**boxfordpartners.com:**
- Shortened title from 87 to 54 characters (was exceeding 60-char limit)
- Added email capture component with Postmark integration

**ReviewSniper:**
- Title still 72 chars (needs shortening: "ReviewSniper — Unified review management for all your locations" → "ReviewSniper — Multi-location review management")

---

## Deployment Method

**Vite/SPA sites:** Edited `index.html` and `vercel.json`, committed, pushed
**Next.js sites:** Edited `vercel.json` only (canonical handled by metadata API)

**Script used:** `/Users/patrickmitchell/boxford-crm/scripts/fix-all-sites-simple.sh`

---

## Next Steps

1. ✅ Security headers deployed
2. ✅ Canonical URLs deployed
3. 🔄 Puppeteer analyzer deploying (fixing TypeScript error)
4. ⏸️ Cloudflare Analytics — waiting for tokens from dashboard
5. 📋 Optional: Shorten ReviewSniper title to <60 chars
