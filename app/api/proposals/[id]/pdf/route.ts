import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { generateProposalPdf } from '@/lib/pdf-generator'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

interface Props {
  params: Promise<{ id: string }>
}

export async function GET(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const rows = await sql`SELECT proposal_data, analysis_data, company_name, screenshot_base64 FROM proposals WHERE id = ${id}`
  if (rows.length === 0) return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })

  const row = rows[0]
  const proposalData = typeof row.proposal_data === 'string' ? JSON.parse(row.proposal_data) : row.proposal_data
  const analysisData = typeof row.analysis_data === 'string' ? JSON.parse(row.analysis_data) : row.analysis_data

  try {
    const pdf = await generateProposalPdf(proposalData, analysisData, row.screenshot_base64 || undefined)

    const filename = `Boxford-Proposal-${row.company_name.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`

    return new NextResponse(pdf, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error(`GET /api/proposals/${id}/pdf error:`, error)
    return NextResponse.json({ error: 'PDF generation failed' }, { status: 500 })
  }
}
