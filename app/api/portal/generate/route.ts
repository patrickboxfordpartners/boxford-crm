import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export async function POST(request: Request) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { contactId, label, expiresInDays } = body as {
    contactId: string
    label?: string
    expiresInDays?: number
  }

  if (!contactId) {
    return NextResponse.json({ error: 'contactId is required' }, { status: 400 })
  }

  // Verify contact exists
  const contact = await sql`SELECT id, name FROM contacts WHERE id = ${contactId} LIMIT 1`
  if (contact.length === 0) {
    return NextResponse.json({ error: 'Contact not found' }, { status: 404 })
  }

  const expiresAt = expiresInDays
    ? new Date(Date.now() + expiresInDays * 86400000).toISOString()
    : null

  const result = await sql`
    INSERT INTO portal_tokens (contact_id, label, expires_at)
    VALUES (${contactId}, ${label || contact[0].name}, ${expiresAt})
    RETURNING token
  `

  const token = result[0].token

  return NextResponse.json({
    token,
    url: `/portal/${token}`,
    contactName: contact[0].name,
    expiresAt,
  })
}
