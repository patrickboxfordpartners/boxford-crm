import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Receives forwarded emails from Gmail via a forwarding rule or Zapier/Make.
// Payload expected: { from_email, from_name, subject, body, date }
// Secured by shared secret in Authorization header.

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.EMAIL_WEBHOOK_SECRET || process.env.INTEGRATION_API_KEY}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const { from_email, from_name, subject, body: emailBody, date } = body

    if (!from_email) return NextResponse.json({ error: 'from_email required' }, { status: 400 })

    const normalizedEmail = from_email.toLowerCase().trim()
    const emailDate = date ? new Date(date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]

    // Find matching contact
    const contacts = await sql`
      SELECT id, name FROM contacts WHERE LOWER(email) = ${normalizedEmail} LIMIT 1`

    if (contacts.length === 0) {
      // No matching contact — log but don't create
      return NextResponse.json({ matched: false, message: 'No contact found for this email address' })
    }

    const contact = contacts[0]

    // Log as email activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (
        ${contact.id},
        'email',
        ${`[Inbound] ${subject || '(no subject)'}\n\n${(emailBody || '').slice(0, 500)}`},
        ${emailDate}
      )`

    // Update last_activity_at
    await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${contact.id}`

    return NextResponse.json({ matched: true, contact_id: contact.id, contact_name: contact.name })
  } catch (error) {
    console.error('POST /api/webhooks/email error:', error)
    return NextResponse.json({ error: 'Failed to process email webhook' }, { status: 500 })
  }
}

// GET returns setup instructions
export async function GET() {
  return NextResponse.json({
    description: 'Inbound email webhook for auto-logging replies from known contacts',
    setup: {
      step1: 'In Gmail, create a filter matching emails you want to log',
      step2: 'Forward matched emails to this endpoint via Zapier, Make, or a Gmail add-on',
      step3: 'Set Authorization header to: Bearer <INTEGRATION_API_KEY>',
      payload: {
        from_email: 'sender@example.com',
        from_name: 'Sender Name',
        subject: 'Email subject',
        body: 'Email body text',
        date: '2026-04-22T10:00:00Z',
      },
    },
  })
}
