import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const rows = await sql`
      SELECT
        COUNT(*)::int                                             AS total,
        COUNT(*) FILTER (WHERE direction = 'inbound')::int       AS inbound,
        COUNT(*) FILTER (WHERE direction = 'outbound')::int      AS outbound
      FROM email_threads
    `
    return NextResponse.json({ data: rows[0] })
  } catch {
    // Table may not exist yet — return null gracefully
    return NextResponse.json({ data: null })
  }
}
