import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib'

interface Phase {
  name: string
  description: string
  deliverables?: string[]
  timeline: string
}

interface PricingTier {
  name: string
  price: string
  timeline: string
  description: string
  deliverables?: string[]
  highlighted?: boolean
}

interface ProposalData {
  proposedSolution?: { overview?: string; phases?: Phase[] }
  pricing?: PricingTier[]
  date?: string
}

export interface ContractInput {
  companyName: string
  contactName: string
  contactEmail: string
  proposalData: ProposalData
  selectedTierName: string
  selectedTierPrice: string
  depositAmountCents: number
  depositPaidAt: Date
}

export interface ContractOutput {
  pdfBytes: Uint8Array
  pageCount: number
}

const W = 612
const H = 792
const M = 64
const TW = W - M * 2
const DARK = rgb(0.06, 0.06, 0.14)
const BLACK = rgb(0.08, 0.08, 0.08)
const GRAY = rgb(0.45, 0.45, 0.45)
const LGRAY = rgb(0.88, 0.88, 0.88)
const WHITE = rgb(1, 1, 1)

async function fetchLogoBytes(): Promise<Uint8Array | null> {
  try {
    const res = await fetch('https://boxford-crm.vercel.app/logo-dark.png')
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    return new Uint8Array(buf)
  } catch {
    return null
  }
}

export async function generateConsultingContract(input: ContractInput): Promise<ContractOutput> {
  const { companyName, contactName, contactEmail, proposalData, selectedTierName, selectedTierPrice, depositAmountCents, depositPaidAt } = input

  const doc = await PDFDocument.create()

  // Times New Roman via Standard PDF fonts
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold)
  const reg = await doc.embedFont(StandardFonts.TimesRoman)
  const ital = await doc.embedFont(StandardFonts.TimesRomanItalic)
  const boldItal = await doc.embedFont(StandardFonts.TimesRomanBoldItalic)
  // Times is WinAnsi and cannot encode U+2713. ZapfDingbats can.
  const dingbats = await doc.embedFont(StandardFonts.ZapfDingbats)

  // Logo (optional)
  const logoBytes = await fetchLogoBytes()
  let logoImg = null
  if (logoBytes) {
    try { logoImg = await doc.embedPng(logoBytes) } catch { /* fall through */ }
  }

  const phases = proposalData.proposedSolution?.phases ?? []
  const tiers = proposalData.pricing ?? []
  const selectedTier = tiers.find(t => t.name === selectedTierName) ?? tiers[0]

  const totalCents = parsePriceCents(selectedTierPrice)
  const balanceCents = Math.max(0, totalCents - depositAmountCents)
  const effectiveDate = new Date()

  let page = doc.addPage([W, H])
  let y = H - M

  function addPage(): PDFPage {
    page = doc.addPage([W, H])
    y = H - M
    return page
  }

  function space(needed: number) {
    if (y - needed < M + 48) addPage()
  }

  function down(n: number) { y -= n }

  function text(str: string, x: number, size: number, font: PDFFont, color = BLACK) {
    page.drawText(str, { x, y, size, font, color })
  }

  function wrapped(str: string, x: number, maxW: number, size: number, font: PDFFont, lh: number, color = BLACK) {
    const words = str.split(' ')
    let line = ''
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (font.widthOfTextAtSize(test, size) > maxW && line) {
        if (y - size < M + 48) addPage()
        page.drawText(line, { x, y, size, font, color })
        y -= lh
        line = w
      } else {
        line = test
      }
    }
    if (line) {
      if (y - size < M + 48) addPage()
      page.drawText(line, { x, y, size, font, color })
      y -= lh
    }
  }

  function sectionHeader(title: string) {
    space(28)
    page.drawRectangle({ x: M, y: y - 4, width: TW, height: 20, color: DARK })
    page.drawText(title, { x: M + 8, y: y + 4, size: 8.5, font: bold, color: WHITE })
    y -= 26
  }

  function body(str: string, indent = 0) {
    wrapped(str, M + indent, TW - indent, 10, reg, 15)
  }

  function bullet(str: string) {
    space(15)
    page.drawCircle({ x: M + 14, y: y + 3, size: 2.2, color: GRAY })
    wrapped(str, M + 24, TW - 24, 10, reg, 15)
  }

  // ── Header band (light) ────────────────────────────────────────────────
  const BAND_H = 96
  page.drawRectangle({ x: 0, y: H - BAND_H, width: W, height: BAND_H, color: WHITE })
  page.drawLine({ start: { x: 0, y: H - BAND_H }, end: { x: W, y: H - BAND_H }, thickness: 1, color: LGRAY })

  if (logoImg) {
    const dims = logoImg.scale(1)
    const maxW = 160, maxH = 44
    const scale = Math.min(maxW / dims.width, maxH / dims.height)
    const lw = dims.width * scale
    const lh = dims.height * scale
    page.drawImage(logoImg, {
      x: M,
      y: H - BAND_H / 2 - lh / 2,
      width: lw,
      height: lh,
    })
    // Contract title right-aligned
    const title = 'CONSULTING SERVICES AGREEMENT'
    const titleW = bold.widthOfTextAtSize(title, 11)
    page.drawText(title, { x: W - M - titleW, y: H - 38, size: 11, font: bold, color: DARK })
    const sub = `Effective: ${fmtDate(effectiveDate)}`
    const subW = ital.widthOfTextAtSize(sub, 8.5)
    page.drawText(sub, { x: W - M - subW, y: H - 54, size: 8.5, font: ital, color: GRAY })
  } else {
    page.drawText('BOXFORD PARTNERS', { x: M, y: H - 32, size: 11, font: bold, color: DARK })
    page.drawText('CONSULTING SERVICES AGREEMENT', { x: M, y: H - 50, size: 13, font: bold, color: DARK })
    page.drawText(`Effective: ${fmtDate(effectiveDate)}`, { x: M, y: H - 68, size: 8.5, font: ital, color: GRAY })
  }

  y = H - BAND_H - 14

  // ── Parties ────────────────────────────────────────────────────────────
  const cw = (TW - 14) / 2
  page.drawRectangle({ x: M, y: y - 72, width: cw, height: 72, color: rgb(0.97, 0.97, 0.99), borderColor: LGRAY, borderWidth: 0.5 })
  page.drawText('CONSULTANT', { x: M + 10, y: y - 14, size: 7.5, font: bold, color: GRAY })
  page.drawText('Boxford Partners LLC', { x: M + 10, y: y - 29, size: 10, font: bold, color: BLACK })
  page.drawText('Patrick Mitchell', { x: M + 10, y: y - 44, size: 9.5, font: reg, color: BLACK })
  page.drawText('patrick@boxfordpartners.com', { x: M + 10, y: y - 58, size: 9, font: ital, color: GRAY })

  const rx = M + cw + 14
  page.drawRectangle({ x: rx, y: y - 72, width: cw, height: 72, color: rgb(0.97, 0.97, 0.99), borderColor: LGRAY, borderWidth: 0.5 })
  page.drawText('CLIENT', { x: rx + 10, y: y - 14, size: 7.5, font: bold, color: GRAY })
  const cName = companyName.length > 28 ? companyName.slice(0, 26) + '…' : companyName
  page.drawText(cName, { x: rx + 10, y: y - 29, size: 10, font: bold, color: BLACK })
  page.drawText(contactName, { x: rx + 10, y: y - 44, size: 9.5, font: reg, color: BLACK })
  page.drawText(contactEmail, { x: rx + 10, y: y - 58, size: 9, font: ital, color: GRAY })

  y -= 86

  // ── 1. Scope of Work ───────────────────────────────────────────────────
  sectionHeader('1. SCOPE OF WORK')
  down(5)

  if (phases.length > 0) {
    for (const phase of phases) {
      space(40)
      const tl = phase.timeline || ''
      page.drawText(phase.name, { x: M, y, size: 11, font: bold, color: BLACK })
      if (tl) page.drawText(tl, { x: W - M - ital.widthOfTextAtSize(tl, 9), y, size: 9, font: ital, color: GRAY })
      down(15)
      body(phase.description)
      down(3)
      for (const d of phase.deliverables ?? []) bullet(d)
      down(9)
    }
  } else {
    for (const d of selectedTier?.deliverables ?? []) bullet(d)
    down(9)
  }

  // ── 2. Selected Engagement ─────────────────────────────────────────────
  sectionHeader('2. SELECTED ENGAGEMENT')
  down(5)
  space(58)
  page.drawRectangle({ x: M, y: y - 52, width: TW, height: 52, color: rgb(0.97, 0.98, 1), borderColor: rgb(0.8, 0.86, 0.95), borderWidth: 0.5 })
  const engRows: [string, string][] = [
    ['Engagement Tier:', selectedTierName],
    ['Total Project Value:', selectedTierPrice],
    ['Estimated Timeline:', selectedTier?.timeline ?? 'Per phase schedule'],
  ]
  for (let i = 0; i < engRows.length; i++) {
    const ry = y - 15 - i * 15
    page.drawText(engRows[i][0], { x: M + 10, y: ry, size: 9, font: boldItal, color: GRAY })
    page.drawText(engRows[i][1], { x: M + 150, y: ry, size: 9.5, font: reg, color: BLACK })
  }
  y -= 64
  down(9)

  // ── 3. Payment Schedule ────────────────────────────────────────────────
  sectionHeader('3. PAYMENT SCHEDULE')
  down(7)
  space(72)

  const c1 = M, c2 = M + 148, c3 = M + 268, c4 = M + 368
  const rh = 20

  page.drawRectangle({ x: c1, y: y - rh, width: TW, height: rh, color: rgb(0.18, 0.18, 0.28) })
  for (const [lbl, x] of [['Milestone', c1 + 8], ['Amount', c2 + 8], ['Status', c3 + 8], ['Note', c4 + 8]] as [string, number][]) {
    page.drawText(lbl, { x, y: y - 14, size: 7.5, font: bold, color: WHITE })
  }
  y -= rh

  page.drawRectangle({ x: c1, y: y - rh, width: TW, height: rh, color: rgb(0.95, 0.99, 0.96), borderColor: rgb(0.82, 0.93, 0.84), borderWidth: 0.25 })
  page.drawText('Project Deposit (50%)', { x: c1 + 8, y: y - 14, size: 9, font: reg, color: BLACK })
  page.drawText(fmtCents(depositAmountCents), { x: c2 + 8, y: y - 14, size: 9, font: bold, color: BLACK })
  const receivedColor = rgb(0.08, 0.55, 0.18)
  const check = '✓'
  const checkSize = 9
  const checkX = c3 + 8
  const statusY = y - 14
  page.drawText(check, { x: checkX, y: statusY, size: checkSize, font: dingbats, color: receivedColor })
  page.drawText(' RECEIVED', {
    x: checkX + dingbats.widthOfTextAtSize(check, checkSize),
    y: statusY,
    size: 9,
    font: bold,
    color: receivedColor,
  })
  page.drawText(fmtDate(depositPaidAt), { x: c4 + 8, y: y - 14, size: 8.5, font: ital, color: GRAY })
  y -= rh

  page.drawRectangle({ x: c1, y: y - rh, width: TW, height: rh, color: WHITE, borderColor: LGRAY, borderWidth: 0.25 })
  page.drawText('Balance Due (project delivery)', { x: c1 + 8, y: y - 14, size: 9, font: reg, color: BLACK })
  page.drawText(fmtCents(balanceCents), { x: c2 + 8, y: y - 14, size: 9, font: bold, color: BLACK })
  page.drawText('Pending', { x: c3 + 8, y: y - 14, size: 9, font: ital, color: GRAY })
  page.drawText('Invoice on completion', { x: c4 + 8, y: y - 14, size: 9, font: ital, color: GRAY })
  y -= rh

  down(14)
  body('All payments are due within 5 business days of invoice. Late payments accrue interest at 1.5% per month. The deposit is non-refundable once work has commenced.')
  down(10)

  // ── 4. IP ──────────────────────────────────────────────────────────────
  sectionHeader('4. INTELLECTUAL PROPERTY')
  down(5)
  body('Upon receipt of final payment, all work product created specifically for Client under this Agreement shall be owned by Client. Consultant retains ownership of all pre-existing intellectual property, general methodologies, frameworks, and tools developed independently of this engagement.')
  down(10)

  // ── 5. Confidentiality ─────────────────────────────────────────────────
  sectionHeader('5. CONFIDENTIALITY')
  down(5)
  body('Each party agrees to hold in strict confidence all non-public information of the other party disclosed in connection with this Agreement. This obligation survives termination for a period of three (3) years.')
  down(10)

  // ── 6. Limitation of Liability ─────────────────────────────────────────
  sectionHeader('6. LIMITATION OF LIABILITY')
  down(5)
  body("Consultant's total cumulative liability shall not exceed the total fees paid by Client in the three (3) months preceding the claim. In no event shall either party be liable for indirect, incidental, consequential, or punitive damages.")
  down(10)

  // ── 7. Term and Termination ────────────────────────────────────────────
  sectionHeader('7. TERM AND TERMINATION')
  down(5)
  body('This Agreement is effective from the date of signing and continues until all deliverables are complete and final payment is received. Either party may terminate with fourteen (14) days written notice. Work completed prior to the effective termination date is billable at the prorated engagement rate. The deposit is non-refundable.')
  down(10)

  // ── 8. Governing Law ───────────────────────────────────────────────────
  sectionHeader('8. GOVERNING LAW')
  down(5)
  body('This Agreement shall be governed by the laws of the State of New Hampshire. Any disputes shall be resolved in the courts of Rockingham County, New Hampshire.')
  down(10)

  // ── 9. Entire Agreement ────────────────────────────────────────────────
  sectionHeader('9. ENTIRE AGREEMENT')
  down(5)
  body(`This Agreement, together with the Proposal dated ${fmtDate(effectiveDate)}, constitutes the entire agreement between the parties and supersedes all prior negotiations, representations, or agreements relating to its subject matter.`)
  down(20)

  // ── Signatures ─────────────────────────────────────────────────────────
  space(136)
  page.drawRectangle({ x: M, y: y - 4, width: TW, height: 20, color: DARK })
  page.drawText('SIGNATURES', { x: M + 8, y: y + 4, size: 8.5, font: bold, color: WHITE })
  y -= 28

  body('By signing below, the parties agree to be bound by the terms of this Consulting Services Agreement.')
  down(16)

  space(112)
  const sw = (TW - 16) / 2

  // Client block
  page.drawRectangle({ x: M, y: y - 104, width: sw, height: 104, color: rgb(0.98, 0.98, 0.99), borderColor: LGRAY, borderWidth: 0.5 })
  page.drawText('CLIENT', { x: M + 10, y: y - 14, size: 7.5, font: bold, color: GRAY })
  page.drawText(cName, { x: M + 10, y: y - 29, size: 10, font: bold, color: BLACK })
  page.drawText(contactName, { x: M + 10, y: y - 44, size: 9.5, font: reg, color: BLACK })
  page.drawLine({ start: { x: M + 10, y: y - 72 }, end: { x: M + sw - 10, y: y - 72 }, thickness: 0.5, color: GRAY })
  page.drawText('Signature', { x: M + 10, y: y - 84, size: 7.5, font: ital, color: GRAY })
  page.drawText('Date', { x: M + sw - 30, y: y - 84, size: 7.5, font: ital, color: GRAY })
  page.drawLine({ start: { x: M + 10, y: y - 94 }, end: { x: M + sw - 60, y: y - 94 }, thickness: 0.5, color: LGRAY })
  page.drawText('Print Name', { x: M + 10, y: y - 102, size: 7.5, font: ital, color: GRAY })

  // Consultant block
  const sx = M + sw + 16
  page.drawRectangle({ x: sx, y: y - 104, width: sw, height: 104, color: rgb(0.98, 0.98, 0.99), borderColor: LGRAY, borderWidth: 0.5 })
  page.drawText('CONSULTANT', { x: sx + 10, y: y - 14, size: 7.5, font: bold, color: GRAY })
  page.drawText('Boxford Partners LLC', { x: sx + 10, y: y - 29, size: 10, font: bold, color: BLACK })
  page.drawText('Patrick Mitchell', { x: sx + 10, y: y - 44, size: 9.5, font: reg, color: BLACK })
  page.drawLine({ start: { x: sx + 10, y: y - 72 }, end: { x: sx + sw - 10, y: y - 72 }, thickness: 0.5, color: GRAY })
  page.drawText('Signature', { x: sx + 10, y: y - 84, size: 7.5, font: ital, color: GRAY })
  page.drawText('Date', { x: sx + sw - 30, y: y - 84, size: 7.5, font: ital, color: GRAY })
  page.drawLine({ start: { x: sx + 10, y: y - 94 }, end: { x: sx + sw - 60, y: y - 94 }, thickness: 0.5, color: LGRAY })
  page.drawText('Print Name', { x: sx + 10, y: y - 102, size: 7.5, font: ital, color: GRAY })

  y -= 120

  // ── Footers on all pages ───────────────────────────────────────────────
  const pages = doc.getPages()
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    p.drawLine({ start: { x: M, y: 46 }, end: { x: W - M, y: 46 }, thickness: 0.4, color: LGRAY })
    p.drawText('Boxford Partners LLC — Confidential', { x: M, y: 32, size: 7.5, font: ital, color: GRAY })
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 46, y: 32, size: 7.5, font: reg, color: GRAY })
  }

  const pdfBytes = await doc.save()
  return { pdfBytes, pageCount: pages.length }
}

function parsePriceCents(priceStr: string): number {
  const m = priceStr.match(/\$([0-9,]+)/)
  if (!m) return 0
  return parseInt(m[1].replace(/,/g, ''), 10) * 100
}

function fmtCents(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}
