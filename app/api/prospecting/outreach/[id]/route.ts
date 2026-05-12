import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export async function PATCH(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await request.json()
  const { action, editedSubject, editedBody, skipReason } = body

  if (action === 'skip') {
    await sql`
      UPDATE outreach_queue
      SET status = 'skipped', skip_reason = ${skipReason || null}, reviewed_at = NOW(), updated_at = NOW()
      WHERE id = ${id}
    `
    return NextResponse.json({ success: true })
  }

  if (action === 'edit') {
    await sql`
      UPDATE outreach_queue
      SET edited_subject = ${editedSubject || null}, edited_body = ${editedBody || null}, status = 'edited', updated_at = NOW()
      WHERE id = ${id}
    `
    return NextResponse.json({ success: true })
  }

  if (action === 'discard') {
    await sql`DELETE FROM outreach_queue WHERE id = ${id}`
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
}
