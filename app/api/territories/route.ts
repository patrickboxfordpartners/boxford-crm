import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Get contacts with company/workspace data for territory mapping
export async function GET() {
  try {
    const contacts = await sql`
      SELECT
        id,
        name,
        email,
        phone,
        company,
        workspace,
        contact_type,
        status,
        gravitas_score,
        metadata,
        created_at
      FROM contacts
      WHERE status = 'active'
      ORDER BY created_at DESC
    `

    return NextResponse.json({ contacts })
  } catch (error) {
    console.error('GET /api/territories error:', error)
    return NextResponse.json({ error: 'Failed to fetch territory data' }, { status: 500 })
  }
}
