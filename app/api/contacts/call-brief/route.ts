import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const XAI_API_KEY = process.env.XAI_API_KEY

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!XAI_API_KEY) return NextResponse.json({ error: 'XAI_API_KEY not configured' }, { status: 500 })

  try {
    const { contactId } = await request.json()
    if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

    // Fetch contact + activities + pipeline items + proposals
    const [contacts, activities, pipelineItems, proposals] = await Promise.all([
      sql`SELECT * FROM contacts WHERE id = ${contactId}`,
      sql`SELECT type, description, date FROM activities WHERE contact_id = ${contactId} ORDER BY date DESC LIMIT 20`,
      sql`SELECT stage, deal_name, deal_value, probability, next_action, close_date FROM pipeline_items WHERE contact_id = ${contactId} ORDER BY updated_at DESC`,
      sql`SELECT company_name, status, selected_tier_name, deposit_amount_cents, first_viewed_at, brief FROM proposals WHERE contact_id = ${contactId} ORDER BY created_at DESC LIMIT 3`,
    ])

    if (contacts.length === 0) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })

    const contact = contacts[0]

    // Optionally fetch website data if URL available
    let websiteSnippet = ''
    if (contact.metadata?.website || contact.metadata?.companyUrl) {
      const url = contact.metadata.website || contact.metadata.companyUrl
      try {
        const res = await fetch(url as string, {
          signal: AbortSignal.timeout(5000),
          headers: { 'User-Agent': 'Mozilla/5.0' },
        })
        const html = await res.text()
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i)
        const descMatch = html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i)
        websiteSnippet = `Website title: ${titleMatch?.[1] || 'N/A'}\nWebsite description: ${descMatch?.[1] || 'N/A'}`
      } catch { /* silent */ }
    }

    const prompt = `Generate a 1-page pre-call brief for a sales/consulting call.

CONTACT:
- Name: ${contact.name}
- Company: ${contact.company || 'Unknown'}
- Title: ${contact.title || 'Unknown'}
- Workspace: ${contact.workspace}
- Type: ${contact.contact_type}
- Source: ${contact.source || 'Unknown'}
- Gravitas: ${contact.gravitas_score || 'Not scored'}
- Next Action: ${contact.next_action || 'None set'}
${websiteSnippet ? '\n' + websiteSnippet : ''}

PIPELINE STATUS:
${pipelineItems.length > 0 ? pipelineItems.map((p: any) => `- ${p.deal_name || 'Deal'}: ${p.stage} | $${p.deal_value?.toLocaleString() || 0} | ${p.probability || 0}% probability | Next: ${p.next_action || 'TBD'}`).join('\n') : 'No pipeline items'}

RECENT PROPOSALS:
${proposals.length > 0 ? proposals.map((p: any) => `- ${p.company_name}: ${p.status}${p.selected_tier_name ? ' — selected ' + p.selected_tier_name : ''}${p.first_viewed_at ? ' (viewed ' + new Date(p.first_viewed_at).toLocaleDateString() + ')' : ''}\n  Brief: ${p.brief || 'N/A'}`).join('\n') : 'No proposals'}

RECENT ACTIVITY (last 20):
${activities.length > 0 ? activities.map((a: any) => `[${a.date}] ${a.type}: ${a.description}`).join('\n') : 'No activity recorded'}

Generate a concise pre-call brief. Return JSON:
{
  "who_they_are": "2-3 sentence profile: company, role, what they do, why they matter",
  "where_we_stand": "Current status of the relationship/deal in 2-3 sentences",
  "what_they_care_about": ["up to 4 key things based on notes/proposals/signals"],
  "talking_points": ["3-5 specific talking points to raise on this call"],
  "likely_objections": ["2-3 objections to prepare for with suggested responses"],
  "goal_for_this_call": "The single most important outcome to achieve on this call",
  "next_action_after_call": "Recommended next step regardless of call outcome"
}`

    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
      body: JSON.stringify({
        model: 'grok-3-latest',
        messages: [
          { role: 'system', content: 'You are a senior sales coach and consulting advisor. Return only valid JSON.' },
          { role: 'user', content: prompt },
        ],
        max_tokens: 1000,
        temperature: 0.3,
        response_format: { type: 'json_object' },
      }),
    })

    if (!response.ok) throw new Error(`Grok API error: ${response.status}`)
    const data = await response.json()
    const brief = JSON.parse(data.choices[0]?.message?.content || '{}')

    // Store as activity
    const briefText = [
      `WHO THEY ARE: ${brief.who_they_are || ''}`,
      `WHERE WE STAND: ${brief.where_we_stand || ''}`,
      `GOAL: ${brief.goal_for_this_call || ''}`,
    ].join('\n')

    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, 'note', ${'[Call Brief] ' + briefText.slice(0, 500)}, CURRENT_DATE)`
    await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${contactId}`

    return NextResponse.json({ brief, contact_name: contact.name, company: contact.company })
  } catch (error) {
    console.error('POST /api/contacts/call-brief error:', error)
    return NextResponse.json({ error: 'Failed to generate call brief' }, { status: 500 })
  }
}
