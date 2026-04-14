import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const contacts = await sql`
      SELECT id, name, email, phone, company, workspace, contact_type, status, gravitas_score, metadata, created_at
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
