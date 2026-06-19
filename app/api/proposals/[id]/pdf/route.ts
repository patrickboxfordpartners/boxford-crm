import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const rows = await sql`SELECT * FROM proposals WHERE id = ${id}`
  if (rows.length === 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const row = rows[0]
  const proposal = typeof row.proposal_data === 'string'
    ? JSON.parse(row.proposal_data)
    : row.proposal_data

  const doc = await PDFDocument.create()
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const reg = await doc.embedFont(StandardFonts.Helvetica)

  const W = 612, H = 792, M = 60
  const TW = W - M * 2
  const BLACK = rgb(0.05, 0.05, 0.05)
  const GRAY = rgb(0.4, 0.4, 0.4)
  const LGRAY = rgb(0.88, 0.88, 0.88)
  const WHITE = rgb(1, 1, 1)
  const DARK = rgb(0.06, 0.06, 0.14)

  let page = doc.addPage([W, H])
  let y = H - M

  function addPage() {
    page = doc.addPage([W, H])
    y = H - M
  }

  function down(n: number) { y -= n }

  function drawText(text: string, x: number, size: number, font: typeof bold, color = BLACK) {
    if (y - size < M + 36) addPage()
    page.drawText(text, { x, y, size, font, color })
  }

  function drawWrapped(text: string, x: number, maxW: number, size: number, font: typeof reg, lh: number, color = BLACK) {
    const words = text.split(' ')
    let line = ''
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (font.widthOfTextAtSize(test, size) > maxW && line) {
        if (y - size < M + 36) addPage()
        page.drawText(line, { x, y, size, font, color })
        y -= lh
        line = w
      } else {
        line = test
      }
    }
    if (line) {
      if (y - size < M + 36) addPage()
      page.drawText(line, { x, y, size, font, color })
      y -= lh
    }
  }

  function drawSection(title: string) {
    if (y < M + 60) addPage()
    down(8)
    page.drawRectangle({ x: M, y: y - 4, width: TW, height: 20, color: DARK })
    page.drawText(title, { x: M + 8, y: y + 4, size: 9, font: bold, color: WHITE })
    y -= 28
  }

  // Cover header
  page.drawRectangle({ x: 0, y: H - 100, width: W, height: 100, color: DARK })
  page.drawText('BOXFORD PARTNERS', { x: M, y: H - 36, size: 10, font: bold, color: rgb(0.6, 0.6, 0.75) })
  page.drawText(`Proposal for ${row.company_name}`, { x: M, y: H - 56, size: 16, font: bold, color: WHITE })
  page.drawText(`Prepared for ${row.contact_name}`, { x: M, y: H - 74, size: 10, font: reg, color: rgb(0.65, 0.65, 0.78) })
  page.drawLine({ start: { x: 0, y: H - 100 }, end: { x: W, y: H - 100 }, thickness: 1, color: LGRAY })
  y = H - 116

  // Executive Summary
  if (proposal.executiveSummary) {
    drawSection('EXECUTIVE SUMMARY')
    drawWrapped(proposal.executiveSummary, M, TW, 9.5, reg, 14)
    down(8)
  }

  // Proposed Solution
  if (proposal.proposedSolution?.phases?.length) {
    drawSection('PROPOSED SOLUTION')
    if (proposal.proposedSolution.overview) {
      drawWrapped(proposal.proposedSolution.overview, M, TW, 9.5, reg, 14)
      down(6)
    }
    for (const [i, phase] of proposal.proposedSolution.phases.entries()) {
      if (y < M + 60) addPage()
      drawText(`${i + 1}. ${phase.name}`, M, 10.5, bold)
      down(14)
      if (phase.timeline) {
        drawText(phase.timeline, M, 8.5, reg, GRAY)
        down(13)
      }
      if (phase.description) {
        drawWrapped(phase.description, M + 12, TW - 12, 9, reg, 13)
      }
      for (const d of phase.deliverables ?? []) {
        if (y - 10 < M + 36) addPage()
        page.drawCircle({ x: M + 18, y: y + 3, size: 2, color: GRAY })
        drawWrapped(d, M + 26, TW - 26, 9, reg, 13)
      }
      down(6)
    }
  }

  // Pricing
  if (proposal.pricing?.length) {
    drawSection('INVESTMENT')
    for (const tier of proposal.pricing) {
      if (y < M + 60) addPage()
      const highlighted = tier.highlighted ? ' RECOMMENDED' : ''
      drawText(`${tier.name}${highlighted}`, M, 10.5, bold)
      down(14)
      drawText(`${tier.price}  ·  ${tier.timeline}`, M + 12, 9, reg, GRAY)
      down(13)
      if (tier.description) {
        drawWrapped(tier.description, M + 12, TW - 12, 9, reg, 13)
      }
      for (const d of tier.deliverables ?? []) {
        if (y - 10 < M + 36) addPage()
        page.drawCircle({ x: M + 18, y: y + 3, size: 2, color: GRAY })
        drawWrapped(d, M + 26, TW - 26, 9, reg, 13)
      }
      down(10)
    }
  }

  // Why Boxford
  if (proposal.whyBoxford?.length) {
    drawSection('WHY BOXFORD PARTNERS')
    for (const [i, reason] of (proposal.whyBoxford as string[]).entries()) {
      if (y - 10 < M + 36) addPage()
      drawText(`${i + 1}.`, M, 9, reg, GRAY)
      drawWrapped(reason, M + 16, TW - 16, 9, reg, 13)
    }
    down(6)
  }

  // Next Steps
  if (proposal.nextSteps?.length) {
    drawSection('NEXT STEPS')
    for (const [i, step] of (proposal.nextSteps as string[]).entries()) {
      if (y - 10 < M + 36) addPage()
      drawText(`${i + 1}.`, M, 9, reg, GRAY)
      drawWrapped(step, M + 16, TW - 16, 9, reg, 13)
    }
    down(6)
  }

  // Footer on all pages
  const pages = doc.getPages()
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    p.drawLine({ start: { x: M, y: 44 }, end: { x: W - M, y: 44 }, thickness: 0.4, color: LGRAY })
    p.drawText('Boxford Partners LLC — Confidential', { x: M, y: 30, size: 7.5, font: reg, color: GRAY })
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 50, y: 30, size: 7.5, font: reg, color: GRAY })
  }

  const pdfBytes = await doc.save()

  const filename = `Boxford-Proposal-${(row.company_name as string).replace(/[^a-zA-Z0-9]/g, '-')}.pdf`

  return new NextResponse(pdfBytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
