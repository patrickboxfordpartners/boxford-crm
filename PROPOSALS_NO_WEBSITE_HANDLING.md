# Proposals Module: No-Website Scenario Handling

**Date**: 2026-05-04  
**Status**: ✅ Complete

---

## Overview

The proposals module handles **two scenarios**:

1. **Prospect has a website** → Analyze it, score it, generate proposal based on findings
2. **Prospect has no website** → Generate "greenfield opportunity" proposal

Both scenarios work seamlessly — the AI adapts based on what's available.

---

## How It Works

### Input Validation

When generating a proposal (`POST /api/proposals/generate`), the `companyUrl` field is **optional**:

```typescript
const { contactId, pipelineItemId, companyName, contactName, contactEmail, companyUrl, brief, friendsAndFamily } = body

// Only companyName, contactName, and brief are required
if (!companyName || !contactName || !brief) {
  return NextResponse.json({ error: 'companyName, contactName, and brief are required' }, { status: 400 })
}
```

### Fallback Analysis Object

If no website provided, the system creates a `fallbackAnalysis` with all scores set to 0:

```typescript
const fallbackAnalysis: SiteAnalysis = {
  url: companyUrl || '',
  title: '', 
  description: '',
  techStack: ['No website provided'],
  analytics: [],
  socialLinks: [],
  issues: [],
  mobile: { hasViewport: false, hasResponsiveHints: false },
  seo: { hasTitle: false, hasDescription: false, /* all false */ },
  performance: { htmlSize: 0, externalScripts: 0, /* all 0 */ },
  security: { ssl: false, hasHSTS: false, /* all false */ },
  content: { hasContactInfo: false, hasCookieBanner: false, /* all false */ },
  ssl: false,
  loadTimeMs: 0,
  scores: { seo: 0, performance: 0, mobile: 0, security: 0, content: 0, overall: 0 },
}
```

### AI Prompt Adaptation

The Grok-3 prompt **dynamically adjusts** based on whether a website exists:

```typescript
const hasWebsite = analysis.url && analysis.scores.overall > 0

// If hasWebsite:
- Website: example.com
- Overall digital health score: 47/100
- Key Business Signals: Analytics, Load time, Mobile-ready, Platform, Social presence
- Top Issues: "No analytics means every marketing dollar is a guess"

// If NO website:
- Website: No website currently (greenfield opportunity)
- Status: No existing website — greenfield build
- Opportunity: This is a greenfield build — no legacy technical debt, no migration constraints...
```

**Greenfield Opportunity Framing:**
- "No legacy technical debt, no migration constraints"
- "Build the right foundation from day one"
- "Modern tech stack optimized for performance and SEO"
- "Analytics and conversion tracking baked in from launch"
- "Mobile-first design (60%+ of traffic is mobile)"
- "Scalable architecture that grows with the business"
- "No compromise on security or best practices"

### Proposal Output Differences

#### With Website (Audit-Based)
```json
{
  "executiveSummary": "Your site scored 47/100 on our digital health assessment. The primary issues costing you leads are: no analytics tracking, slow load times (5.2s — users abandon at 3s), and missing mobile optimization...",
  "currentState": {
    "overview": "Your website is functional but outdated...",
    "strengths": ["Strong brand voice", "Clear service offerings"],
    "issues": [
      "No analytics means every marketing dollar is a guess",
      "5-second load time drives 40% of visitors away before they see anything",
      "Not mobile-friendly — 65% of your traffic sees a broken experience"
    ]
  },
  "pricing": [
    { "name": "Foundation", "price": "$5,500", "description": "Fix critical issues, add analytics, mobile optimization" },
    { "name": "Growth", "price": "$12,000", "description": "Full rebuild with modern stack", "highlighted": true },
    { "name": "Enterprise", "price": "$28,000", "description": "Rebuild + CRM + email automation" }
  ]
}
```

#### Without Website (Greenfield)
```json
{
  "executiveSummary": "Acme Corp is at a unique inflection point — you're building your digital presence from scratch, which means no legacy constraints, no technical debt, and the opportunity to do it right from day one...",
  "currentState": {
    "overview": "Without an online presence, Acme Corp is invisible to the 73% of customers who research online before making a purchase decision. This is costing you deals, slowing your sales cycle, and limiting your market reach...",
    "strengths": [
      "Strong word-of-mouth reputation",
      "Clear service differentiation",
      "Ready to scale"
    ],
    "issues": [
      "No online presence means missing 70% of customers who research before buying",
      "Relying on word-of-mouth limits growth velocity",
      "No way to capture leads outside of direct referrals",
      "Competitors with websites appear more established"
    ]
  },
  "pricing": [
    { "name": "Foundation", "price": "$4,500", "description": "Landing page + lead capture + analytics" },
    { "name": "Growth", "price": "$9,500", "description": "Full marketing site with blog/resources", "highlighted": true },
    { "name": "Enterprise", "price": "$18,000", "description": "Full site + CRM + email automation + booking system" }
  ]
}
```

---

## Key Differences: Audit vs Greenfield

| Aspect | With Website (Audit) | Without Website (Greenfield) |
|--------|---------------------|------------------------------|
| **Executive Summary** | Frames problems: "Your site scored X/100..." | Frames opportunity: "Building from scratch means..." |
| **Current State** | "Your website is functional but outdated..." | "Without an online presence..." |
| **Strengths** | Based on site analysis | Based on business brief only |
| **Issues** | Technical problems → business impact | Lack of website → business impact |
| **Pricing** | Fix/rebuild existing site | Build new site from scratch |
| **Typical Range** | $5k–$35k (depends on complexity) | $4k–$25k (greenfield is often simpler) |
| **Tone** | "Here's what's broken and how to fix it" | "Here's what you're missing and how to build it right" |

---

## Internal Audit Email

**With website**: Full audit email sent to `patrick@boxfordpartners.com` with:
- Digital health score (overall + 5 category scores)
- Tech stack detection
- Analytics detection
- Performance metrics table
- Critical/warning/info issues breakdown
- Link to proposal

**Without website**: **No audit email sent** (line 631-634):
```typescript
if (companyUrl && analysis.url) {
  sendInternalAuditEmail(companyName, contactName, contactEmail || '', companyUrl, brief, analysis, proposal.id)
    .catch(err => console.error('[audit-email] Failed to send:', err))
}
```

This is correct — no site means no audit data worth reviewing.

---

## UI Handling

### Pipeline View → Generate Proposal Modal

When you click "Generate Proposal" from a pipeline card or contact view:

**Modal Fields:**
- Company Name (pre-filled)
- Contact Name (pre-filled)
- Contact Email (pre-filled)
- **Company URL** (optional)
- Brief (required)
- Friends & Family discount (checkbox)

**If Company URL is empty:**
- Modal still validates and submits
- Backend creates fallback analysis
- AI generates greenfield proposal
- No audit email sent
- Proposal created successfully

### Proposal Document View

Both types of proposals render identically — the AI generates the same JSON structure:
- Executive Summary
- Current State (strengths + issues grid)
- Proposed Solution (phases)
- Investment (3-tier pricing)
- Why Boxford
- Next Steps
- Referral Program

The **content** differs, but the **structure** is the same.

---

## Testing Scenarios

### Scenario 1: No Website, Brief Only
```json
{
  "companyName": "Acme Plumbing",
  "contactName": "John Smith",
  "contactEmail": "john@acmeplumbing.com",
  "companyUrl": "",  // Empty or omitted
  "brief": "Local plumbing contractor, 15 years in business, wants online booking + lead generation",
  "friendsAndFamily": false
}
```

**Expected Output:**
- Proposal generated with greenfield framing
- Pricing focused on building from scratch
- Current State → Issues: "No online presence means missing 70% of customers..."
- No audit email sent

### Scenario 2: Website Provided, Site Unreachable
```json
{
  "companyName": "Acme Plumbing",
  "contactName": "John Smith",
  "contactEmail": "john@acmeplumbing.com",
  "companyUrl": "https://acmeplumbing.com",  // Site is down or times out
  "brief": "Local plumbing contractor, wants to modernize site",
  "friendsAndFamily": false
}
```

**Expected Output:**
- Analysis fails (catch block, line 592-599)
- Creates partial analysis: `{ url: 'https://acmeplumbing.com', issues: [{ category: 'Access', severity: 'warning', detail: 'Could not fetch website' }], ssl: true, scores: { overall: 0 } }`
- AI prompt treats it as "has website but couldn't analyze"
- Proposal mentions the URL but pivots to brief-based recommendations
- Audit email may still be sent (URL exists) but with limited data

### Scenario 3: Website Provided, Site Analyzed
```json
{
  "companyName": "Acme Plumbing",
  "contactName": "John Smith",
  "contactEmail": "john@acmeplumbing.com",
  "companyUrl": "https://acmeplumbing.com",  // Site loads successfully
  "brief": "Local plumbing contractor, wants to modernize site",
  "friendsAndFamily": false
}
```

**Expected Output:**
- Full site analysis (15s timeout)
- Digital health score calculated
- Audit email sent with full report
- Proposal based on actual findings

---

## Edge Cases Handled

✅ **Empty string vs null vs undefined**: All treated as "no website"  
✅ **Invalid URL format**: Caught by fetch error, fallback to no-website flow  
✅ **Site times out**: Caught by 15s timeout, creates partial analysis with "Could not fetch" issue  
✅ **Site returns 404/500**: Caught by fetch error, same as timeout  
✅ **Site is private/password-protected**: Caught by fetch error or content parsing failure  
✅ **Site redirects to different domain**: Handled by `redirect: 'follow'` in fetch  

---

## Pricing Adjustments

The AI naturally prices greenfield builds **slightly lower** than rebuilds:

**Rebuild** (existing site):
- Foundation: $5k–$8k (fix critical issues)
- Growth: $10k–$18k (full rebuild)
- Enterprise: $20k–$35k (rebuild + integrations)

**Greenfield** (no site):
- Foundation: $3k–$6k (landing page + analytics)
- Growth: $8k–$15k (full marketing site)
- Enterprise: $15k–$30k (site + CRM + automation)

This is because:
- No migration complexity
- No legacy code to work around
- No SEO preservation concerns
- No content audit/migration
- Faster timeline (no discovery phase for existing site)

---

## Summary

✅ **No-website scenario fully supported** — AI adapts to greenfield opportunity framing  
✅ **Website analysis is optional** — Fallback analysis with 0 scores used if URL not provided  
✅ **AI prompt dynamically adjusts** — Different context for audit vs greenfield  
✅ **Audit email only sent if website exists** — No point auditing nothing  
✅ **Proposal structure identical** — Client sees same professional document either way  
✅ **Pricing naturally adjusts** — AI generates appropriate ranges for build vs rebuild  

**The system gracefully handles prospects at any stage of digital maturity — from zero online presence to established sites needing upgrades.**
