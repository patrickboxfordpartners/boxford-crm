import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
}

export async function GET(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const rows = await sql`SELECT * FROM prospect_watchlist WHERE id = ${id}`
  if (rows.length === 0) return NextResponse.json({ error: 'Prospect not found' }, { status: 404 })

  const signals = await sql`
    SELECT * FROM signal_events WHERE prospect_id = ${id} ORDER BY created_at DESC LIMIT 20
  `

  const outreach = await sql`
    SELECT * FROM outreach_queue WHERE prospect_id = ${id} ORDER BY created_at DESC LIMIT 10
  `

  return NextResponse.json({ prospect: rows[0], signals, outreach })
}

export async function PATCH(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await request.json()

  const result = await sql`
    UPDATE prospect_watchlist
    SET company_name = COALESCE(${body.companyName ?? null}, company_name),
        website_url = COALESCE(${body.websiteUrl ?? null}, website_url),
        industry = COALESCE(${body.industry ?? null}, industry),
        location = COALESCE(${body.location ?? null}, location),
        contact_name = COALESCE(${body.contactName ?? null}, contact_name),
        contact_email = COALESCE(${body.contactEmail ?? null}, contact_email),
        contact_title = COALESCE(${body.contactTitle ?? null}, contact_title),
        status = COALESCE(${body.status ?? null}, status),
        notes = COALESCE(${body.notes ?? null}, notes),
        tags = COALESCE(${body.tags ?? null}, tags),
        updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `

  if (result.length === 0) return NextResponse.json({ error: 'Prospect not found' }, { status: 404 })
  return NextResponse.json({ prospect: result[0] })
}

export async function DELETE(request: NextRequest, { params }: Props) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await sql`DELETE FROM prospect_watchlist WHERE id = ${id}`
  return NextResponse.json({ success: true })
}
