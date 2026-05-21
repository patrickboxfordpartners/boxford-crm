import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { inngest } from '@/lib/inngest'

export const dynamic = 'force-dynamic'

type DocumensoRecipient = {
  email: string
  name: string
  signedAt?: string | null
  signingStatus?: string
  role?: string
}

type DocumensoPayload = {
  event: string
  payload: {
    id: number | string
    title: string
    status: string
    completedAt?: string | null
    recipients?: DocumensoRecipient[]
  }
  createdAt?: string
}

export async function POST(request: Request) {
  const secret = process.env.DOCUMENSO_WEBHOOK_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 })
  }

  const incomingSecret = request.headers.get('X-Documenso-Secret')
  if (incomingSecret !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: DocumensoPayload
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { event, payload } = body

  const supportedEvents = [
    'DOCUMENT_COMPLETED',
    'DOCUMENT_SIGNED',
    'DOCUMENT_REJECTED',
    'DOCUMENT_CANCELLED',
  ]
  if (!supportedEvents.includes(event)) {
    return NextResponse.json({ ok: true, note: 'event ignored' })
  }

  const documensoId = String(payload.id)
  const recipients: DocumensoRecipient[] = payload.recipients || []

  // Resolve status
  const statusMap: Record<string, string> = {
    DOCUMENT_COMPLETED: 'completed',
    DOCUMENT_SIGNED: 'signed',
    DOCUMENT_REJECTED: 'rejected',
    DOCUMENT_CANCELLED: 'cancelled',
  }
  const newStatus = statusMap[event] ?? 'sent'

  // Timestamp fields per event
  const completedAt = event === 'DOCUMENT_COMPLETED' ? (payload.completedAt ?? new Date().toISOString()) : null
  const signedAt = event === 'DOCUMENT_SIGNED' ? new Date().toISOString() : null
  const rejectedAt = event === 'DOCUMENT_REJECTED' ? new Date().toISOString() : null
  const cancelledAt = event === 'DOCUMENT_CANCELLED' ? new Date().toISOString() : null

  // Try to find existing contract by documenso_document_id
  const existing = await sql`
    SELECT id, contact_id FROM contracts
    WHERE documenso_document_id = ${documensoId}
    LIMIT 1
  `

  let contractId: string
  let contactId: string | null = null

  if (existing.length > 0) {
    contractId = existing[0].id as string
    contactId = existing[0].contact_id as string | null

    await sql`
      UPDATE contracts SET
        status = ${newStatus},
        recipients = ${JSON.stringify(recipients)},
        completed_at = COALESCE(${completedAt}, completed_at),
        signed_at    = COALESCE(${signedAt}, signed_at),
        rejected_at  = COALESCE(${rejectedAt}, rejected_at),
        cancelled_at = COALESCE(${cancelledAt}, cancelled_at),
        updated_at   = NOW()
      WHERE id = ${contractId}
    `
  } else {
    // Auto-create contract record if webhook arrives before manual entry
    // Try to find a contact by matching any recipient email
    for (const r of recipients) {
      const found = await sql`
        SELECT id FROM contacts WHERE email = ${r.email} LIMIT 1
      `
      if (found.length > 0) {
        contactId = found[0].id as string
        break
      }
    }

    const created = await sql`
      INSERT INTO contracts (
        contact_id, documenso_document_id, title, status, recipients,
        completed_at, signed_at, rejected_at, cancelled_at
      ) VALUES (
        ${contactId},
        ${documensoId},
        ${payload.title},
        ${newStatus},
        ${JSON.stringify(recipients)},
        ${completedAt ?? null},
        ${signedAt ?? null},
        ${rejectedAt ?? null},
        ${cancelledAt ?? null}
      )
      RETURNING id
    `
    contractId = created[0].id as string
  }

  // Log activity on the contact
  if (contactId) {
    const eventDescriptions: Record<string, string> = {
      DOCUMENT_COMPLETED: `Contract completed: "${payload.title}"`,
      DOCUMENT_SIGNED: `Contract signed: "${payload.title}"`,
      DOCUMENT_REJECTED: `Contract rejected: "${payload.title}"`,
      DOCUMENT_CANCELLED: `Contract cancelled: "${payload.title}"`,
    }
    const description = eventDescriptions[event] ?? `Contract updated: "${payload.title}"`

    await sql`
      INSERT INTO activities (contact_id, type, description)
      VALUES (${contactId}, 'system', ${description})
    `
  }

  if (event === 'DOCUMENT_COMPLETED' && contactId) {
    const contract = await sql`SELECT value_cents FROM contracts WHERE id = ${contractId} LIMIT 1`
    await inngest.send({
      name: 'contract/completed',
      data: {
        contractId,
        contactId,
        title: payload.title,
        valueCents: (contract[0]?.value_cents as number | null) ?? null,
      },
    })
  }

  return NextResponse.json({ ok: true, contractId, status: newStatus })
}
