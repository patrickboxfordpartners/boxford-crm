import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const status = request.nextUrl.searchParams.get('status') || 'active'
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50')

  const rows = await sql`
    SELECT pw.*,
      (SELECT COUNT(*) FROM signal_events se WHERE se.prospect_id = pw.id AND se.processed = false) as pending_signals,
      (SELECT MAX(se.created_at) FROM signal_events se WHERE se.prospect_id = pw.id) as latest_signal_at
    FROM prospect_watchlist pw
    WHERE pw.status = ${status}
    ORDER BY pw.prospect_score DESC, pw.created_at DESC
    LIMIT ${limit}
  `

  return NextResponse.json({ prospects: rows })
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await request.json()
    const { companyName, websiteUrl, industry, location, contactName, contactEmail, contactTitle, source, tags, notes } = body

    if (!companyName || !websiteUrl) {
      return NextResponse.json({ error: 'companyName and websiteUrl are required' }, { status: 400 })
    }

    const url = websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`

    const result = await sql`
      INSERT INTO prospect_watchlist (company_name, website_url, industry, location, contact_name, contact_email, contact_title, source, tags, notes)
      VALUES (${companyName}, ${url}, ${industry || null}, ${location || null}, ${contactName || null}, ${contactEmail || null}, ${contactTitle || null}, ${source || 'manual'}, ${tags || []}, ${notes || null})
      ON CONFLICT (website_url) DO NOTHING
      RETURNING *
    `

    if (result.length === 0) {
      return NextResponse.json({ error: 'Prospect with this URL already exists' }, { status: 409 })
    }

    return NextResponse.json({ prospect: result[0] }, { status: 201 })
  } catch (error) {
    console.error('POST /api/prospecting/watchlist error:', error)
    return NextResponse.json({ error: 'Failed to add prospect' }, { status: 500 })
  }
}
