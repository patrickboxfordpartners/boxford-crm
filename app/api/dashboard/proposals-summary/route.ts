import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const rows = await sql`
      SELECT status, COUNT(*)::int AS count
      FROM proposals
      GROUP BY status
      ORDER BY count DESC
    `
    return NextResponse.json({ data: rows })
  } catch (error) {
    console.error('GET /api/dashboard/proposals-summary error:', error)
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 })
  }
}
