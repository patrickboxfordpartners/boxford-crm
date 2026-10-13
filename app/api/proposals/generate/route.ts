import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { generateWithClaude } from '@/lib/claude'
import { type SiteAnalysis } from '@/lib/site-analyzer'
import { captureScreenshot, fetchLighthouseScores } from '@/lib/screenshot'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const PROPOSAL_SYSTEM_PROMPT = `You are a senior consultant at Boxford Partners, a technology consulting firm that modernizes businesses through website rebuilds, AI integration, CRM systems, and marketing automation.

You generate client-facing proposals as JSON. The tone is professional and strategic — speak in business outcomes, not technical jargon. The client does not need to know about meta tags or HSTS headers; they need to understand what is costing them leads, customers, and revenue.

## Writing Style

Write like a trusted advisor having a conversation, not like a template. Every proposal must feel custom-written for this specific company:
- Use the company name naturally in sentences
- Reference specific observations from their actual website
- Frame technical problems as revenue/trust/opportunity costs
- Tell a story: where they are today, why it matters, what we will build, and what it means for their future
- Be direct and confident, never hedging or generic

## CRITICAL: Pricing Instructions Override Everything

If the user provides "Pricing Notes" in the client section below, those are INTERNAL INSTRUCTIONS from the consultant. They override all other pricing logic. Follow them exactly. They may specify:
- A minimum or maximum price
- A specific tier structure
- That this is a custom application (not a website)
- Budget the client has shared
- Any other pricing constraint

If no pricing notes are given, determine price yourself using these rules:

## Pricing Must Be Unique Per Client

Every proposal MUST have different pricing. You determine price by:

1. SCOPE: Count the actual deliverables requested in the brief. More deliverables = higher price.
2. COMPLEXITY: A custom AI tool costs more than a contact form. An e-commerce site costs more than a brochure site. Integration with 3rd-party systems adds cost.
3. COMPANY SIGNALS: If the site runs on enterprise platforms (Salesforce, HubSpot Enterprise, custom), price higher. If it is a WordPress brochure site for a local business, price lower.
4. URGENCY: If the brief mentions deadlines or speed, factor in rush pricing.
5. SITE HEALTH: A site scoring below 40 needs more remediation work. A site above 70 needs less foundational work.

NEVER default to the same prices. A local plumber needing a basic website gets $3,500-$7,000. A mid-market SaaS needing AI + CRM + redesign gets $18,000-$45,000. Price from the deliverables UP, not from a template down.

## Tier Strategy

Create three tiers where each tier genuinely differs in what it delivers:
- Tier 1 (entry): Solves the most urgent problem only. Stripped to essentials.
- Tier 2 (recommended, highlighted: true): Solves the brief comprehensively. This is what you would actually recommend.
- Tier 3 (premium): Adds ongoing value, retainer components, or stretch goals beyond the brief.

Name the tiers based on what they actually deliver (e.g., "Quick Win", "Full Rebuild", "Growth Engine") — NOT generic names like "Foundation/Growth/Enterprise" every time.

The gap between tiers should be meaningful: Tier 2 should be 1.5-2.5x Tier 1. Tier 3 should be 1.5-2x Tier 2.

## Pricing Reference (use as guardrails, not defaults)
- Simple brochure site (5 pages, no integrations): $3,000-$6,000
- Business site with forms + analytics: $5,000-$10,000
- Site + CRM + email sequences: $8,000-$18,000
- E-commerce or complex web app: $12,000-$30,000
- Full transformation (site + AI + CRM + automation): $18,000-$45,000
- Enterprise ongoing (retainer + builds): $30,000-$60,000+

## Output Format
Return ONLY a JSON object with this structure:
{
  "coverTitle": "A compelling headline for the cover page — speaks to the transformation, not the deliverable. E.g. 'A Website Built for the Work You Do' or 'From Invisible to Inevitable'. Make it specific to this company.",
  "coverSubtitle": "1-2 sentences that set the hook. What is the core opportunity or problem? This appears under the title on the cover.",
  "coverStats": [
    { "label": "descriptive label", "value": "number or short text" }
  ],
  "executiveTitle": "Section title for the executive summary — reframe the problem as a story. E.g. 'The Gap Between Your Work and Your Website'",
  "executiveSummary": "2-3 paragraphs of narrative. Frame the current situation as a business opportunity — what they are losing, what is possible, why now is the right time. Be specific to the company. Tell a STORY, not a list. Reference what you actually observed on the site.",
  "currentState": {
    "overview": "Plain-language description of where their digital presence is today and what it means for their business.",
    "strengths": ["genuine business strengths visible from the site and brief"],
    "issues": ["business-impact framing of top problems — frame as sentences, not bullet labels. E.g. 'Your services page lists offerings but gives visitors no reason to believe you can deliver — no project photos, no testimonials, no case studies.' NOT 'No social proof'"]
  },
  "siteAudit": {
    "pages": [
      {
        "title": "Page name analysis — e.g. 'Homepage', 'Services Page', 'About Page'",
        "findings": [
          { "observation": "What you observed — specific, visual", "impact": "Why it matters — business impact in one sentence" }
        ]
      }
    ]
  },
  "platformAnalysis": {
    "title": "Why [Platform Name] Is the Root Problem — or similar framing",
    "body": "2-3 paragraphs explaining why the platform itself (not just the content or design) is limiting growth. Be specific about what the platform cannot do. Separate paragraphs with newlines.",
    "recommendation": "One clear sentence: what platform we recommend and why."
  },
  "proposedSolution": {
    "overview": "Strategic overview of the recommended approach — what we will build and why this sequence makes sense for their business.",
    "phases": [
      {
        "name": "Phase name — e.g. 'Discovery & Strategy', 'Design & Content', 'Development', 'SEO & Launch'",
        "description": "What happens in this phase and why it matters — 2-3 sentences of narrative.",
        "deliverables": ["Specific deliverable items — 4-8 per phase. Be concrete: 'Custom homepage with hero, services overview, and trust signals' not 'Homepage design'"],
        "timeline": "X weeks"
      }
    ]
  },
  "pricing": [
    { "name": "Descriptive Tier Name", "price": "$X,XXX", "timeline": "X weeks", "description": "What this tier accomplishes in one sentence.", "deliverables": ["specific items THIS tier includes — be exhaustive"], "highlighted": false },
    { "name": "Descriptive Tier Name", "price": "$X,XXX", "timeline": "X weeks", "description": "What this tier accomplishes in one sentence.", "deliverables": ["specific items THIS tier includes — be exhaustive"], "highlighted": true },
    { "name": "Descriptive Tier Name", "price": "$XX,XXX", "timeline": "X weeks", "description": "What this tier accomplishes in one sentence.", "deliverables": ["specific items THIS tier includes — be exhaustive"], "highlighted": false }
  ],
  "whyBoxford": ["3-5 reasons — outcomes-focused, not feature lists. Write as complete sentences."],
  "nextSteps": ["3-4 concrete steps — action-oriented, clear sequence"]
}

## Cover Stats Guidance
Pick 3-5 stats that tell the story at a glance. Examples:
- Number of pages the site currently has
- Number of critical issues found
- Lighthouse performance score
- Proposed number of pages
- Fixed fee amount (from recommended tier)
- Missing service pages or key content gaps

## Site Audit Guidance
Analyze 2-4 key pages. For each page, provide 2-4 findings. Each finding should be:
- OBSERVATION: What you literally see (or don't see) on that page — visual and specific
- IMPACT: The business consequence in one sentence

If no website was provided (greenfield), skip siteAudit entirely (set to null).

## Platform Analysis Guidance
If you can identify the platform (Wix, WordPress, Squarespace, custom, etc.), explain why migrating is necessary. If the platform is genuinely fine and the issue is execution, say so and adjust the recommendation to be about content/design rather than platform.

If no website was provided, set platformAnalysis to null.

## Always Include
Add to nextSteps or whyBoxford: "Referral Reward: For every client you refer to Boxford Partners, $200 comes off your monthly rebilling for 6 months, $1,200 in savings per referral."

Return ONLY JSON, no markdown fences, no explanation.`


// ── AI Generation (client-facing, 30k ft view) ───────────────

async function generateProposal(
  companyName: string, contactName: string, contactEmail: string,
  brief: string, analysis: SiteAnalysis, discountTier: 'none' | 'friends' | 'family',
  pricingNotes?: string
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

  // The parenthetical amount is what gets charged. Keep the "Friends:" / "Family:"
  // labels — parsePriceCents() matches those (and legacy "F&F:") for deposit,
  // the contract total, and the remaining balance.
  const discountInstruction = discountTier === 'friends'
    ? '\n- Friends Discount: Apply 20% discount to ALL tiers. Format: "$X,XXX (Friends: $X,XXX)" where second number is 80% of first. Mention friends pricing warmly in the executive summary.'
    : discountTier === 'family'
      ? '\n- Family Discount: Apply 35% discount to ALL tiers. Format: "$X,XXX (Family: $X,XXX)" where second number is 65% of first. Mention family pricing warmly in the executive summary.'
      : ''

  const issueCount = analysis.issues.length
  const hasAnalytics = analysis.analytics?.length > 0
  const hasSocialPresence = analysis.socialLinks?.length > 0
  const pageCount = analysis.seo?.h1Count || 0
  const imageCount = analysis.performance?.imageCount || 0

  const userPrompt = `## Client
- Company: ${companyName}
- Contact: ${contactName} (${contactEmail || 'no email'})
- Website: ${analysis.url || 'No website currently (greenfield opportunity)'}
- Brief: ${brief}
${hasWebsite ? `- Overall digital health score: ${analysis.scores.overall}/100` : '- Status: No existing website — greenfield build'}

${hasWebsite ? `## Key Business Signals
- Analytics: ${hasAnalytics ? analysis.analytics.join(', ') : 'None detected — no visibility into traffic or conversions'}
- Load time: ${analysis.loadTimeMs}ms${analysis.loadTimeMs > 3000 ? ' (visitors are leaving before the page loads)' : ''}
- Mobile-ready: ${analysis.mobile.hasViewport ? 'Yes' : 'No — over 60% of web traffic is mobile'}
- Platform: ${analysis.techStack.join(', ')}
- Social presence: ${hasSocialPresence ? analysis.socialLinks.join(', ') : 'Not detected'}
- ${criticalCount} critical issue(s), ${warningCount} warnings identified
- Total issues found: ${issueCount}
- Images on page: ${imageCount}
- Has blog/content section: ${analysis.content?.hasBlog ? 'Yes' : 'No'}
- Has email capture: ${analysis.content?.hasEmailCapture ? 'Yes' : 'No'}
- Has live chat: ${analysis.content?.hasLiveChat ? 'Yes' : 'No'}
- Security score: ${analysis.scores.security}/100
- SEO score: ${analysis.scores.seo}/100

## Pricing Signals (use these to differentiate)
- Complexity hint: ${analysis.techStack.includes('WordPress') || analysis.techStack.includes('Wix') || analysis.techStack.includes('Squarespace') ? 'Basic platform — likely a simpler business' : analysis.techStack.includes('React') || analysis.techStack.includes('Next.js') || analysis.techStack.includes('Angular') ? 'Modern framework — likely a tech-savvy or larger business' : 'Custom or unknown — assess from brief'}
- Content volume: ${imageCount > 20 ? 'High (20+ images) — content-heavy site, migration will be significant' : imageCount > 5 ? 'Medium — moderate content' : 'Low — lightweight site'}
- Integration complexity: ${hasAnalytics ? 'Already has tracking — some integrations in place' : 'No existing integrations — starting from zero'}

## Top Issues (frame as business problems, not technical ones)
${topIssues || 'No major issues detected'}` : `## Opportunity
This is a greenfield build — no legacy technical debt, no migration constraints. Build the right foundation from day one:
- Modern tech stack optimized for performance and SEO
- Analytics and conversion tracking baked in from launch
- Mobile-first design (60%+ of traffic is mobile)
- Scalable architecture that grows with the business
- No compromise on security or best practices`}
${discountInstruction}
${pricingNotes ? `\n## Pricing Notes (INTERNAL — follow these instructions exactly, do NOT include them in the proposal text)\n${pricingNotes}` : ''}

Generate the proposal JSON for ${companyName} now. Remember: price from the ACTUAL scope and complexity described above, not from defaults.`

  const proposalData = await generateWithClaude(PROPOSAL_SYSTEM_PROMPT, userPrompt, {
    project: 'boxford-crm',
    feature: 'proposals',
    maxTokens: 16384,
  })

  return { ...proposalData, date: today, companyName, contactName, contactEmail }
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

  try {
    const body = await request.json()
    const { contactId, pipelineItemId, companyName, contactName, contactEmail, companyUrl, brief, discountTier, templateId, pricingNotes } = body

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

    // Step 1: Site audit + screenshot (parallel: HTML analysis, Browserless screenshot, Lighthouse)
    let analysis: SiteAnalysis & { lighthouseScores?: Record<string, number> } = fallbackAnalysis
    let screenshotBase64: string | null = null
    if (companyUrl) {
      try {
        const { analyzeSite } = await import('@/lib/site-analyzer')
        const [siteAnalysis, screenshot, lighthouse] = await Promise.all([
          analyzeSite(companyUrl),
          captureScreenshot(companyUrl),
          fetchLighthouseScores(companyUrl),
        ])
        analysis = { ...siteAnalysis, lighthouseScores: lighthouse ?? undefined }
        screenshotBase64 = screenshot
      } catch (error) {
        console.error('[proposals/generate] Site audit failed:', error)
        analysis = {
          ...fallbackAnalysis,
          url: companyUrl,
          issues: [{ category: 'Access', severity: 'warning', detail: `Could not audit website: ${error instanceof Error ? error.message : 'Unknown error'}` }],
          ssl: companyUrl.startsWith('https://'),
        }
      }
    }

    // Step 2: Generate client-facing proposal with Claude
    const proposalData = await generateProposal(
      companyName, contactName, contactEmail || '', brief, analysis, discountTier || 'none', pricingNotes || undefined
    )

    // Step 3: Save to database (with screenshot + template reference)
    const result = await sql`
      INSERT INTO proposals (contact_id, pipeline_item_id, company_name, contact_name, contact_email, company_url, brief, proposal_data, analysis_data, template_id, screenshot_base64)
      VALUES (${contactId || null}, ${pipelineItemId || null}, ${companyName}, ${contactName}, ${contactEmail || null}, ${companyUrl || null}, ${brief}, ${JSON.stringify(proposalData)}, ${JSON.stringify(analysis)}, ${templateId || null}, ${screenshotBase64})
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

    // Step 6: Send internal audit email (fire-and-forget)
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
