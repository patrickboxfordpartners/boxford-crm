import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { verifySecret } from '@/lib/auth-helpers'

export const dynamic = 'force-dynamic'

// Receives qualified leads from aggressive-sdr pipeline.
// When the SDR qualifies a lead, it POSTs here to create a contact + pipeline item
// in the Consulting workspace.
//
// Payload:
// {
//   name, email, phone?, company?, title?, company_url?,
//   qualification_score, qualification_summary, intent_signals,
//   recommended_approach, draft_outreach
// }

export async function POST(request: NextRequest) {
  const apiKey = request.headers.get('x-api-key')
  if (!verifySecret(apiKey, process.env.INTEGRATION_API_KEY)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await request.json()
    const {
      name, email, phone, company, title, company_url,
      qualification_score, qualification_summary, intent_signals,
      recommended_approach, draft_outreach,
      deal_value, source_campaign,
    } = body

    if (!name || !email) return NextResponse.json({ error: 'name and email required' }, { status: 400 })

    const normalizedEmail = email.toLowerCase().trim()

    // Upsert contact (don't create duplicates)
    let contact: any
    const existing = await sql`SELECT id FROM contacts WHERE LOWER(email) = ${normalizedEmail} LIMIT 1`

    if (existing.length > 0) {
      contact = existing[0]
      // Update with SDR enrichment data
      await sql`
        UPDATE contacts SET
          phone = COALESCE(${phone || null}, phone),
          company = COALESCE(${company || null}, company),
          title = COALESCE(${title || null}, title),
          website = COALESCE(${company_url || null}, website),
          gravitas_score = 'opportunity',
          gravitas_rationale = ${qualification_summary || null},
          gravitas_signals = ${JSON.stringify({ qualification_score, intent_signals, source_campaign })},
          gravitas_scored_at = NOW(),
          last_activity_at = NOW(),
          updated_at = NOW()
        WHERE id = ${contact.id}`
    } else {
      const result = await sql`
        INSERT INTO contacts (
          name, email, phone, company, title, website,
          workspace, contact_type, status, source,
          gravitas_score, gravitas_rationale, gravitas_signals, gravitas_scored_at,
          metadata, last_activity_at
        ) VALUES (
          ${name}, ${normalizedEmail}, ${phone || null}, ${company || null}, ${title || null}, ${company_url || null},
          'Consulting', 'lead', 'active', 'other',
          'opportunity',
          ${qualification_summary || null},
          ${JSON.stringify({ qualification_score, intent_signals, source_campaign })},
          NOW(),
          ${JSON.stringify({ company_url: company_url || null, sdr_qualified: true })},
          NOW()
        ) RETURNING id`
      contact = result[0]
    }

    // Create pipeline item in Consulting workspace if not already there
    const existingPipeline = await sql`
      SELECT id FROM pipeline_items WHERE contact_id = ${contact.id} AND workspace = 'Consulting' LIMIT 1`

    let pipelineItem: any = null
    if (existingPipeline.length === 0) {
      const result = await sql`
        INSERT INTO pipeline_items (contact_id, workspace, stage, deal_name, deal_value, probability, next_action)
        VALUES (
          ${contact.id}, 'Consulting', 'lead',
          ${company ? `${company} — ${name}` : name},
          ${deal_value || null},
          20,
          ${recommended_approach || 'Review SDR qualification and reach out'}
        ) RETURNING id`
      pipelineItem = result[0]
    }

    // Log SDR qualification as activity
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (
        ${contact.id}, 'system',
        ${'[SDR] Qualified by aggressive-sdr pipeline.\nScore: ' + (qualification_score || 'N/A') + '\nSummary: ' + (qualification_summary || 'N/A') + (draft_outreach ? '\n\nDraft outreach:\n' + draft_outreach : '')},
        CURRENT_DATE
      )`

    // Create inbox item for review
    await sql`
      INSERT INTO inbox_items (workspace, from_name, from_email, subject, preview, classification, recommended_action, date, signals, rationale, contact_id)
      VALUES (
        'Consulting',
        ${name}, ${normalizedEmail},
        ${'SDR Qualified: ' + (company || name)},
        ${qualification_summary ? qualification_summary.slice(0, 200) : 'New qualified lead from SDR pipeline'},
        'opportunity',
        ${recommended_approach || 'Review qualification and initiate outreach'},
        CURRENT_DATE,
        ${JSON.stringify({ qualification_score, intent_signals, source_campaign, draft_outreach })},
        ${qualification_summary || null},
        ${contact.id}
      )`

    return NextResponse.json({
      success: true,
      contact_id: contact.id,
      pipeline_item_id: pipelineItem?.id || null,
      action: existingPipeline.length > 0 ? 'updated_existing' : 'created_new',
    })
  } catch (error) {
    console.error('POST /api/webhooks/sdr error:', error)
    return NextResponse.json({ error: 'Failed to process SDR lead' }, { status: 500 })
  }
}

// GET returns the webhook spec for aggressive-sdr to configure
export async function GET() {
  return NextResponse.json({
    description: 'Receives qualified leads from aggressive-sdr pipeline',
    auth: 'x-api-key header with INTEGRATION_API_KEY',
    endpoint: '/api/webhooks/sdr',
    method: 'POST',
    payload: {
      required: ['name', 'email'],
      optional: ['phone', 'company', 'title', 'company_url', 'qualification_score', 'qualification_summary', 'intent_signals', 'recommended_approach', 'draft_outreach', 'deal_value', 'source_campaign'],
    },
    behavior: 'Upserts contact in Consulting workspace, creates pipeline item at lead stage, logs activity, creates inbox item for review',
  })
}
