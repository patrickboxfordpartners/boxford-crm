import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

async function getContactByToken(token: string) {
  const rows = await sql`
    SELECT c.id FROM contacts c
    WHERE c.metadata->>'portalToken' = ${token}
    LIMIT 1`
  return rows[0] || null
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`portal-documents:${ip}`, { limit: 60, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'token required' }, { status: 400 })

  const contact = await getContactByToken(token)
  if (!contact) return NextResponse.json({ error: 'Invalid token' }, { status: 403 })

  const docs = await sql`
    SELECT id, file_name, file_type, file_size_bytes, uploaded_at
    FROM portal_documents WHERE contact_id = ${contact.id}
    ORDER BY uploaded_at DESC`

  return NextResponse.json({ documents: docs })
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`portal-documents-write:${ip}`, { limit: 10, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'token required' }, { status: 400 })

  const contact = await getContactByToken(token)
  if (!contact) return NextResponse.json({ error: 'Invalid token' }, { status: 403 })

  try {
    const { file_name, file_type, file_size_bytes, content_base64 } = await request.json()
    if (!file_name || !content_base64) return NextResponse.json({ error: 'file_name and content_base64 required' }, { status: 400 })
    if (file_size_bytes && file_size_bytes > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'File too large (max 5MB)' }, { status: 413 })
    }

    const result = await sql`
      INSERT INTO portal_documents (contact_id, token, file_name, file_type, file_size_bytes, content_base64)
      VALUES (${contact.id}, ${token}, ${file_name}, ${file_type || null}, ${file_size_bytes || null}, ${content_base64})
      RETURNING id, file_name, file_type, file_size_bytes, uploaded_at`

    // Log as activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contact.id}, 'note', ${'Client uploaded document via portal: ' + file_name}, CURRENT_DATE)`

    return NextResponse.json({ document: result[0] })
  } catch (error) {
    console.error('POST /api/portal/documents error:', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}
