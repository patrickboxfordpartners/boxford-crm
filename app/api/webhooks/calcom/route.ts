import { NextRequest, NextResponse } from 'next/server'
import { createHmac } from 'crypto'
import { sql } from '@/lib/db'
import { inngest } from '@/lib/inngest'

export const dynamic = 'force-dynamic'

// Cal.com signs payloads with HMAC-SHA256 using the webhook secret
function verifySignature(body: string, signature: string | null, secret: string): boolean {
  if (!signature) return false
  const expected = createHmac('sha256', secret).update(body).digest('hex')
  return signature === expected
}

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = request.headers.get('x-cal-signature-256')
  const secret = process.env.CALCOM_WEBHOOK_SECRET

  if (!secret) {
    console.error('[calcom-webhook] CALCOM_WEBHOOK_SECRET not configured')
    return NextResponse.json({ error: 'Misconfigured' }, { status: 500 })
  }

  if (!verifySignature(body, signature, secret)) {
    console.warn('[calcom-webhook] Signature verification failed')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let payload: Record<string, any>
  try {
    payload = JSON.parse(body)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const triggerEvent: string = payload.triggerEvent || ''

  // Only handle booking-related events
  if (!['BOOKING_CREATED', 'BOOKING_RESCHEDULED', 'BOOKING_CANCELLED'].includes(triggerEvent)) {
    return NextResponse.json({ received: true, skipped: true })
  }

  const booking = payload.payload || {}
  const attendees: { name?: string; email?: string; timeZone?: string }[] = booking.attendees || []

  // The organizer is the Cal.com account holder — skip them, find the external attendee
  const organiserEmail = (booking.organizer?.email || '').toLowerCase()
  const attendee = attendees.find(a => (a.email || '').toLowerCase() !== organiserEmail) || attendees[0]

  if (!attendee?.email) {
    console.warn('[calcom-webhook] No attendee email found in payload')
    return NextResponse.json({ received: true, skipped: true })
  }

  const name = attendee.name || 'Unknown'
  const email = attendee.email.toLowerCase()
  const eventTitle: string = booking.title || booking.type || 'Meeting'
  const startTime: string = booking.startTime || ''
  const endTime: string = booking.endTime || ''
  const meetingUrl: string = booking.metadata?.videoCallUrl || booking.videoCallUrl || ''
  const cancelReason: string = booking.cancellationReason || ''
  const uid: string = booking.uid || ''

  // Format a readable time for activity notes
  const formattedTime = startTime
    ? new Date(startTime).toLocaleString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit', timeZone: attendee.timeZone || 'America/New_York',
      })
    : ''

  if (triggerEvent === 'BOOKING_CREATED' || triggerEvent === 'BOOKING_RESCHEDULED') {
    const isReschedule = triggerEvent === 'BOOKING_RESCHEDULED'
    const activityType = 'meeting'
    const activityDesc = isReschedule
      ? `Rescheduled: ${eventTitle}${formattedTime ? ' — ' + formattedTime : ''}${meetingUrl ? ' | ' + meetingUrl : ''}`
      : `Booked: ${eventTitle}${formattedTime ? ' — ' + formattedTime : ''}${meetingUrl ? ' | ' + meetingUrl : ''}`

    // Find existing contact or create new one
    const existing = await sql`
      SELECT id, name, contact_type, workspace FROM contacts WHERE LOWER(email) = ${email} LIMIT 1
    `

    let contact: { id: string; name: string; contact_type: string; workspace: string }

    if (existing.length > 0) {
      contact = existing[0] as typeof contact
      await sql`
        UPDATE contacts SET last_activity_at = NOW()
        WHERE id = ${contact.id}
      `
    } else {
      const inserted = await sql`
        INSERT INTO contacts (name, email, source, contact_type, status, workspace, last_activity_at)
        VALUES (${name}, ${email}, 'other', 'lead', 'active', 'Consulting', NOW())
        RETURNING id, name, contact_type, workspace
      `
      contact = inserted[0] as typeof contact
    }

    // Log activity (activities table has no metadata column — detail is in description)
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (
        ${contact.id}, ${activityType}, ${activityDesc},
        ${startTime ? new Date(startTime).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]}
      )
    `

    // Pipeline: add if no open item exists, otherwise refresh next_action
    const openPipeline = await sql`
      SELECT id FROM pipeline_items
      WHERE contact_id = ${contact.id} AND stage NOT IN ('closed', 'won', 'lost')
      LIMIT 1
    `

    if (openPipeline.length === 0) {
      await sql`
        INSERT INTO pipeline_items (contact_id, stage, deal_name, deal_value, next_action, last_touch, workspace)
        VALUES (
          ${contact.id}, 'lead',
          ${contact.name + ' — Cal.com Booking'},
          0,
          ${'Scheduled call: ' + eventTitle + (formattedTime ? ' ' + formattedTime : '')},
          NOW(),
          ${contact.workspace}
        )
      `
    } else {
      await sql`
        UPDATE pipeline_items SET
          next_action = ${'Scheduled call: ' + eventTitle + (formattedTime ? ' ' + formattedTime : '')},
          last_touch = NOW()
        WHERE id = ${openPipeline[0].id}
      `
    }

    if (!isReschedule) {
      await inngest.send({
        name: 'calcom/booking.created',
        data: {
          contactId: contact.id,
          contactName: contact.name,
          contactEmail: email,
          eventTitle,
          startTime: startTime || null,
        },
      })
    }

    console.log(`[calcom-webhook] ${isReschedule ? 'Rescheduled' : 'New booking'}: ${name} <${email}> — ${eventTitle}`)

  } else if (triggerEvent === 'BOOKING_CANCELLED') {
    // Find the contact and log the cancellation
    const contactResult = await sql`
      SELECT id FROM contacts WHERE email = ${email} LIMIT 1
    `
    const contact = contactResult[0]
    if (contact) {
      const desc = `Cancelled: ${eventTitle}${formattedTime ? ' — ' + formattedTime : ''}${cancelReason ? ' (reason: ' + cancelReason + ')' : ''}`
      await sql`
        INSERT INTO activities (contact_id, type, description, date)
        VALUES (${contact.id}, 'note', ${desc}, NOW())
      `
      await sql`
        UPDATE contacts SET
          last_activity_at = NOW(),
          next_action = ${'Follow up — cancelled: ' + eventTitle}
        WHERE id = ${contact.id}
      `
      console.log(`[calcom-webhook] Cancellation logged: ${name} <${email}> — ${eventTitle}`)
    }
  }

  return NextResponse.json({ received: true })
}
