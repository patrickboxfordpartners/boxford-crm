import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { SOURCING_TOWNS } from '@/lib/prospecting/sources/markets'
import { pickTownForToday, searchGoogle, toProspects, hostnameOf } from '@/lib/prospecting/sources/brightdata'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const QUERY_TEMPLATES = [
  (town: string, state: string) => `real estate agent ${town} ${state}`,
  (town: string, state: string) => `realtor ${town} ${state} homes for sale`,
]

const MAX_INSERTS_PER_RUN = 10

function intFromEnv(name: string, fallback: number): number {
  const n = parseInt(process.env[name] || '', 10)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Dormant until explicitly switched on and configured.
  if (process.env.PROSPECTING_SOURCE_ENABLED !== 'true') {
    return NextResponse.json({ ok: true, skipped: 'disabled' })
  }
  const apiKey = process.env.BRIGHTDATA_API_KEY
  const zone = process.env.BRIGHTDATA_SERP_ZONE
  if (!apiKey || !zone) {
    return NextResponse.json({ ok: true, skipped: 'BRIGHTDATA_API_KEY or BRIGHTDATA_SERP_ZONE not set' })
  }

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS prospecting_source_usage (
        month      TEXT PRIMARY KEY,
        requests   INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `

    const month = new Date().toISOString().slice(0, 7)
    const monthlyCap = intFromEnv('BRIGHTDATA_MONTHLY_REQUEST_CAP', 300)

    const usedRows = await sql`SELECT requests FROM prospecting_source_usage WHERE month = ${month}`
    const used = usedRows.length > 0 ? Number(usedRows[0].requests) : 0
    const budget = Math.min(QUERY_TEMPLATES.length, monthlyCap - used)

    if (budget <= 0) {
      return NextResponse.json({ ok: true, skipped: 'monthly request cap reached', month, used, monthlyCap })
    }

    // Reserve the requests before spending them so a failed run can never exceed the cap.
    await sql`
      INSERT INTO prospecting_source_usage (month, requests) VALUES (${month}, ${budget})
      ON CONFLICT (month) DO UPDATE
        SET requests = prospecting_source_usage.requests + ${budget}, updated_at = NOW()
    `

    const town = pickTownForToday(SOURCING_TOWNS)
    const found = new Map<string, ReturnType<typeof toProspects>[number]>()
    let unrecognizedResponses = 0

    for (const template of QUERY_TEMPLATES.slice(0, budget)) {
      const query = template(town.town, town.state)
      const { results, recognized } = await searchGoogle(query, { apiKey, zone })
      if (!recognized) unrecognizedResponses++
      for (const p of toProspects(results, town, query)) {
        if (!found.has(p.websiteUrl)) found.set(p.websiteUrl, p)
      }
    }

    let inserted = 0
    let alreadyKnown = 0

    for (const p of found.values()) {
      if (inserted >= MAX_INSERTS_PER_RUN) break

      // website_url is unique, but older rows may be stored in a different URL form.
      const host = hostnameOf(p.websiteUrl) as string
      const existing = await sql`SELECT id FROM prospect_watchlist WHERE website_url ILIKE ${'%' + host + '%'} LIMIT 1`
      if (existing.length > 0) {
        alreadyKnown++
        continue
      }

      const metadata = {
        sourced_by: 'brightdata',
        market: p.market,
        query: p.query,
        sourced_at: new Date().toISOString(),
      }

      const rows = await sql`
        INSERT INTO prospect_watchlist (company_name, website_url, industry, location, source, tags, metadata)
        VALUES (${p.companyName}, ${p.websiteUrl}, 'Real Estate', ${p.location}, 'brightdata',
                ${['agent', p.market]}, ${JSON.stringify(metadata)})
        ON CONFLICT (website_url) DO NOTHING
        RETURNING id
      `
      if (rows.length > 0) inserted++
      else alreadyKnown++
    }

    return NextResponse.json({
      ok: true,
      town: `${town.town}, ${town.state}`,
      market: town.market,
      requestsSpent: budget,
      monthlyUsed: used + budget,
      monthlyCap,
      candidates: found.size,
      inserted,
      alreadyKnown,
      // Non-zero means Bright Data's response shape differed from what the parser expects.
      unrecognizedResponses,
    })
  } catch (error) {
    console.error('[cron/prospecting-source] error:', error)
    return NextResponse.json({ error: 'Prospect sourcing failed' }, { status: 500 })
  }
}
