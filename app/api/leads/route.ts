import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'

// Simple in-memory idempotency cache (expires after 2 hours)
const idempotencyCache = new Map<string, { contactId: string; timestamp: number }>();
const IDEMPOTENCY_TTL = 2 * 60 * 60 * 1000; // 2 hours

// Cleanup expired entries every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of idempotencyCache.entries()) {
    if (now - value.timestamp > IDEMPOTENCY_TTL) {
      idempotencyCache.delete(key);
    }
  }
}, 10 * 60 * 1000);

// POST /api/leads
// Inbound endpoint for mailBOXFORD sync, external forms, webhooks
// Secured with INTEGRATION_API_KEY
export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const b = await request.json()
    const { name, email, phone, company, title, source, contact_type, message, workspace_id } = b

    if (!name || !email) {
      return NextResponse.json({ error: 'name and email required' }, { status: 400 })
    }

    // Check idempotency key to prevent duplicate insertions from retries
    const idempotencyKey = request.headers.get('x-idempotency-key');
    if (idempotencyKey) {
      const cached = idempotencyCache.get(idempotencyKey);
      if (cached && (Date.now() - cached.timestamp) < IDEMPOTENCY_TTL) {
        console.log(`[idempotency] Returning cached response for key: ${idempotencyKey}`);
        return NextResponse.json({ success: true, contact_id: cached.contactId, cached: true });
      }
    }

    const today = new Date().toISOString().split('T')[0]

    // Upsert — if contact already exists, update + log activity
    const existing = await sql`SELECT id FROM contacts WHERE LOWER(email) = LOWER(${email}) LIMIT 1`

    let contactId: string

    if (existing.length > 0) {
      contactId = existing[0].id
      await sql`UPDATE contacts SET last_activity_at = NOW(), updated_at = NOW() WHERE id = ${contactId}`
    } else {
      const workspace = workspace_id || 'Real Estate'
      const contactTypeResolved = contact_type || 'lead'
      const sourceResolved = source === 'mailboxford' ? 'mailboxford' : (source || 'manual')

      const result = await sql`
        INSERT INTO contacts (
          name, email, phone, company, title,
          workspace, contact_type, status, source,
          next_action, next_action_date, last_activity_at
        ) VALUES (
          ${name}, ${email}, ${phone||null}, ${company||null}, ${title||null},
          ${workspace}, ${contactTypeResolved}, 'active', ${sourceResolved},
          ${buildNextAction(sourceResolved, message)},
          ${nextActionDate(sourceResolved)}, NOW()
        ) RETURNING id`
      contactId = result[0].id
    }

    // Log activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, 'note', ${buildActivityDescription(source, message)}, ${today})`

    // Cache idempotency key to prevent duplicate processing on retry
    if (idempotencyKey) {
      idempotencyCache.set(idempotencyKey, {
        contactId,
        timestamp: Date.now(),
      });
    }

    return NextResponse.json({ success: true, contact_id: contactId })
  } catch (error) {
    console.error('POST /api/leads error:', error)
    return NextResponse.json({ error: 'Failed to create lead' }, { status: 500 })
  }
}

function buildNextAction(source: string, message?: string): string {
  if (source === 'mailboxford') return 'Follow up on email contact'
  if (message) return `Follow up: ${message.slice(0, 50)}...`
  return 'Follow up with new contact'
}

function nextActionDate(source: string): string {
  const days = 1
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function buildActivityDescription(source: string, message?: string): string {
  if (source === 'mailboxford') {
    return `Contact synced from mailBOXFORD${message ? ': ' + message : ''}`
  }
  return `New contact from ${source || 'manual'}${message ? ': ' + message : ''}`
}
