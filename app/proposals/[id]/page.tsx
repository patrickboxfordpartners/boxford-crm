import { sql } from '@/lib/db'
import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { ProposalDocument } from './ProposalDocument'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export default async function ProposalPage({ params }: Props) {
  const { id } = await params
  const { userId } = await auth()

  const rows = await sql`SELECT * FROM proposals WHERE id = ${id}`
  if (rows.length === 0) notFound()

  const row = rows[0]
  const proposal = {
    ...(typeof row.proposal_data === 'string' ? JSON.parse(row.proposal_data) : row.proposal_data),
    companyName: row.company_name,
    contactName: row.contact_name,
    contactEmail: row.contact_email,
  }
  const analysis = typeof row.analysis_data === 'string' ? JSON.parse(row.analysis_data) : row.analysis_data

  return <ProposalDocument proposal={proposal} analysis={analysis} status={row.status} proposalId={id} contactEmail={row.contact_email} depositAmountCents={row.deposit_amount_cents} selectedTierName={row.selected_tier_name} selectedTierPrice={row.selected_tier_price as string | null} isOwner={userId !== null} />
}
