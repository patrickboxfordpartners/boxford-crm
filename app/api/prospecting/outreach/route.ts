import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const status = request.nextUrl.searchParams.get('status') || 'pending'
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '20')

  const rows = await sql`
    SELECT oq.*,
      pw.company_name, pw.website_url, pw.industry, pw.location,
      pw.audit_score, pw.prospect_score, pw.screenshot_b64
    FROM outreach_queue oq
    JOIN prospect_watchlist pw ON pw.id = oq.prospect_id
    WHERE oq.status = ${status}
    ORDER BY oq.created_at DESC
    LIMIT ${limit}
  `

  const countRows = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'pending') as pending,
      COUNT(*) FILTER (WHERE status = 'sent' AND sent_at > NOW() - INTERVAL '7 days') as sent_this_week,
      COUNT(*) FILTER (WHERE status = 'sent') as total_sent
    FROM outreach_queue
  `

  return NextResponse.json({ items: rows, counts: countRows[0] })
}
