import { chromium } from 'playwright-core'

interface ProposalData {
  companyName: string
  contactName: string
  contactEmail?: string
  date: string
  executiveSummary: string
  currentState: { overview: string; strengths: string[]; issues: string[] }
  proposedSolution: { overview: string; phases: Array<{ name: string; description: string; deliverables: string[]; timeline: string }> }
  pricing: Array<{ name: string; price: string; timeline: string; description: string; deliverables: string[]; highlighted?: boolean }>
  whyBoxford: string[]
  nextSteps: string[]
}

interface AnalysisData {
  scores?: { overall: number; seo: number; performance: number; mobile: number; security: number; content: number }
  url?: string
}

function buildPdfHtml(proposal: ProposalData, analysis: AnalysisData | null, screenshot?: string): string {
  const score = analysis?.scores?.overall ?? null

  const pricingCards = proposal.pricing.map(tier => `
    <div class="pricing-card ${tier.highlighted ? 'highlighted' : ''}">
      ${tier.highlighted ? '<div class="badge">RECOMMENDED</div>' : ''}
      <h4>${tier.name}</h4>
      <p class="price">${tier.price}</p>
      <p class="timeline">${tier.timeline}</p>
      <p class="desc">${tier.description}</p>
      <ul>
        ${tier.deliverables.map(d => `<li>${d}</li>`).join('')}
      </ul>
    </div>
  `).join('')

  const phases = proposal.proposedSolution.phases.map((phase, i) => `
    <div class="phase">
      <div class="phase-num">${i + 1}</div>
      <div class="phase-content">
        <h4>${phase.name} <span class="phase-timeline">${phase.timeline}</span></h4>
        <p>${phase.description}</p>
        <ul>
          ${phase.deliverables.map(d => `<li>${d}</li>`).join('')}
        </ul>
      </div>
    </div>
  `).join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

:root {
  --green: #2a5e45;
  --green-mid: #1d4231;
  --green-tint: #eaf2ed;
  --gold: #c9a84c;
  --ink: #111827;
  --body: #374151;
  --muted: #6b7280;
  --rule: #e5e7eb;
  --bg: #ffffff;
}

@page { size: letter; margin: 0.8in 0.85in; }
@page :first { margin: 0; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

body {
  font-family: 'Inter', -apple-system, Helvetica, Arial, sans-serif;
  font-size: 10pt;
  line-height: 1.65;
  color: var(--body);
  background: var(--bg);
}

/* Cover page */
.cover {
  width: 8.5in;
  height: 11in;
  background: var(--green);
  color: white;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 1.5in 1.2in;
  page-break-after: always;
}
.cover .brand { font-size: 11pt; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.7; margin-bottom: 0.5in; }
.cover h1 { font-family: 'Playfair Display', serif; font-size: 32pt; line-height: 1.2; margin-bottom: 0.3in; }
.cover .subtitle { font-size: 13pt; opacity: 0.85; margin-bottom: 0.6in; }
.cover .meta { font-size: 10pt; opacity: 0.6; margin-top: auto; }
.cover .score-badge { display: inline-block; background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.3); border-radius: 8px; padding: 12px 20px; margin-top: 0.4in; }
.cover .score-badge .num { font-size: 28pt; font-weight: 700; }
.cover .score-badge .label { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.7; }

/* Content pages */
h2 {
  font-family: 'Playfair Display', serif;
  font-size: 17pt;
  color: var(--ink);
  margin: 0 0 12px;
  padding-bottom: 8px;
  border-bottom: 2px solid var(--green);
  page-break-after: avoid;
}
h3 { font-family: 'Playfair Display', serif; font-size: 12pt; color: var(--green); margin: 16px 0 8px; }
h4 { font-size: 9pt; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--green); margin: 0 0 4px; }

p { margin: 0 0 10px; }
ul { margin: 0 0 12px; padding-left: 18px; }
li { margin-bottom: 4px; font-size: 9.5pt; }

section { margin-bottom: 32px; page-break-inside: avoid; }

.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }

.card {
  background: var(--green-tint);
  border-left: 3px solid var(--green);
  border-radius: 6px;
  padding: 14px 16px;
  page-break-inside: avoid;
}
.card h4 { margin-bottom: 8px; }
.card ul { padding-left: 14px; }
.card li { font-size: 9pt; color: var(--body); }

.strengths-card { border-left-color: var(--green); }
.issues-card { border-left-color: #dc2626; background: #fef2f2; }
.issues-card h4 { color: #dc2626; }

/* Phases */
.phase { display: flex; gap: 12px; margin-bottom: 16px; page-break-inside: avoid; }
.phase-num { width: 28px; height: 28px; background: var(--green); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex-shrink: 0; margin-top: 2px; }
.phase-content { flex: 1; }
.phase-content h4 { font-size: 10pt; text-transform: none; letter-spacing: 0; }
.phase-timeline { font-weight: 400; color: var(--muted); font-size: 9pt; }
.phase-content p { font-size: 9.5pt; margin-bottom: 6px; }

/* Pricing */
.pricing-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.pricing-card { border: 1px solid var(--rule); border-radius: 10px; padding: 16px; position: relative; page-break-inside: avoid; }
.pricing-card.highlighted { border: 2px solid var(--green); background: var(--green-tint); }
.pricing-card .badge { position: absolute; top: -8px; left: 50%; transform: translateX(-50%); background: var(--green); color: white; font-size: 7pt; font-weight: 700; padding: 2px 10px; border-radius: 10px; letter-spacing: 0.05em; }
.pricing-card h4 { font-size: 11pt; text-transform: none; letter-spacing: 0; color: var(--ink); margin-bottom: 4px; }
.pricing-card .price { font-size: 16pt; font-weight: 700; color: var(--green); margin-bottom: 2px; }
.pricing-card .timeline { font-size: 9pt; color: var(--muted); margin-bottom: 8px; }
.pricing-card .desc { font-size: 9pt; color: var(--body); margin-bottom: 10px; }
.pricing-card ul { padding-left: 14px; }
.pricing-card li { font-size: 8.5pt; margin-bottom: 3px; }

/* Why Boxford */
.reasons { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.reason { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; background: var(--green-tint); border-radius: 6px; }
.reason-num { width: 22px; height: 22px; background: var(--green); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 700; flex-shrink: 0; }
.reason p { font-size: 9pt; margin: 0; }

/* Next steps */
.steps ol { counter-reset: step; list-style: none; padding: 0; }
.steps li { counter-increment: step; display: flex; gap: 10px; align-items: flex-start; margin-bottom: 10px; font-size: 9.5pt; }
.steps li::before { content: counter(step); width: 22px; height: 22px; background: var(--rule); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 700; color: var(--ink); flex-shrink: 0; }

/* Screenshot */
.screenshot { max-width: 100%; border: 1px solid var(--rule); border-radius: 8px; margin: 12px 0; }

/* Footer */
.footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--rule); text-align: center; font-size: 8pt; color: var(--muted); }
.footer .brand-name { font-weight: 600; color: var(--green); font-size: 9pt; }
</style>
</head>
<body>

<!-- Cover Page -->
<div class="cover">
  <div class="brand">Boxford Partners</div>
  <h1>Digital Transformation Proposal</h1>
  <div class="subtitle">Prepared for ${proposal.contactName} at ${proposal.companyName}</div>
  ${score !== null ? `
  <div class="score-badge">
    <div class="num">${score}<span style="font-size:14pt;opacity:0.6">/100</span></div>
    <div class="label">Digital Health Score</div>
  </div>` : ''}
  <div class="meta">${proposal.date}${analysis?.url ? ` | ${analysis.url}` : ''}</div>
</div>

<!-- Executive Summary -->
<section>
  <h2>Executive Summary</h2>
  <p style="font-size:11pt;line-height:1.75;">${proposal.executiveSummary.replace(/\n/g, '</p><p style="font-size:11pt;line-height:1.75;">')}</p>
</section>

<!-- Current State -->
<section>
  <h2>Current State Assessment</h2>
  <p>${proposal.currentState.overview}</p>
  ${screenshot ? `<img class="screenshot" src="data:image/jpeg;base64,${screenshot}" alt="Current website screenshot">` : ''}
  <div class="two-col">
    <div class="card strengths-card">
      <h4>Strengths</h4>
      <ul>${proposal.currentState.strengths.map(s => `<li>${s}</li>`).join('')}</ul>
    </div>
    <div class="card issues-card">
      <h4>Issues Identified</h4>
      <ul>${proposal.currentState.issues.map(s => `<li>${s}</li>`).join('')}</ul>
    </div>
  </div>
</section>

<!-- Proposed Solution -->
<section>
  <h2>Proposed Solution</h2>
  <p>${proposal.proposedSolution.overview}</p>
  <div style="margin-top:16px;">
    ${phases}
  </div>
</section>

<!-- Pricing -->
<section>
  <h2>Investment</h2>
  <p style="margin-bottom:16px;">Choose the engagement level that fits your goals and budget.</p>
  <div class="pricing-grid">
    ${pricingCards}
  </div>
</section>

<!-- Why Boxford -->
<section>
  <h2>Why Boxford Partners</h2>
  <div class="reasons">
    ${proposal.whyBoxford.map((r, i) => `
      <div class="reason">
        <div class="reason-num">${i + 1}</div>
        <p>${r}</p>
      </div>
    `).join('')}
  </div>
</section>

<!-- Next Steps -->
<section class="steps">
  <h2>Next Steps</h2>
  <ol>
    ${proposal.nextSteps.map(s => `<li><span>${s}</span></li>`).join('')}
  </ol>
</section>

<!-- Footer -->
<div class="footer">
  <p class="brand-name">Boxford Partners</p>
  <p>hello@boxfordpartners.com | boxfordpartners.com</p>
  <p style="margin-top:8px;">This proposal is confidential and intended solely for ${proposal.companyName}. Valid for 30 days from ${proposal.date}.</p>
</div>

</body>
</html>`
}

export async function generateProposalPdf(
  proposal: ProposalData,
  analysis: AnalysisData | null,
  screenshot?: string
): Promise<Buffer> {
  const endpoint = process.env.BROWSER_WS_ENDPOINT
  if (!endpoint) throw new Error('BROWSER_WS_ENDPOINT not configured')

  const browser = await chromium.connect(endpoint, { timeout: 10000 })
  const page = await browser.newPage()

  const html = buildPdfHtml(proposal, analysis, screenshot)
  await page.setContent(html, { waitUntil: 'networkidle' })

  const pdf = await page.pdf({
    format: 'Letter',
    printBackground: true,
    margin: { top: '0', bottom: '0', left: '0', right: '0' },
  })

  await browser.close()
  return Buffer.from(pdf)
}
