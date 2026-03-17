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
// Inbound endpoint for home-harmony site forms, AVM submissions, Fin AI conversations.
// Secured with INTEGRATION_API_KEY.
export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.INTEGRATION_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const b = await request.json()
    const { name, email, phone, source, contact_type, message,
      address, listing_id, timeline, budget_min, budget_max,
      pre_approval_status, needs_to_sell_first, preferred_towns } = b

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
      const result = await sql`
        INSERT INTO contacts (
          name, email, phone, contact_type, status, source,
          timeline, budget_min, budget_max, pre_approval_status,
          needs_to_sell_first, preferred_towns,
          property_address, listing_id,
          next_action, next_action_date, last_activity_at
        ) VALUES (
          ${name}, ${email}, ${phone||null},
          ${contact_type || deriveContactType(source)},
          'active', ${formatSource(source)},
          ${timeline||null}, ${budget_min||null}, ${budget_max||null},
          ${pre_approval_status||null}, ${needs_to_sell_first||false},
          ${preferred_towns||[]},
          ${address||null}, ${listing_id||null},
          ${buildNextAction(source)},
          ${nextActionDate(source)}, NOW()
        ) RETURNING id`
      contactId = result[0].id
    }

    // Log activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, ${activityType(source)}, ${buildActivityDescription(source, b)}, ${today})`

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

function deriveContactType(source: string): string {
  if (source === 'valuation') return 'seller'
  if (source === 'buy') return 'buyer'
  return 'inquiry'
}

function formatSource(source: string): string {
  const map: Record<string, string> = {
    website: 'website',
    valuation: 'valuation',
    fin_ai: 'fin_ai',
    buy: 'website',
    sell: 'valuation',
    listing: 'website',
  }
  return map[source] || 'website'
}

function activityType(source: string): string {
  if (source === 'valuation' || source === 'sell') return 'valuation'
  return 'note'
}

function buildNextAction(source: string): string {
  if (source === 'valuation' || source === 'sell') return 'Follow up with detailed valuation analysis'
  if (source === 'buy') return 'Schedule buyer consultation'
  if (source === 'fin_ai') return 'Review Fin AI conversation and follow up'
  return 'Follow up on inquiry'
}

function nextActionDate(source: string): string {
  const days = source === 'fin_ai' ? 1 : 2
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function buildActivityDescription(source: string, data: any): string {
  if (source === 'valuation' || source === 'sell') {
    return `Home valuation request — ${data.address || 'address not provided'}`
  }
  if (source === 'fin_ai') {
    return `Fin AI conversation — ${data.message || 'No summary provided'}`
  }
  if (source === 'listing') {
    return `Listing inquiry — ${data.listing_id || 'listing not specified'}${data.message ? ': ' + data.message : ''}`
  }
  return `Website inquiry${data.message ? ': ' + data.message : ''}`
}
