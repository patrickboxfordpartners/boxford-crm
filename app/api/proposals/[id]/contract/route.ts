import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { generateConsultingContract } from '@/lib/contract-pdf'
import { sendContractForSigning } from '@/lib/documenso'

export const dynamic = 'force-dynamic'

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  // Fetch proposal
  const rows = await sql`
    SELECT
      proposal_data,
      contact_name,
      contact_email,
      contact_id,
      company_name,
      selected_tier_name,
      selected_tier_price,
      deposit_amount_cents,
      deposit_paid_at
    FROM proposals
    WHERE id = ${id}
  `

  if (!rows.length) {
    return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })
  }

  const row = rows[0]
  const contactEmail = row.contact_email as string | null
  const selectedTierName = row.selected_tier_name as string | null
  const selectedTierPrice = row.selected_tier_price as string | null
  const contactName = (row.contact_name as string) || ''
  const companyName = (row.company_name as string) || ''
  const contactId = row.contact_id as string | null
  const depositAmountCents = (row.deposit_amount_cents as number | null) ?? 0
  const depositPaidAtRaw = row.deposit_paid_at as string | null

  if (!contactEmail) {
    return NextResponse.json({ error: 'Proposal has no contact email.' }, { status: 422 })
  }

  if (!selectedTierName || !selectedTierPrice) {
    return NextResponse.json(
      { error: 'Proposal must have an accepted tier before sending contract. Mark a tier as accepted first.' },
      { status: 422 }
    )
  }

  const existing = await sql`SELECT id FROM contracts WHERE proposal_id = ${id} AND status = 'sent' LIMIT 1`
  if (existing.length > 0) {
    return NextResponse.json({ error: 'A contract has already been sent for this proposal.' }, { status: 409 })
  }

  const proposalData = typeof row.proposal_data === 'string'
    ? JSON.parse(row.proposal_data)
    : row.proposal_data

  const { pdfBytes, pageCount } = await generateConsultingContract({
    companyName,
    contactName,
    contactEmail,
    proposalData,
    selectedTierName,
    selectedTierPrice,
    depositAmountCents,
    depositPaidAt: depositPaidAtRaw ? new Date(depositPaidAtRaw) : new Date(),
  })

  const { documentId } = await sendContractForSigning({
    pdfBytes,
    pageCount,
    title: `Boxford Partners — ${companyName} Consulting Agreement`,
    externalId: id,
    clientName: contactName,
    clientEmail: contactEmail,
  })

  await sql`
    INSERT INTO contracts (
      contact_id, proposal_id, documenso_document_id, title, status
    ) VALUES (
      ${contactId},
      ${id},
      ${String(documentId)},
      ${`Boxford Partners — ${companyName} Consulting Agreement`},
      'sent'
    )
  `

  if (contactId) {
    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contactId}, 'system', ${`Contract sent for e-signature: ${companyName}`})
    `
  }

  console.log(`[contract-route] Contract sent — proposalId=${id} documentId=${documentId}`)

  return NextResponse.json({ success: true, documentId })
}
