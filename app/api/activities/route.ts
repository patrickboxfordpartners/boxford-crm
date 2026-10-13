import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { extractTasksFromActivity, advanceStageFromActivity } from '@/lib/auto-actions'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await request.json()
    // Accept snake_case (crm-context) and camelCase (contact detail panel)
    const contact_id = body.contact_id ?? body.contactId
    const { type, description, workspace } = body
    if (!contact_id || !type || !description) {
      return NextResponse.json({ error: 'contact_id, type, description required' }, { status: 400 })
    }
    const today = new Date().toISOString().split('T')[0]
    const result = await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contact_id}, ${type}, ${description}, ${today})
      RETURNING *`
    await sql`UPDATE contacts SET last_activity_at = NOW(), updated_at = NOW() WHERE id = ${contact_id}`

    const activity = result[0] as any
    const ws = workspace || 'Real Estate'

    // Fire-and-forget: extract tasks + advance stage based on activity type
    if (type === 'note' || type === 'email' || type === 'call' || type === 'meeting') {
      extractTasksFromActivity(activity.id, contact_id, description, ws).catch(() => {})
    }
    if (type === 'meeting' || type === 'email') {
      advanceStageFromActivity(contact_id, type).catch(() => {})
    }

    return NextResponse.json({ activity })
  } catch (error) {
    console.error('POST /api/activities error:', error)
    return NextResponse.json({ error: 'Failed to log activity' }, { status: 500 })
  }
}
