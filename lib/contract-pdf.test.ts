import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'
import { generateConsultingContract } from './contract-pdf'

function pdfText(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes)
  const chunks: Buffer[] = []
  let offset = 0
  while (offset < buf.length) {
    const start = buf.indexOf('stream', offset)
    if (start < 0) break
    let dataStart = start + 'stream'.length
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2
    else if (buf[dataStart] === 0x0a) dataStart += 1
    const end = buf.indexOf('endstream', dataStart)
    if (end < 0) break
    let dataEnd = end
    if (dataEnd > dataStart && buf[dataEnd - 1] === 0x0a) dataEnd -= 1
    if (dataEnd > dataStart && buf[dataEnd - 1] === 0x0d) dataEnd -= 1
    const slice = buf.subarray(dataStart, dataEnd)
    try {
      chunks.push(inflateSync(slice))
    } catch {
      chunks.push(slice)
    }
    offset = end + 'endstream'.length
  }

  const raw = Buffer.concat(chunks).toString('latin1')
  const decoded: string[] = []
  for (const match of raw.matchAll(/<([0-9A-Fa-f\s]+)>/g)) {
    const hex = match[1].replace(/\s+/g, '')
    if (hex.length < 2 || hex.length % 2 !== 0) continue
    decoded.push(Buffer.from(hex, 'hex').toString('latin1'))
  }
  return decoded.join('\n')
}

test('generateConsultingContract renders a received deposit without a WinAnsi crash', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => {
    throw new Error('logo unavailable')
  }

  try {
    const { pdfBytes, pageCount } = await generateConsultingContract({
      companyName: 'Northwind Industrial Analytics Group',
      contactName: 'Ada Lovelace',
      contactEmail: 'ada@northwind.example',
      proposalData: {
        proposedSolution: {
          overview: 'Advisory engagement',
          phases: [
            {
              name: 'Discovery',
              description: 'Map the current operating model and priorities.',
              deliverables: ['Findings memo'],
              timeline: '2 weeks',
            },
          ],
        },
        pricing: [
          {
            name: 'Growth',
            price: '$12,000',
            timeline: '8 weeks',
            description: 'Full engagement',
            deliverables: ['Roadmap'],
          },
        ],
      },
      selectedTierName: 'Growth',
      selectedTierPrice: '$12,000',
      depositAmountCents: 600_000,
      depositPaidAt: new Date('2026-10-01T12:00:00Z'),
    })

    assert.ok(pageCount >= 1)
    assert.equal(Buffer.from(pdfBytes.subarray(0, 5)).toString('ascii'), '%PDF-')

    const text = pdfText(pdfBytes)
    assert.match(text, /RECEIVED/)
    assert.match(text, /Pending/)
    assert.match(text, /Growth/)
    assert.match(text, /Northwind Industrial Anal/)
  } finally {
    globalThis.fetch = originalFetch
  }
})
