import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { extractTasksFromActivity, advanceStageFromActivity } from '@/lib/auto-actions'
import { activityContactId, activityWorkspace, knownWorkspace } from '@/lib/activity-request'
import { activityTypeMayAdvance } from '@/lib/pipeline-stage'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await request.json()
    const contact_id = activityContactId(body)
    const type = body?.type
    const description = body?.description
    const workspace = body?.workspace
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
    let ws = knownWorkspace(workspace)
    if (!ws) {
      const contacts = await sql`SELECT workspace FROM contacts WHERE id = ${contact_id} LIMIT 1`
      ws = activityWorkspace(workspace, (contacts[0] as { workspace?: string } | undefined)?.workspace)
    }

    // Fire-and-forget: extract tasks + advance stage based on activity type
    if (type === 'note' || type === 'email' || type === 'call' || type === 'meeting') {
      extractTasksFromActivity(activity.id, contact_id, description, ws).catch(() => {})
    }
    if (activityTypeMayAdvance(type)) {
      advanceStageFromActivity(contact_id, type).catch(() => {})
    }

    return NextResponse.json({ activity })
  } catch (error) {
    console.error('POST /api/activities error:', error)
    return NextResponse.json({ error: 'Failed to log activity' }, { status: 500 })
  }
}
