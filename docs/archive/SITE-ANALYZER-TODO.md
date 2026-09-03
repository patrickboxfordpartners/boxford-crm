# Site Analyzer Improvements Needed

## Critical Issue: JavaScript Rendering

The site analyzer currently only reads raw HTML via `fetch()`. This misses all content rendered by:
- React/Vue/Svelte SPAs
- Next.js App Router (Server Components + hydration)
- Tailwind responsive classes (`md:`, `lg:`)
- Dynamic CTAs, forms, and H1 tags

**False positives detected across portfolio:**
- ✗ "No H1 tag" (React apps have them)
- ✗ "No CTAs" (React apps have them)
- ✗ "No responsive breakpoints" (Tailwind not detected)
- ✗ "No email capture" (just added to boxfordpartners.com, not detected)

## Fix: Add Puppeteer Rendering

**Steps:**
1. Install: `puppeteer-core` + `@sparticuz/chromium` ✅ (already done)
2. Update `analyzeSite()` function in `/app/api/proposals/generate/route.ts`:
   - Launch headless browser
   - Navigate to URL
   - Wait for network idle / JavaScript execution
   - Extract rendered HTML from DOM
   - Close browser

**Implementation:**
```typescript
import puppeteer from 'puppeteer-core'
import chromium from '@sparticuz/chromium'

async function analyzeSiteWithJS(url: string): Promise<SiteAnalysis> {
  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: chromium.defaultViewport,
    executablePath: await chromium.executablePath(),
    headless: chromium.headless,
  })

  const page = await browser.newPage()
  
  // Set viewport for mobile detection
  await page.setViewport({ width: 375, height: 667 })
  
  const startTime = Date.now()
  
  try {
    await page.goto(url, { 
      waitUntil: 'networkidle2',
      timeout: 15000 
    })
    
    // Extract rendered HTML
    const html = await page.content()
    
    // Check for responsive breakpoints by testing window.matchMedia
    const hasResponsive = await page.evaluate(() => {
      return window.matchMedia('(min-width: 768px)').matches !== undefined
    })
    
    const loadTimeMs = Date.now() - startTime
    
    // ... rest of analysis logic
    
    return analysis
  } finally {
    await browser.close()
  }
}
```

**Deployment considerations:**
- Vercel serverless functions support Puppeteer with `@sparticuz/chromium`
- Increase function timeout to 30s (currently 60s max)
- Function size will increase (~50MB for Chromium)

## Quick Wins Already Applied ✅

**Batch security headers (all 8 sites):**
- X-Content-Type-Options
- X-Frame-Options  
- Strict-Transport-Security
- Referrer-Policy

**Canonical URLs added:**
- truevoicehq.com
- loanhubos.com
- getstreetinsights.com
- (boxfordpartners.com + roundtaible already had them)

**Cloudflare Analytics:**
- Script ready for all sites
- Need to create Web Analytics properties in Cloudflare dashboard for each domain
- Token for boxfordpartners.com: `58df6c36954f475eaef1bffa9d6566a1`

## Next Steps

1. **Deploy security headers** - Commit + push all 8 sites to apply headers
2. **Create Cloudflare Analytics sites** - One for each domain in dashboard
3. **Update analyzer** - Add Puppeteer rendering (30-60 min work)
4. **Re-test portfolio** - Run analyzer again after fixes deployed

## Real Issues Found (Not False Positives)

✅ **Actually need to fix:**
- Missing analytics on 7/8 sites (only Gravitas has Intercom)
- ReviewSniper title too long (72 chars → trim to 60)
- Security headers missing (now fixed, pending deploy)
- No canonical URLs on some sites (now fixed, pending deploy)
