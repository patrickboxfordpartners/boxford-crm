import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { notifySignup } from '@/lib/notify-signup'
import { verifySecret } from '@/lib/auth-helpers'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

const IDEMPOTENCY_TTL_HOURS = 2;

// POST /api/leads
// Inbound endpoint for mailBOXFORD sync, external forms, webhooks
// Secured with INTEGRATION_API_KEY
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`leads:${ip}`, { limit: 30, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  const apiKey = request.headers.get('x-api-key')
  if (!verifySecret(apiKey, process.env.INTEGRATION_API_KEY)) {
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
      const cached = await sql`
        SELECT contact_id FROM idempotency_cache
        WHERE key = ${idempotencyKey}
          AND created_at > NOW() - MAKE_INTERVAL(hours => ${IDEMPOTENCY_TTL_HOURS})
        LIMIT 1
      `
      if (cached.length > 0) {
        return NextResponse.json({ success: true, contact_id: cached[0].contact_id, cached: true });
      }
    }

    const today = new Date().toISOString().split('T')[0]

    // Upsert — if contact already exists, update + log activity
    const existing = await sql`SELECT id FROM contacts WHERE LOWER(email) = LOWER(${email}) LIMIT 1`

    let contactId: string
    let contactTypeResolved: string
    let sourceResolved: string

    if (existing.length > 0) {
      contactId = existing[0].id
      contactTypeResolved = contact_type || 'lead'
      sourceResolved = source === 'mailboxford' ? 'mailboxford' : (source || 'manual')
      await sql`UPDATE contacts SET last_activity_at = NOW(), updated_at = NOW() WHERE id = ${contactId}`
    } else {
      const workspace = workspace_id || 'Real Estate'
      contactTypeResolved = contact_type || 'lead'
      sourceResolved = source === 'mailboxford' ? 'mailboxford' : (source || 'manual')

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

    // Best-effort owner alert; only for genuinely new contacts
    if (existing.length === 0) {
      await notifySignup({
        kind: contactTypeResolved === 'lead' ? 'lead' : contactTypeResolved,
        email,
        name,
        details: { Company: company, Source: sourceResolved, Message: message },
      })
    }

    // Cache idempotency key to prevent duplicate processing on retry
    if (idempotencyKey) {
      await sql`
        INSERT INTO idempotency_cache (key, contact_id)
        VALUES (${idempotencyKey}, ${contactId})
        ON CONFLICT (key) DO NOTHING
      `
      // Clean up expired entries
      await sql`DELETE FROM idempotency_cache WHERE created_at < NOW() - MAKE_INTERVAL(hours => ${IDEMPOTENCY_TTL_HOURS})`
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
