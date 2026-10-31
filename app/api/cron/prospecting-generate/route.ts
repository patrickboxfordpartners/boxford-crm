import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { generateWithClaude } from '@/lib/claude'
import { COLD_EMAIL_SYSTEM_PROMPT, buildColdEmailUserPrompt } from '@/lib/prospecting/prompts'
import { ensureSuppressionTable } from '@/lib/prospecting/suppression'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // The query below reads email_suppressions, so make sure it exists.
    await ensureSuppressionTable()

    const prospects = await sql`
      SELECT pw.*,
        se.id as signal_id, se.signal_type, se.title as signal_title, se.detail as signal_detail
      FROM prospect_watchlist pw
      INNER JOIN signal_events se ON se.prospect_id = pw.id AND se.processed = false
      WHERE pw.status = 'active'
        AND pw.audit_score IS NOT NULL
        AND pw.contact_email IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM email_suppressions es WHERE es.email = lower(trim(pw.contact_email))
        )
        AND NOT EXISTS (
          SELECT 1 FROM outreach_queue oq
          WHERE oq.prospect_id = pw.id AND oq.status IN ('pending', 'approved', 'edited')
        )
      ORDER BY pw.prospect_score DESC
      LIMIT 3
    `

    let generated = 0

    for (const prospect of prospects) {
      try {
        const auditData = typeof prospect.audit_data === 'string'
          ? JSON.parse(prospect.audit_data)
          : prospect.audit_data || {}

        const topIssues = (auditData.issues || [])
          .filter((i: { severity: string }) => i.severity === 'critical' || i.severity === 'warning')
          .slice(0, 3)

        const techStack = auditData.techStack || ['Unknown']

        const missingCritical: string[] = []
        if (auditData.analytics?.length === 0) missingCritical.push('No analytics')
        if (!auditData.mobile?.hasViewport) missingCritical.push('Not mobile-friendly')
        if (!auditData.seo?.hasDescription) missingCritical.push('No meta description')
        if (!auditData.content?.hasCTA) missingCritical.push('No call-to-action')

        const userPrompt = buildColdEmailUserPrompt({
          companyName: prospect.company_name,
          websiteUrl: prospect.website_url,
          contactName: prospect.contact_name || 'there',
          contactTitle: prospect.contact_title,
          industry: prospect.industry,
          location: prospect.location,
          signalType: prospect.signal_type,
          signalTitle: prospect.signal_title,
          signalDetail: prospect.signal_detail || '',
          auditScore: prospect.audit_score,
          topIssues,
          techStack,
          missingCritical,
        })

        const result = await generateWithClaude(COLD_EMAIL_SYSTEM_PROMPT, userPrompt, {
          project: 'boxford-crm',
          feature: 'prospecting-outreach',
          maxTokens: 1024,
          temperature: 0.8,
        })

        const email = result as { subject: string; body_html: string; body_text: string; personalization_hook: string }

        await sql`
          INSERT INTO outreach_queue (prospect_id, signal_event_id, to_email, to_name, subject, html_body, text_body, trigger_summary, audit_summary, has_audit_pdf)
          VALUES (
            ${prospect.id},
            ${prospect.signal_id},
            ${prospect.contact_email},
            ${prospect.contact_name || null},
            ${email.subject},
            ${email.body_html},
            ${email.body_text || null},
            ${`${prospect.signal_type}: ${prospect.signal_title}`},
            ${`Score ${prospect.audit_score}/100 — ${topIssues[0]?.detail || 'Multiple issues found'}`},
            false
          )
        `

        await sql`
          UPDATE signal_events SET processed = true, processed_at = NOW() WHERE id = ${prospect.signal_id}
        `

        generated++
      } catch (err) {
        console.error(`[cron/prospecting-generate] Failed for ${prospect.company_name}:`, err)
      }
    }

    return NextResponse.json({ ok: true, generated })
  } catch (error) {
    console.error('[cron/prospecting-generate] error:', error)
    return NextResponse.json({ error: 'Generation failed' }, { status: 500 })
  }
}
