import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { deepSiteAudit } from '@/lib/site-audit'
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
      SELECT pw.id, pw.website_url, pw.audit_score
      FROM prospect_watchlist pw
      WHERE pw.status = 'active'
        AND (pw.last_audit_at IS NULL OR pw.last_audit_at < NOW() - INTERVAL '30 days')
      ORDER BY
        (SELECT COUNT(*) FROM signal_events se WHERE se.prospect_id = pw.id AND se.processed = false) DESC,
        pw.created_at ASC
      LIMIT 2
    `

    let audited = 0

    for (const prospect of prospects) {
      try {
        const analysis = await deepSiteAudit(prospect.website_url)

        const { screenshot, renderedHtml, ...auditDataWithoutLargeFields } = analysis

        await sql`
          UPDATE prospect_watchlist
          SET last_audit_at = NOW(),
              audit_score = ${analysis.scores.overall},
              audit_data = ${JSON.stringify(auditDataWithoutLargeFields)},
              screenshot_b64 = ${screenshot || null},
              updated_at = NOW()
          WHERE id = ${prospect.id}
        `

        const signals = await sql`
          SELECT relevance_score, created_at FROM signal_events WHERE prospect_id = ${prospect.id}
        `
        const { score, rationale } = calculateProspectScore(
          analysis.scores.overall,
          signals.map(s => ({ relevanceScore: s.relevance_score, createdAt: s.created_at }))
        )

        await sql`
          UPDATE prospect_watchlist SET prospect_score = ${score}, score_rationale = ${rationale} WHERE id = ${prospect.id}
        `

        audited++
      } catch (err) {
        console.error(`[cron/prospecting-audit] Failed to audit ${prospect.website_url}:`, err)
      }
    }

    return NextResponse.json({ ok: true, audited })
  } catch (error) {
    console.error('[cron/prospecting-audit] error:', error)
    return NextResponse.json({ error: 'Audit cron failed' }, { status: 500 })
  }
}
