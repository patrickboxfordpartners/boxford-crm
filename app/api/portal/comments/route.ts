import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

async function getContactByToken(token: string) {
  const rows = await sql`
    SELECT c.id FROM contacts c
    WHERE c.metadata->>'portalToken' = ${token}
    LIMIT 1`
  return rows[0] || null
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`portal-comments:${ip}`, { limit: 60, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'token required' }, { status: 400 })

  const contact = await getContactByToken(token)
  if (!contact) return NextResponse.json({ error: 'Invalid token' }, { status: 403 })

  const comments = await sql`
    SELECT id, section, comment, from_client, created_at
    FROM portal_comments WHERE contact_id = ${contact.id}
    ORDER BY created_at ASC`

  return NextResponse.json({ comments })
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`portal-comments-write:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'token required' }, { status: 400 })

  const contact = await getContactByToken(token)
  if (!contact) return NextResponse.json({ error: 'Invalid token' }, { status: 403 })

  try {
    const { comment, section, proposal_id } = await request.json()
    if (!comment?.trim()) return NextResponse.json({ error: 'comment required' }, { status: 400 })

    const result = await sql`
      INSERT INTO portal_comments (contact_id, token, proposal_id, section, comment, from_client)
      VALUES (${contact.id}, ${token}, ${proposal_id || null}, ${section || null}, ${comment.trim()}, true)
      RETURNING id, section, comment, from_client, created_at`

    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contact.id}, 'note', ${'Client comment via portal: ' + comment.trim().slice(0, 100)}, CURRENT_DATE)`

    return NextResponse.json({ comment: result[0] })
  } catch (error) {
    console.error('POST /api/portal/comments error:', error)
    return NextResponse.json({ error: 'Failed to save comment' }, { status: 500 })
  }
}
