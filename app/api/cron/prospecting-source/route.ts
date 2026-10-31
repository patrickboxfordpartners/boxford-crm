import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { describeError } from '@/lib/prospecting/errors'
import { SOURCING_TOWNS } from '@/lib/prospecting/sources/markets'
import {
  hostMatchPattern,
  hostnameOf,
  pickTownForToday,
  searchGoogle,
  toProspects,
} from '@/lib/prospecting/sources/brightdata'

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

/**
 * Atomically reserve all `wanted` requests against the monthly cap. The cap check and the
 * increment are a single statement, so overlapping invocations cannot both pass it.
 */
async function reserveRequests(month: string, wanted: number, cap: number): Promise<{ reserved: number; total: number }> {
  const rows = await sql`
    INSERT INTO prospecting_source_usage (month, requests)
    SELECT ${month}, ${wanted} WHERE ${wanted} <= ${cap}
    ON CONFLICT (month) DO UPDATE
      SET requests = prospecting_source_usage.requests + ${wanted}, updated_at = NOW()
      WHERE prospecting_source_usage.requests + ${wanted} <= ${cap}
    RETURNING requests
  `
  return rows.length > 0
    ? { reserved: wanted, total: Number(rows[0].requests) }
    : { reserved: 0, total: 0 }
}

async function releaseRequests(month: string, count: number): Promise<void> {
  if (count <= 0) return
  await sql`
    UPDATE prospecting_source_usage
    SET requests = GREATEST(requests - ${count}, 0), updated_at = NOW()
    WHERE month = ${month}
  `
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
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

    const { reserved, total } = await reserveRequests(month, QUERY_TEMPLATES.length, monthlyCap)
    if (reserved === 0) {
      return NextResponse.json({ ok: true, skipped: 'monthly request cap reached', month, monthlyCap })
    }

    const town = pickTownForToday(SOURCING_TOWNS)
    const queries = QUERY_TEMPLATES.slice(0, reserved).map(t => t(town.town, town.state))

    // Parallel, so total time is one request rather than the sum, and one failure keeps the other's results.
    const outcomes = await Promise.allSettled(queries.map(q => searchGoogle(q, { apiKey, zone })))

    const succeeded = outcomes.filter(o => o.status === 'fulfilled').length
    const failedSearches = outcomes.length - succeeded

    // Why each failed search failed (HTTP status and Bright Data's message, or the network cause).
    // Redacted, so it is safe to log and to return to the caller.
    const errors = outcomes.flatMap(o => (o.status === 'rejected' ? [describeError(o.reason, [apiKey])] : []))

    // Only successful requests count against the cap; Bright Data bills successful requests.
    await releaseRequests(month, reserved - succeeded)
    const monthlyUsed = total - (reserved - succeeded)

    if (succeeded === 0) {
      console.error('[cron/prospecting-source] all searches failed:', errors)
      return NextResponse.json({ error: 'All Bright Data searches failed', failedSearches, errors, month, monthlyUsed }, { status: 502 })
    }

    const found = new Map<string, ReturnType<typeof toProspects>[number]>()
    let unrecognizedResponses = 0

    outcomes.forEach((outcome, i) => {
      if (outcome.status === 'rejected') {
        console.error('[cron/prospecting-source] search failed:', describeError(outcome.reason, [apiKey]))
        return
      }
      if (!outcome.value.recognized) unrecognizedResponses++
      for (const p of toProspects(outcome.value.results, town, queries[i])) {
        if (!found.has(p.websiteUrl)) found.set(p.websiteUrl, p)
      }
    })

    let inserted = 0
    let alreadyKnown = 0

    for (const p of found.values()) {
      if (inserted >= MAX_INSERTS_PER_RUN) break

      // website_url is unique, but older rows may be stored in a different URL form.
      const host = hostnameOf(p.websiteUrl) as string
      const existing = await sql`SELECT id FROM prospect_watchlist WHERE website_url ~* ${hostMatchPattern(host)} LIMIT 1`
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
      requestsSpent: succeeded,
      failedSearches,
      ...(errors.length > 0 ? { errors } : {}),
      monthlyUsed,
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
