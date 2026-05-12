import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { detectAllSignals } from '@/lib/prospecting/signals'
import { calculateProspectScore } from '@/lib/prospecting/scoring'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const prospects = await sql`
      SELECT id, company_name, website_url, location, monitor_signals, metadata
      FROM prospect_watchlist
      WHERE status = 'active'
        AND (metadata->>'last_signal_check_at' IS NULL
             OR (metadata->>'last_signal_check_at')::timestamptz < NOW() - INTERVAL '24 hours')
      ORDER BY prospect_score DESC
      LIMIT 10
    `

    let signalsFound = 0

    for (const prospect of prospects) {
      const monitorTypes = prospect.monitor_signals || ['job_posting', 'news', 'ad_spend', 'bad_reviews']
      const signals = await detectAllSignals(
        prospect.company_name,
        prospect.website_url,
        prospect.location || undefined,
        monitorTypes
      )

      for (const signal of signals) {
        const existing = await sql`
          SELECT id FROM signal_events
          WHERE prospect_id = ${prospect.id}
            AND signal_type = ${signal.signalType}
            AND title = ${signal.title}
            AND created_at > NOW() - INTERVAL '7 days'
        `
        if (existing.length > 0) continue

        await sql`
          INSERT INTO signal_events (prospect_id, signal_type, title, detail, source_url, relevance_score, raw_data)
          VALUES (${prospect.id}, ${signal.signalType}, ${signal.title}, ${signal.detail}, ${signal.sourceUrl}, ${signal.relevanceScore}, ${JSON.stringify(signal.rawData)})
        `
        signalsFound++
      }

      const allSignals = await sql`
        SELECT relevance_score, created_at FROM signal_events WHERE prospect_id = ${prospect.id}
      `
      const { score, rationale } = calculateProspectScore(
        prospect.audit_score,
        allSignals.map(s => ({ relevanceScore: s.relevance_score, createdAt: s.created_at }))
      )

      const updatedMetadata = { ...(prospect.metadata || {}), last_signal_check_at: new Date().toISOString() }
      await sql`
        UPDATE prospect_watchlist
        SET prospect_score = ${score}, score_rationale = ${rationale}, metadata = ${JSON.stringify(updatedMetadata)}, updated_at = NOW()
        WHERE id = ${prospect.id}
      `
    }

    return NextResponse.json({ ok: true, checked: prospects.length, signalsFound })
  } catch (error) {
    console.error('[cron/prospecting-signals] error:', error)
    return NextResponse.json({ error: 'Signal detection failed' }, { status: 500 })
  }
}
