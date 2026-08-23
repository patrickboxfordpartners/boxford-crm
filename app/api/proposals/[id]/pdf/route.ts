import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const BROWSERLESS_TOKEN = process.env.BROWSER_WS_ENDPOINT
  ?.match(/token=([^&]+)/)?.[1] || process.env.BROWSERLESS_TOKEN || ''

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 60" fill="none">
  <rect x="0" y="8" width="4" height="36" rx="2" fill="#1a9a6c"/>
  <text x="16" y="40" font-family="system-ui,-apple-system,'Segoe UI',sans-serif" font-size="34" font-weight="800" letter-spacing="-0.02em" fill="#0f172a">BOXFORD</text>
  <text x="178" y="40" font-family="system-ui,-apple-system,'Segoe UI',sans-serif" font-size="34" font-weight="300" letter-spacing="0.08em" fill="#64748b">partners</text>
</svg>`

const LOGO_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString('base64')}`

function buildProposalHtml(row: Record<string, unknown>, proposal: Record<string, unknown>, screenshotBase64: string | null): string {
  const phases = (proposal.proposedSolution as { phases?: { name: string; timeline?: string; description?: string; deliverables?: string[] }[] })?.phases ?? []
  const pricing = (proposal.pricing as { name: string; price: string; timeline?: string; description?: string; deliverables?: string[]; highlighted?: boolean }[]) ?? []
  const whyBoxford = (proposal.whyBoxford as string[]) ?? []
  const nextSteps = (proposal.nextSteps as string[]) ?? []
  const currentState = proposal.currentState as { overview?: string; strengths?: string[]; issues?: string[] } | undefined
  const siteAudit = proposal.siteAudit as { pages?: { title: string; screenshot?: string; findings: { observation: string; impact: string }[] }[] } | undefined
  const platformAnalysis = proposal.platformAnalysis as { title?: string; body?: string; recommendation?: string } | undefined
  const coverStats = proposal.coverStats as { label: string; value: string }[] | undefined
  const analysisData = typeof row.analysis_data === 'string' ? JSON.parse(row.analysis_data) : row.analysis_data as Record<string, unknown> | null

  const companyName = row.company_name as string
  const contactName = row.contact_name as string
  const companyUrl = row.company_url as string || ''
  const date = (proposal.date as string) ?? new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

  const highlightedTier = pricing.find(t => t.highlighted)
  const heroPrice = highlightedTier?.price ?? pricing[1]?.price ?? pricing[0]?.price ?? ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  @page { size: Letter; margin: 0; }
  body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 13px; line-height: 1.6; color: #1f2937; background: #fff; }

  .page { width: 8.5in; min-height: 11in; padding: 0.6in 0.7in; page-break-after: always; position: relative; }
  .page:last-child { page-break-after: avoid; }

  /* Cover Page */
  .cover { display: flex; flex-direction: column; justify-content: space-between; min-height: 11in; padding: 0.8in; }
  .cover-logo { height: 32px; margin-bottom: 48px; }
  .cover-label { font-size: 11px; font-weight: 700; color: #059669; text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 12px; }
  .cover-title { font-size: 38px; font-weight: 800; color: #0f172a; line-height: 1.2; margin-bottom: 16px; letter-spacing: -0.02em; }
  .cover-subtitle { font-size: 16px; color: #6b7280; line-height: 1.7; max-width: 540px; margin-bottom: 40px; }
  .cover-stats { display: flex; gap: 24px; margin-bottom: 48px; }
  .stat-box { padding: 16px 20px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; min-width: 120px; }
  .stat-value { font-size: 24px; font-weight: 800; color: #059669; }
  .stat-label { font-size: 11px; color: #6b7280; margin-top: 2px; }
  .cover-meta { display: flex; gap: 48px; padding-top: 32px; border-top: 1px solid #e5e7eb; }
  .meta-group { }
  .meta-label { font-size: 10px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
  .meta-value { font-size: 13px; color: #374151; font-weight: 500; }

  /* Section headers */
  .section-label { font-size: 10px; font-weight: 700; color: #059669; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 8px; }
  h2 { font-size: 22px; font-weight: 800; color: #0f172a; margin-bottom: 12px; letter-spacing: -0.01em; }
  h3 { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 8px; }
  p { color: #4b5563; line-height: 1.7; margin-bottom: 12px; }
  p:last-child { margin-bottom: 0; }

  /* Screenshot */
  .screenshot-section { margin: 24px 0; }
  .screenshot-container { position: relative; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.08); }
  .screenshot-container img { width: 100%; height: auto; display: block; max-height: 400px; object-fit: cover; object-position: top; }
  .screenshot-label { font-size: 10px; color: #9ca3af; text-align: center; margin-top: 8px; }

  /* Audit findings */
  .finding-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 20px; }
  .finding-card { padding: 16px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; }
  .finding-title { font-size: 12px; font-weight: 700; color: #0f172a; margin-bottom: 6px; }
  .finding-body { font-size: 12px; color: #6b7280; line-height: 1.6; }

  /* Platform analysis */
  .platform-box { padding: 24px; background: #fef3c7; border: 1px solid #fde68a; border-radius: 12px; margin: 20px 0; }
  .platform-box h3 { color: #92400e; }
  .platform-box p { color: #78350f; }

  /* Phases */
  .phase-block { margin-bottom: 20px; padding: 20px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; }
  .phase-header { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
  .phase-num { font-size: 10px; font-weight: 700; color: #fff; background: #059669; width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .phase-name { font-size: 14px; font-weight: 700; color: #0f172a; }
  .phase-timeline { font-size: 11px; color: #9ca3af; margin-left: auto; }
  .phase-desc { font-size: 12px; color: #4b5563; margin-bottom: 10px; line-height: 1.6; }
  .phase-deliverables { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; }
  .deliverable-item { font-size: 11px; color: #6b7280; display: flex; align-items: flex-start; gap: 6px; }
  .deliverable-item::before { content: "—"; color: #059669; flex-shrink: 0; }

  /* Pricing */
  .pricing-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  .pricing-card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px; position: relative; }
  .pricing-card.highlighted { border: 2px solid #059669; background: #f0fdf4; }
  .recommended-badge { position: absolute; top: -9px; left: 50%; transform: translateX(-50%); background: #059669; color: #fff; font-size: 9px; font-weight: 700; padding: 2px 10px; border-radius: 999px; white-space: nowrap; }
  .tier-name { font-size: 13px; font-weight: 700; margin-bottom: 4px; }
  .tier-price { font-size: 20px; font-weight: 800; color: #059669; margin-bottom: 2px; }
  .tier-timeline { font-size: 11px; color: #9ca3af; margin-bottom: 8px; }
  .tier-desc { font-size: 11px; color: #6b7280; margin-bottom: 10px; line-height: 1.5; }
  .tier-deliverable { display: flex; align-items: flex-start; gap: 5px; font-size: 11px; color: #374151; margin-bottom: 4px; }
  .check { color: #059669; flex-shrink: 0; }

  /* Why / Next Steps */
  .why-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .why-item { display: flex; align-items: flex-start; gap: 10px; padding: 12px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; }
  .why-num { width: 20px; height: 20px; border-radius: 50%; background: #059669; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; flex-shrink: 0; }
  .why-text { font-size: 12px; color: #4b5563; line-height: 1.5; }

  .step { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 10px; }
  .step-num { width: 22px; height: 22px; border-radius: 50%; background: #f3f4f6; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; flex-shrink: 0; }
  .step-text { font-size: 13px; color: #4b5563; padding-top: 2px; }

  /* Footer */
  .page-footer { position: absolute; bottom: 0.5in; left: 0.7in; right: 0.7in; padding-top: 12px; border-top: 1px solid #f3f4f6; display: flex; justify-content: space-between; align-items: center; }
  .page-footer span { font-size: 10px; color: #d1d5db; }

  /* Referral */
  .referral-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 18px 22px; margin: 24px 0; }
  .referral-box h3 { font-size: 14px; color: #065f46; margin-bottom: 6px; }
  .referral-box p { font-size: 12px; color: #047857; }
  .referral-box strong { color: #059669; }
</style>
</head>
<body>

<!-- COVER PAGE -->
<div class="cover page">
  <div>
    <img class="cover-logo" src="${LOGO_DATA_URI}" alt="Boxford Partners" />
    <div class="cover-label">Website Proposal</div>
    <div class="cover-title">${escHtml(proposal.coverTitle as string || `A Digital Presence Built for ${companyName}`)}</div>
    <div class="cover-subtitle">${escHtml(proposal.coverSubtitle as string || (proposal.executiveSummary as string || '').split('.').slice(0, 2).join('.') + '.')}</div>
    ${coverStats && coverStats.length ? `
    <div class="cover-stats">
      ${coverStats.map(s => `<div class="stat-box"><div class="stat-value">${escHtml(s.value)}</div><div class="stat-label">${escHtml(s.label)}</div></div>`).join('')}
    </div>` : ''}
  </div>
  <div class="cover-meta">
    <div class="meta-group"><div class="meta-label">Prepared For</div><div class="meta-value">${escHtml(companyName)}</div></div>
    <div class="meta-group"><div class="meta-label">Prepared By</div><div class="meta-value">Boxford Partners</div></div>
    <div class="meta-group"><div class="meta-label">Date</div><div class="meta-value">${escHtml(date)} &middot; Valid 30 Days</div></div>
  </div>
</div>

<!-- EXECUTIVE SUMMARY + AUDIT -->
<div class="page">
  <div class="section-label">Executive Summary</div>
  <h2>${escHtml(proposal.executiveTitle as string || 'The Gap Between Your Work and Your Website')}</h2>
  ${(proposal.executiveSummary as string || '').split('\n').filter(Boolean).map(p => `<p>${escHtml(p)}</p>`).join('')}

  ${screenshotBase64 ? `
  <div class="screenshot-section">
    <div class="screenshot-container">
      <img src="data:image/jpeg;base64,${screenshotBase64}" alt="Current website screenshot" />
    </div>
    <div class="screenshot-label">Current state of ${escHtml(companyUrl)} — captured ${escHtml(date)}</div>
  </div>` : ''}

  ${currentState && currentState.issues && currentState.issues.length ? `
  <div class="finding-grid">
    ${currentState.issues.slice(0, 4).map(issue => `
    <div class="finding-card">
      <div class="finding-body">${escHtml(issue)}</div>
    </div>`).join('')}
  </div>` : ''}
  <div class="page-footer"><span>Boxford Partners</span><span>${escHtml(companyName)} &middot; Confidential</span></div>
</div>

${siteAudit && siteAudit.pages && siteAudit.pages.length ? siteAudit.pages.map(page => `
<!-- AUDIT PAGE: ${escHtml(page.title)} -->
<div class="page">
  <div class="section-label">Site Audit</div>
  <h2>${escHtml(page.title)}</h2>
  ${page.screenshot ? `<div class="screenshot-section"><div class="screenshot-container"><img src="data:image/jpeg;base64,${page.screenshot}" alt="${escHtml(page.title)}" /></div></div>` : ''}
  <div class="finding-grid">
    ${page.findings.map(f => `
    <div class="finding-card">
      <div class="finding-title">${escHtml(f.observation)}</div>
      <div class="finding-body">${escHtml(f.impact)}</div>
    </div>`).join('')}
  </div>
  <div class="page-footer"><span>Boxford Partners</span><span>${escHtml(companyName)} &middot; Confidential</span></div>
</div>`).join('') : ''}

${platformAnalysis ? `
<!-- PLATFORM ANALYSIS -->
<div class="page">
  <div class="section-label">Platform Analysis</div>
  <h2>${escHtml(platformAnalysis.title || 'Why the Current Platform Is the Root Problem')}</h2>
  ${(platformAnalysis.body || '').split('\n').filter(Boolean).map(p => `<p>${escHtml(p)}</p>`).join('')}
  ${platformAnalysis.recommendation ? `<div class="platform-box"><h3>Recommendation</h3><p>${escHtml(platformAnalysis.recommendation)}</p></div>` : ''}
  <div class="page-footer"><span>Boxford Partners</span><span>${escHtml(companyName)} &middot; Confidential</span></div>
</div>` : ''}

<!-- PROPOSED SOLUTION -->
<div class="page">
  <div class="section-label">Proposed Solution</div>
  <h2>What We Will Build</h2>
  ${proposal.proposedSolution && (proposal.proposedSolution as { overview?: string }).overview ? `<p>${escHtml((proposal.proposedSolution as { overview: string }).overview)}</p>` : ''}
  ${phases.map((ph, i) => `
  <div class="phase-block">
    <div class="phase-header">
      <div class="phase-num">${String(i + 1).padStart(2, '0')}</div>
      <div class="phase-name">${escHtml(ph.name)}</div>
      ${ph.timeline ? `<div class="phase-timeline">${escHtml(ph.timeline)}</div>` : ''}
    </div>
    ${ph.description ? `<div class="phase-desc">${escHtml(ph.description)}</div>` : ''}
    ${(ph.deliverables ?? []).length ? `<div class="phase-deliverables">${(ph.deliverables ?? []).map(d => `<div class="deliverable-item">${escHtml(d)}</div>`).join('')}</div>` : ''}
  </div>`).join('')}
  <div class="page-footer"><span>Boxford Partners</span><span>${escHtml(companyName)} &middot; Confidential</span></div>
</div>

<!-- PRICING -->
<div class="page">
  <div class="section-label">Investment</div>
  <h2>Choose Your Engagement Level</h2>
  <div class="pricing-grid">
    ${pricing.map(tier => `
    <div class="pricing-card${tier.highlighted ? ' highlighted' : ''}">
      ${tier.highlighted ? '<div class="recommended-badge">RECOMMENDED</div>' : ''}
      <div class="tier-name">${escHtml(tier.name)}</div>
      <div class="tier-price">${escHtml(tier.price)}</div>
      ${tier.timeline ? `<div class="tier-timeline">${escHtml(tier.timeline)}</div>` : ''}
      ${tier.description ? `<div class="tier-desc">${escHtml(tier.description)}</div>` : ''}
      ${(tier.deliverables ?? []).map(d => `<div class="tier-deliverable"><span class="check">&#10003;</span><span>${escHtml(d)}</span></div>`).join('')}
    </div>`).join('')}
  </div>

  ${whyBoxford.length ? `
  <div style="margin-top:32px;">
    <h3>Why Boxford Partners</h3>
    <div class="why-grid" style="margin-top:12px;">
      ${whyBoxford.map((r, i) => `<div class="why-item"><div class="why-num">${i + 1}</div><div class="why-text">${escHtml(r)}</div></div>`).join('')}
    </div>
  </div>` : ''}
  <div class="page-footer"><span>Boxford Partners</span><span>${escHtml(companyName)} &middot; Confidential</span></div>
</div>

<!-- NEXT STEPS -->
<div class="page">
  <div class="section-label">Next Steps</div>
  <h2>How to Move Forward</h2>
  ${nextSteps.map((s, i) => `<div class="step"><div class="step-num">${i + 1}</div><div class="step-text">${escHtml(s)}</div></div>`).join('')}

  <div class="referral-box">
    <h3>Referral Rewards Program</h3>
    <p>For every client you refer to Boxford Partners, <strong>$200 comes off your monthly rebilling for 6 months</strong> &mdash; $1,200 in savings per referral. No cap.</p>
  </div>

  <div style="text-align:center; margin-top:48px; padding-top:24px; border-top:1px solid #e5e7eb;">
    <img src="${LOGO_DATA_URI}" alt="Boxford Partners" style="height:28px; margin-bottom:8px;" />
    <p style="font-size:11px; color:#9ca3af; margin:0;">hello@boxfordpartners.com &middot; boxfordpartners.com</p>
    <p style="font-size:10px; color:#d1d5db; margin-top:10px;">This proposal is confidential and intended solely for ${escHtml(companyName)}. Valid for 30 days from ${escHtml(date)}.</p>
  </div>
</div>

</body>
</html>`
}

function escHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!BROWSERLESS_TOKEN) {
    return NextResponse.json({ error: 'BROWSERLESS_TOKEN not configured' }, { status: 503 })
  }

  const { id } = await params
  const rows = await sql`SELECT * FROM proposals WHERE id = ${id}`
  if (rows.length === 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const row = rows[0]
  const proposal = typeof row.proposal_data === 'string'
    ? JSON.parse(row.proposal_data)
    : row.proposal_data

  const screenshotBase64 = row.screenshot_base64 as string | null

  const html = buildProposalHtml(row as Record<string, unknown>, proposal as Record<string, unknown>, screenshotBase64)

  const res = await fetch(`https://chrome.browserless.io/pdf?token=${BROWSERLESS_TOKEN}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      html,
      options: {
        format: 'Letter',
        printBackground: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' },
      },
    }),
    signal: AbortSignal.timeout(30000),
  })

  if (!res.ok) {
    const err = await res.text().catch(() => '')
    console.error('[pdf] Browserless error:', res.status, err)
    return NextResponse.json({ error: 'PDF generation failed' }, { status: 502 })
  }

  const pdfBytes = await res.arrayBuffer()
  const filename = `Boxford-Proposal-${(row.company_name as string).replace(/[^a-zA-Z0-9]/g, '-')}.pdf`

  return new NextResponse(pdfBytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
