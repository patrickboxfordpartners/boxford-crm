import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { enrichProspect } from '@/lib/prospecting/enrichment'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { prospectId } = await request.json()
    if (!prospectId) return NextResponse.json({ error: 'prospectId required' }, { status: 400 })

    const rows = await sql`SELECT * FROM prospect_watchlist WHERE id = ${prospectId}`
    if (rows.length === 0) return NextResponse.json({ error: 'Prospect not found' }, { status: 404 })

    const prospect = rows[0]

    const domain = new URL(prospect.website_url).hostname.replace(/^www\./, '')
    const result = await enrichProspect(domain, prospect.company_name)

    if (result.contactEmail) {
      await sql`
        UPDATE prospect_watchlist
        SET contact_name = COALESCE(${result.contactName}, contact_name),
            contact_email = COALESCE(${result.contactEmail}, contact_email),
            contact_title = COALESCE(${result.contactTitle}, contact_title),
            contact_linkedin = COALESCE(${result.contactLinkedin}, contact_linkedin),
            updated_at = NOW()
        WHERE id = ${prospectId}
      `
    }

    return NextResponse.json({ enriched: !!result.contactEmail, result })
  } catch (error) {
    console.error('POST /api/prospecting/enrich error:', error)
    return NextResponse.json({ error: 'Enrichment failed' }, { status: 500 })
  }
}
