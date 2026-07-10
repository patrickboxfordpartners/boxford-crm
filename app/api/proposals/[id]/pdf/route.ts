import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { chromium } from 'playwright-core'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 60" fill="none">
  <rect x="0" y="8" width="4" height="36" rx="2" fill="#1a9a6c"/>
  <text x="16" y="40" font-family="system-ui,-apple-system,'Segoe UI',sans-serif" font-size="34" font-weight="800" letter-spacing="-0.02em" fill="#0f172a">BOXFORD</text>
  <text x="178" y="40" font-family="system-ui,-apple-system,'Segoe UI',sans-serif" font-size="34" font-weight="300" letter-spacing="0.08em" fill="#64748b">partners</text>
</svg>`

const LOGO_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString('base64')}`

function buildHtml(row: Record<string, unknown>, proposal: Record<string, unknown>): string {
  const phases = (proposal.proposedSolution as { phases?: { name: string; timeline?: string; description?: string; deliverables?: string[] }[] })?.phases ?? []
  const pricing = (proposal.pricing as { name: string; price: string; timeline?: string; description?: string; deliverables?: string[]; highlighted?: boolean }[]) ?? []
  const whyBoxford = (proposal.whyBoxford as string[]) ?? []
  const nextSteps = (proposal.nextSteps as string[]) ?? []
  const currentState = proposal.currentState as { overview?: string; strengths?: string[]; issues?: string[] } | undefined

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-size: 14px;
    line-height: 1.6;
    color: #111827;
    background: #fff;
  }
  .page { max-width: 800px; margin: 0 auto; padding: 48px 56px; }

  /* Header */
  .header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 48px; padding-bottom: 24px; border-bottom: 1px solid #e5e7eb; }
  .header-left { display: flex; align-items: center; gap: 20px; }
  .header-divider { width: 1px; height: 40px; background: #e5e7eb; }
  .header-tagline { font-size: 11px; color: #9ca3af; }
  .header-date { font-size: 13px; color: #9ca3af; }
  .logo { height: 36px; }

  /* Hero */
  .hero { margin-bottom: 48px; }
  .hero h1 { font-size: 36px; font-weight: 800; letter-spacing: -0.02em; color: #0f172a; margin-bottom: 12px; line-height: 1.2; }
  .hero p { font-size: 16px; color: #6b7280; }
  .hero p strong { color: #111827; }

  /* Section */
  section { margin-bottom: 44px; }
  section h2 { font-size: 20px; font-weight: 700; color: #0f172a; margin-bottom: 16px; padding-bottom: 8px; border-bottom: 1px solid #f3f4f6; }
  section p { color: #4b5563; line-height: 1.7; }

  /* Card */
  .card { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; }
  .card + .card { margin-top: 12px; }

  /* Grid */
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }

  /* Strengths / Issues */
  .tag-green { font-size: 10px; font-weight: 700; color: #16a34a; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 10px; }
  .tag-red { font-size: 10px; font-weight: 700; color: #dc2626; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 10px; }
  .list-item { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; color: #4b5563; margin-bottom: 6px; }
  .dot-green { color: #22c55e; flex-shrink: 0; margin-top: 2px; }
  .dot-amber { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #f59e0b; flex-shrink: 0; margin-top: 5px; }

  /* Phase */
  .phase { margin-bottom: 16px; }
  .phase-header { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  .phase-num { width: 28px; height: 28px; border-radius: 50%; background: #059669; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; flex-shrink: 0; }
  .phase-name { font-weight: 600; font-size: 15px; }
  .phase-timeline { font-size: 12px; color: #9ca3af; }
  .phase-desc { font-size: 13px; color: #4b5563; margin-bottom: 8px; }
  .bullet { font-size: 13px; color: #6b7280; margin-left: 40px; margin-bottom: 4px; }

  /* Pricing */
  .pricing-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .pricing-card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; position: relative; }
  .pricing-card.highlighted { border: 2px solid #059669; background: #f0fdf4; }
  .recommended-badge { position: absolute; top: -10px; left: 50%; transform: translateX(-50%); background: #059669; color: #fff; font-size: 9px; font-weight: 700; padding: 2px 10px; border-radius: 999px; white-space: nowrap; }
  .tier-name { font-size: 15px; font-weight: 700; margin-bottom: 4px; }
  .tier-price { font-size: 22px; font-weight: 800; color: #059669; margin-bottom: 4px; }
  .tier-timeline { font-size: 12px; color: #9ca3af; margin-bottom: 10px; }
  .tier-desc { font-size: 12px; color: #6b7280; margin-bottom: 12px; line-height: 1.5; }
  .tier-deliverable { display: flex; align-items: flex-start; gap: 6px; font-size: 12px; color: #374151; margin-bottom: 5px; }
  .check { color: #059669; flex-shrink: 0; }

  /* Why Boxford */
  .why-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .why-item { display: flex; align-items: flex-start; gap: 10px; padding: 14px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; }
  .why-num { width: 22px; height: 22px; border-radius: 50%; background: #059669; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; flex-shrink: 0; margin-top: 1px; }
  .why-text { font-size: 13px; color: #4b5563; line-height: 1.5; }

  /* Next Steps */
  .step { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
  .step-num { width: 24px; height: 24px; border-radius: 50%; background: #f3f4f6; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex-shrink: 0; }
  .step-text { font-size: 14px; color: #4b5563; padding-top: 2px; }

  /* Referral */
  .referral-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 14px; padding: 20px 24px; margin-bottom: 44px; }
  .referral-box h2 { font-size: 16px; font-weight: 700; margin-bottom: 8px; border: none; padding: 0; }
  .referral-box p { font-size: 13px; color: #4b5563; line-height: 1.6; }
  .referral-box strong { color: #059669; }

  /* Footer */
  .footer { padding-top: 24px; border-top: 1px solid #e5e7eb; text-align: center; }
  .footer-logo { height: 28px; margin: 0 auto 8px; display: block; }
  .footer p { font-size: 11px; color: #9ca3af; }
  .footer .tagline { margin-top: 12px; font-size: 11px; color: #d1d5db; }
</style>
</head>
<body>
<div class="page">

  <!-- Header -->
  <div class="header">
    <div class="header-left">
      <img class="logo" src="${LOGO_DATA_URI}" alt="Boxford Partners" />
      <div class="header-divider"></div>
      <span class="header-tagline">Technology Consulting &amp; Digital Transformation</span>
    </div>
    <span class="header-date">${(proposal.date as string) ?? new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
  </div>

  <!-- Hero -->
  <div class="hero">
    <h1>Proposal for ${escHtml(row.company_name as string)}</h1>
    <p>Prepared for <strong>${escHtml(row.contact_name as string)}</strong> at <strong>${escHtml(row.company_name as string)}</strong></p>
  </div>

  ${proposal.executiveSummary ? `
  <section>
    <h2>Executive Summary</h2>
    <p>${escHtml(proposal.executiveSummary as string)}</p>
  </section>` : ''}

  ${currentState ? `
  <section>
    <h2>Current State Assessment</h2>
    ${currentState.overview ? `<p style="margin-bottom:16px">${escHtml(currentState.overview)}</p>` : ''}
    <div class="grid-2">
      <div class="card">
        <div class="tag-green">Strengths</div>
        ${(currentState.strengths ?? []).map(s => `<div class="list-item"><span class="dot-green">+</span><span>${escHtml(s)}</span></div>`).join('')}
      </div>
      <div class="card">
        <div class="tag-red">Issues Identified</div>
        ${(currentState.issues ?? []).map(s => `<div class="list-item"><span class="dot-amber"></span><span>${escHtml(s)}</span></div>`).join('')}
      </div>
    </div>
  </section>` : ''}

  ${phases.length ? `
  <section>
    <h2>Proposed Solution</h2>
    ${proposal.proposedSolution && (proposal.proposedSolution as { overview?: string }).overview ? `<p style="margin-bottom:16px">${escHtml((proposal.proposedSolution as { overview: string }).overview)}</p>` : ''}
    ${phases.map((ph, i) => `
      <div class="card phase">
        <div class="phase-header">
          <div class="phase-num">${i + 1}</div>
          <div>
            <div class="phase-name">${escHtml(ph.name)}</div>
            ${ph.timeline ? `<div class="phase-timeline">${escHtml(ph.timeline)}</div>` : ''}
          </div>
        </div>
        ${ph.description ? `<div class="phase-desc">${escHtml(ph.description)}</div>` : ''}
        ${(ph.deliverables ?? []).map(d => `<div class="bullet">• ${escHtml(d)}</div>`).join('')}
      </div>
    `).join('')}
  </section>` : ''}

  ${pricing.length ? `
  <section>
    <h2>Investment</h2>
    <div class="pricing-grid">
      ${pricing.map(tier => `
        <div class="pricing-card${tier.highlighted ? ' highlighted' : ''}">
          ${tier.highlighted ? '<div class="recommended-badge">RECOMMENDED</div>' : ''}
          <div class="tier-name">${escHtml(tier.name)}</div>
          <div class="tier-price">${escHtml(tier.price)}</div>
          ${tier.timeline ? `<div class="tier-timeline">${escHtml(tier.timeline)}</div>` : ''}
          ${tier.description ? `<div class="tier-desc">${escHtml(tier.description)}</div>` : ''}
          ${(tier.deliverables ?? []).map(d => `<div class="tier-deliverable"><span class="check">✓</span><span>${escHtml(d)}</span></div>`).join('')}
        </div>
      `).join('')}
    </div>
  </section>` : ''}

  ${whyBoxford.length ? `
  <section>
    <h2>Why Boxford Partners</h2>
    <div class="why-grid">
      ${whyBoxford.map((r, i) => `
        <div class="why-item">
          <div class="why-num">${i + 1}</div>
          <div class="why-text">${escHtml(r)}</div>
        </div>
      `).join('')}
    </div>
  </section>` : ''}

  ${nextSteps.length ? `
  <section>
    <h2>Next Steps</h2>
    ${nextSteps.map((s, i) => `
      <div class="step">
        <div class="step-num">${i + 1}</div>
        <div class="step-text">${escHtml(s)}</div>
      </div>
    `).join('')}
  </section>` : ''}

  <div class="referral-box">
    <h2>Referral Rewards Program</h2>
    <p>For every client you refer to Boxford Partners, <strong>$200 comes off your monthly rebilling for 6 months</strong> — that's $1,200 in savings per referral. There is no cap on referrals. The more you share, the more you save.</p>
  </div>

  <div class="footer">
    <img class="footer-logo" src="${LOGO_DATA_URI}" alt="Boxford Partners" />
    <p>hello@boxfordpartners.com · boxfordpartners.com</p>
    <p class="tagline">This proposal is confidential and intended solely for ${escHtml(row.company_name as string)}. Valid for 30 days from ${escHtml((proposal.date as string) ?? '')}.</p>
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

  const wsEndpoint = process.env.BROWSER_WS_ENDPOINT
  if (!wsEndpoint) {
    return NextResponse.json({ error: 'BROWSER_WS_ENDPOINT not configured' }, { status: 503 })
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

  const html = buildHtml(row as Record<string, unknown>, proposal as Record<string, unknown>)

  const browser = await chromium.connectOverCDP(wsEndpoint)
  try {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.setContent(html, { waitUntil: 'networkidle' })
    const pdfBytes = await page.pdf({
      format: 'Letter',
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
      printBackground: true,
    })
    await context.close()

    const filename = `Boxford-Proposal-${(row.company_name as string).replace(/[^a-zA-Z0-9]/g, '-')}.pdf`

    return new NextResponse(pdfBytes, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } finally {
    await browser.close()
  }
}
