import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { scoreContactIcp } from '@/lib/auto-actions'
import { verifySecret } from '@/lib/auth-helpers'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

interface IntakePayload {
  name: string
  email: string
  company?: string
  phone?: string
  title?: string
  message?: string
  workspace: string
  contact_type?: string
  source: string
  tags?: string[]
  revenue?: string
  challenge?: string
}

function validateKey(request: NextRequest): boolean {
  const key = request.headers.get('x-integration-key')
  return verifySecret(key, process.env.INTEGRATION_API_KEY)
}

function pushToSdr(payload: IntakePayload): void {
  const baseUrl = process.env.AGGRESSIVE_SDR_API_URL
  const intakeKey = process.env.AGGRESSIVE_SDR_INTAKE_KEY
  if (!baseUrl || !intakeKey) return

  fetch(`${baseUrl}/api/conversations/intake`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-intake-key': intakeKey,
    },
    body: JSON.stringify({
      name: payload.name,
      email: payload.email,
      company: payload.company ?? null,
      challenge: payload.challenge ?? null,
      revenue: payload.revenue ?? null,
      source: payload.source,
    }),
  }).catch((err) => {
    console.error('[intake] aggressive-sdr push failed:', err)
  })
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(request)
  const rl = checkRateLimit(`intake:${ip}`, { limit: 20, windowMs: 60_000 })
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  if (!validateKey(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: IntakePayload
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const name = body.name?.trim()
  const email = body.email?.trim().toLowerCase()
  const workspace = body.workspace?.trim()
  const source = body.source?.trim()

  if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 })
  if (!email) return NextResponse.json({ error: 'email is required' }, { status: 400 })
  if (!workspace) return NextResponse.json({ error: 'workspace is required' }, { status: 400 })
  if (!source) return NextResponse.json({ error: 'source is required' }, { status: 400 })

  const metadata: Record<string, string> = {}
  if (body.revenue) metadata.revenue = body.revenue
  if (body.challenge) metadata.challenge = body.challenge

  try {
    const result = await sql`
      INSERT INTO contacts (
        name, email, phone, company, title,
        workspace, contact_type, status, source,
        tags, notes, metadata, last_activity_at
      ) VALUES (
        ${name},
        ${email},
        ${body.phone ?? null},
        ${body.company ?? null},
        ${body.title ?? null},
        ${workspace},
        ${body.contact_type ?? 'lead'},
        'active',
        ${source},
        ${body.tags ?? []},
        ${body.message ?? null},
        ${Object.keys(metadata).length > 0 ? metadata : {}},
        NOW()
      )
      RETURNING id
    `

    const contactId = (result[0] as { id: string }).id

    scoreContactIcp(contactId).catch(() => {})
    pushToSdr(body)

    return NextResponse.json({ contact_id: contactId, message: 'ok' }, { status: 201 })
  } catch (error) {
    console.error('[intake] POST /api/intake error:', error)
    return NextResponse.json({ error: 'Failed to create contact' }, { status: 500 })
  }
}
