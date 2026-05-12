import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { prospects } = await request.json()

    if (!Array.isArray(prospects) || prospects.length === 0) {
      return NextResponse.json({ error: 'prospects array required' }, { status: 400 })
    }

    let imported = 0
    let skipped = 0

    for (const p of prospects) {
      if (!p.companyName || !p.websiteUrl) { skipped++; continue }

      const url = p.websiteUrl.startsWith('http') ? p.websiteUrl : `https://${p.websiteUrl}`

      const result = await sql`
        INSERT INTO prospect_watchlist (company_name, website_url, industry, location, contact_name, contact_email, source)
        VALUES (${p.companyName}, ${url}, ${p.industry || null}, ${p.location || null}, ${p.contactName || null}, ${p.contactEmail || null}, 'import')
        ON CONFLICT (website_url) DO NOTHING
        RETURNING id
      `

      if (result.length > 0) imported++
      else skipped++
    }

    return NextResponse.json({ imported, skipped, total: prospects.length })
  } catch (error) {
    console.error('POST /api/prospecting/watchlist/import error:', error)
    return NextResponse.json({ error: 'Import failed' }, { status: 500 })
  }
}
