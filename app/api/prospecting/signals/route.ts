import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const prospectId = request.nextUrl.searchParams.get('prospectId')
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50')

  const rows = prospectId
    ? await sql`
        SELECT se.*, pw.company_name
        FROM signal_events se
        JOIN prospect_watchlist pw ON pw.id = se.prospect_id
        WHERE se.prospect_id = ${prospectId}
        ORDER BY se.created_at DESC
        LIMIT ${limit}
      `
    : await sql`
        SELECT se.*, pw.company_name
        FROM signal_events se
        JOIN prospect_watchlist pw ON pw.id = se.prospect_id
        ORDER BY se.created_at DESC
        LIMIT ${limit}
      `

  return NextResponse.json({ signals: rows })
}
