import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const rows = await sql`
      SELECT r.*,
        referrer.name AS referrer_name, referrer.email AS referrer_email,
        referred.name AS referred_name, referred.email AS referred_email,
        referred.workspace AS referred_workspace
      FROM referrals r
      JOIN contacts referrer ON referrer.id = r.referrer_id
      JOIN contacts referred ON referred.id = r.referred_id
      ORDER BY r.created_at DESC`

    // Leaderboard: referrers sorted by closed deal value
    const leaderboard = await sql`
      SELECT
        c.id, c.name, c.email,
        COUNT(r.id) AS total_referrals,
        COUNT(r.id) FILTER (WHERE r.status = 'closed') AS closed_referrals,
        COALESCE(SUM(r.deal_value) FILTER (WHERE r.status = 'closed'), 0) AS total_closed_value,
        COALESCE(SUM(r.reward_amount) FILTER (WHERE r.reward_paid_at IS NOT NULL), 0) AS total_rewards_paid
      FROM contacts c
      JOIN referrals r ON r.referrer_id = c.id
      GROUP BY c.id, c.name, c.email
      ORDER BY total_closed_value DESC
      LIMIT 20`

    return NextResponse.json({ referrals: rows, leaderboard })
  } catch (error) {
    console.error('GET /api/referrals error:', error)
    return NextResponse.json({ error: 'Failed to fetch referrals' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { referrer_id, referred_id, deal_value, notes } = await request.json()
    if (!referrer_id || !referred_id) {
      return NextResponse.json({ error: 'referrer_id and referred_id required' }, { status: 400 })
    }

    const result = await sql`
      INSERT INTO referrals (referrer_id, referred_id, deal_value, notes)
      VALUES (${referrer_id}, ${referred_id}, ${deal_value || null}, ${notes || null})
      ON CONFLICT (referrer_id, referred_id) DO NOTHING
      RETURNING *`

    // Update referred contact's source
    await sql`UPDATE contacts SET source = 'referral', referred_by_id = ${referrer_id} WHERE id = ${referred_id}`

    return NextResponse.json({ referral: result[0] || null })
  } catch (error) {
    console.error('POST /api/referrals error:', error)
    return NextResponse.json({ error: 'Failed to create referral' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  try {
    const body = await request.json()
    await sql`
      UPDATE referrals SET
        status = COALESCE(${body.status ?? null}, status),
        deal_value = COALESCE(${body.deal_value ?? null}, deal_value),
        reward_amount = COALESCE(${body.reward_amount ?? null}, reward_amount),
        reward_paid_at = COALESCE(${body.reward_paid_at ?? null}, reward_paid_at),
        updated_at = NOW()
      WHERE id = ${id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('PATCH /api/referrals error:', error)
    return NextResponse.json({ error: 'Failed to update referral' }, { status: 500 })
  }
}
