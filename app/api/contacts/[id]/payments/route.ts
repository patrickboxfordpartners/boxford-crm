import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const payments = await sql`
    SELECT id, stripe_id, type, status, amount_cents, currency, description, stripe_created_at
    FROM stripe_payments
    WHERE contact_id = ${id}
    ORDER BY stripe_created_at DESC
    LIMIT 100
  ` as Array<{
    id: string
    stripe_id: string
    type: string
    status: string
    amount_cents: number
    currency: string
    description: string | null
    stripe_created_at: string
  }>

  const subscriptions = await sql`
    SELECT id, stripe_id, status, amount_cents, currency, interval, current_period_start, current_period_end
    FROM stripe_subscriptions
    WHERE contact_id = ${id}
  ` as Array<{
    id: string
    stripe_id: string
    status: string
    amount_cents: number
    currency: string
    interval: string
    current_period_start: string
    current_period_end: string
  }>

  return NextResponse.json({ payments, subscriptions })
}
