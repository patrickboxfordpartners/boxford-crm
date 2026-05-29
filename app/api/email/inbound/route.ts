import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Postmark inbound webhook — no Clerk auth, secured by POSTMARK_INBOUND_TOKEN
// Set this to any secret string and configure it as the inbound webhook URL:
//   https://yourapp.com/api/email/inbound?token=<POSTMARK_INBOUND_TOKEN>
export async function POST(request: NextRequest) {
  const token = new URL(request.url).searchParams.get('token')
  if (token !== process.env.POSTMARK_INBOUND_TOKEN) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: Record<string, any>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const messageId   = body.MessageID as string | undefined
  const fromFull    = body.From     as string | undefined   // e.g. "Jane Doe <jane@example.com>"
  const toFull      = body.To       as string | undefined
  const subject     = (body.Subject as string | undefined) ?? '(no subject)'
  const textBody    = (body.TextBody as string | undefined) ?? ''

  if (!fromFull) {
    return NextResponse.json({ error: 'Missing From field' }, { status: 400 })
  }

  // Extract plain email addresses
  const extractEmail = (s: string) => {
    const m = s.match(/<([^>]+)>/)
    return m ? m[1].toLowerCase() : s.toLowerCase().trim()
  }
  const fromEmail = extractEmail(fromFull)
  const toEmail   = toFull ? extractEmail(toFull) : 'hello@boxfordpartners.com'

  // Skip if message already processed (Postmark can retry)
  if (messageId) {
    const existing = await sql`SELECT id FROM email_threads WHERE message_id = ${messageId} LIMIT 1`
    if (existing.length > 0) {
      return NextResponse.json({ ok: true, skipped: true })
    }
  }

  // Match sender to a contact
  const contactRows = await sql`
    SELECT id, name FROM contacts WHERE LOWER(email) = ${fromEmail} LIMIT 1
  `
  const contact = contactRows[0] as { id: string; name: string } | undefined

  // Insert email thread record
  const snippet = textBody.slice(0, 2000)
  await sql`
    INSERT INTO email_threads (contact_id, message_id, direction, from_email, to_email, subject, body_text)
    VALUES (
      ${contact?.id ?? null},
      ${messageId ?? null},
      'inbound',
      ${fromEmail},
      ${toEmail},
      ${subject},
      ${snippet}
    )
  `

  // Log as activity on the matched contact
  if (contact) {
    const today = new Date().toISOString().split('T')[0]
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (
        ${contact.id},
        'email',
        ${`Inbound: ${subject}`},
        ${today}
      )
    `
    await sql`
      UPDATE contacts SET last_activity_at = NOW(), updated_at = NOW()
      WHERE id = ${contact.id}
    `
  }

  return NextResponse.json({ ok: true, matched: !!contact })
}
