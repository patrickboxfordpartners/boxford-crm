import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { verifySecret } from '@/lib/auth-helpers'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const adminSecret = process.env.ADMIN_SECRET
  if (!adminSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { secret } = await request.json()
    if (!verifySecret(secret, adminSecret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const results: string[] = []

    // Create proposals table
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS proposals (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          pipeline_item_id UUID REFERENCES pipeline_items(id) ON DELETE SET NULL,
          contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
          company_name TEXT NOT NULL,
          contact_name TEXT NOT NULL,
          contact_email TEXT,
          company_url TEXT,
          brief TEXT,
          status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'viewed', 'accepted', 'declined')),
          proposal_data JSONB NOT NULL DEFAULT '{}',
          analysis_data JSONB DEFAULT '{}',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      results.push('✅ proposals table created')
    } catch (e: any) {
      if (e.code === '42P07') results.push('⚠️  proposals table already exists')
      else throw e
    }

    // Create indexes
    try {
      await sql`CREATE INDEX IF NOT EXISTS idx_proposals_contact ON proposals(contact_id)`
      await sql`CREATE INDEX IF NOT EXISTS idx_proposals_pipeline ON proposals(pipeline_item_id)`
      await sql`CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status)`
      results.push('✅ proposals indexes created')
    } catch (e: any) {
      results.push(`⚠️  indexes: ${e.message}`)
    }

    // Create proposal_versions table
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS proposal_versions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          proposal_id UUID REFERENCES proposals(id) ON DELETE CASCADE,
          version_number INTEGER NOT NULL,
          proposal_data JSONB NOT NULL,
          saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      results.push('✅ proposal_versions table created')
    } catch (e: any) {
      if (e.code === '42P07') results.push('⚠️  proposal_versions table already exists')
      else throw e
    }

    // Create sequences table
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS sequences (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          proposal_id UUID REFERENCES proposals(id) ON DELETE CASCADE,
          contact_email TEXT NOT NULL,
          contact_name TEXT NOT NULL,
          company_name TEXT NOT NULL,
          step INTEGER NOT NULL,
          scheduled_at TIMESTAMPTZ NOT NULL,
          sent_at TIMESTAMPTZ
        )
      `
      results.push('✅ sequences table created')
    } catch (e: any) {
      if (e.code === '42P07') results.push('⚠️  sequences table already exists')
      else throw e
    }

    // Add tracking columns to proposals if missing
    try {
      await sql`ALTER TABLE proposals ADD COLUMN IF NOT EXISTS first_viewed_at TIMESTAMPTZ`
      await sql`ALTER TABLE proposals ADD COLUMN IF NOT EXISTS deposit_amount_cents INTEGER`
      await sql`ALTER TABLE proposals ADD COLUMN IF NOT EXISTS selected_tier_name TEXT`
      results.push('✅ proposals tracking columns added')
    } catch (e: any) {
      results.push(`⚠️  tracking columns: ${e.message}`)
    }

    // Create portal_interactions table
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS portal_interactions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
          interaction_type TEXT NOT NULL,
          metadata JSONB DEFAULT '{}',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      results.push('✅ portal_interactions table created')
    } catch (e: any) {
      if (e.code === '42P07') results.push('⚠️  portal_interactions table already exists')
      else throw e
    }

    // Create referrals table
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS referrals (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          referrer_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
          referred_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
          deal_value INTEGER,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'qualified', 'closed', 'paid')),
          reward_amount INTEGER,
          reward_paid_at TIMESTAMPTZ,
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(referrer_id, referred_id)
        )
      `
      await sql`CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id)`
      await sql`CREATE INDEX IF NOT EXISTS idx_referrals_referred ON referrals(referred_id)`
      results.push('✅ referrals table created')
    } catch (e: any) {
      if (e.code === '42P07') results.push('⚠️  referrals table already exists')
      else throw e
    }

    return NextResponse.json({
      success: true,
      message: 'Migrations completed',
      results
    })
  } catch (error: any) {
    console.error('Migration error:', error)
    return NextResponse.json({
      error: error.message,
      code: error.code
    }, { status: 500 })
  }
}
