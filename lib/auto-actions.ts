/**
 * Non-blocking post-activity side effects:
 * - extractTasksFromActivity: parses action items from notes/emails
 * - advanceStageFromActivity: moves a deal to the next board stage
 * - scoreContactIcp: scores a new contact against ICP criteria
 *
 * All functions are fire-and-forget safe — callers should .catch() errors.
 */

import { sql } from '@/lib/db'
import { activityTypeMayAdvance, nextStageForActivity } from './pipeline-stage'

const XAI_API_KEY = process.env.XAI_API_KEY

async function safeExecuteTool<T>(
  toolName: string,
  fn: () => Promise<T>,
  fallback: T
): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[auto-actions] ${toolName} failed: ${message}`)
    return fallback
  }
}

function parseLLMJson<T>(raw: string, fallback: T): T {
  try { return JSON.parse(raw) } catch { /* fall through */ }
  try {
    const repaired = raw
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/```json\n?([\s\S]*?)\n?```/, "$1")
    return JSON.parse(repaired)
  } catch {
    console.warn("[auto-actions] JSON parse failed, using fallback")
    return fallback
  }
}

// ── Task extraction ────────────────────────────────────────────────────────

export async function extractTasksFromActivity(
  activityId: string,
  contactId: string,
  description: string,
  workspace: string
): Promise<void> {
  if (!XAI_API_KEY) return
  if (description.length < 80) return

  await safeExecuteTool(
    'extractTasksFromActivity',
    async () => {
      const response = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
        body: JSON.stringify({
          model: 'grok-3-mini',
          messages: [
            {
              role: 'system',
              content: `Extract explicit and implicit action items from sales/consulting notes and emails.

Zero-hallucination rule: only extract tasks that are clearly stated or directly implied by the text. Do not invent tasks not present in the content.

Return JSON:
{
  "tasks": [
    { "description": "<action item>", "due_days": <number of days from today, use 3 if unclear> }
  ]
}

Return at most 5 tasks. If no action items are present, return { "tasks": [] }.`,
            },
            { role: 'user', content: description },
          ],
          max_tokens: 300,
          temperature: 0,
          response_format: { type: 'json_object' },
        }),
      })

      if (!response.ok) return

      const data = await response.json() as { choices: Array<{ message: { content: string } }> }
      const parsed = parseLLMJson<{ tasks: Array<{ description: string; due_days: number }> }>(
        data.choices[0]?.message?.content || '{"tasks":[]}',
        { tasks: [] }
      )

      if (!parsed.tasks?.length) return

      for (const task of parsed.tasks.slice(0, 5)) {
        if (!task.description?.trim()) continue
        const dueDays = Math.min(Math.max(1, task.due_days || 3), 30)
        await sql`
          INSERT INTO tasks (workspace, description, due_date, completed, linked_contact_id)
          VALUES (
            ${workspace},
            ${task.description.trim()},
            CURRENT_DATE + ${dueDays} * INTERVAL '1 day',
            false,
            ${contactId}
          )`
      }
    },
    undefined
  )
}

// ── Auto stage gating ──────────────────────────────────────────────────────

export async function advanceStageFromActivity(
  contactId: string,
  activityType: string
): Promise<void> {
  if (!activityTypeMayAdvance(activityType)) return

  const pipeline = await sql`
    SELECT id, stage FROM pipeline_items
    WHERE contact_id = ${contactId}
      AND stage NOT IN ('won', 'lost', 'closed', 'dead')
    ORDER BY updated_at DESC
    LIMIT 1`

  if (!pipeline.length) return

  const { id, stage } = pipeline[0] as { id: string; stage: string }

  // The email row is inserted before this runs, so the count includes it.
  // A lead advances only when this email is the first one stored.
  let emailCountIncludingCurrent: number | undefined
  if (activityType === 'email') {
    const counts = await sql`
      SELECT COUNT(*)::int AS count
      FROM activities
      WHERE contact_id = ${contactId}
        AND type = 'email'`
    emailCountIncludingCurrent = Number(
      (counts[0] as { count?: number | string } | undefined)?.count ?? 0
    )
  }

  const nextStage = nextStageForActivity(activityType, stage, { emailCountIncludingCurrent })
  if (!nextStage) return

  await sql`
    UPDATE pipeline_items
    SET stage = ${nextStage}, last_touch = CURRENT_DATE, updated_at = NOW()
    WHERE id = ${id}`
}

// ── ICP pre-score ──────────────────────────────────────────────────────────

export async function scoreContactIcp(contactId: string): Promise<void> {
  if (!XAI_API_KEY) return

  const contacts = await sql`
    SELECT name, email, company, title, workspace, contact_type, source, notes, metadata
    FROM contacts WHERE id = ${contactId}`

  if (!contacts.length) return
  const contact = contacts[0] as {
    name: string
    email: string
    company: string | null
    title: string | null
    workspace: string
    contact_type: string
    source: string | null
    notes: string | null
    metadata: unknown
  }

  const contextLines = [
    `Name: ${contact.name}`,
    contact.company ? `Company: ${contact.company}` : null,
    contact.title ? `Title: ${contact.title}` : null,
    `Workspace: ${contact.workspace}`,
    `Type: ${contact.contact_type}`,
    contact.source ? `Source: ${contact.source}` : null,
    contact.notes ? `Notes: ${contact.notes}` : null,
  ].filter(Boolean).join('\n')

  await safeExecuteTool(
    'scoreContactIcp',
    async () => {
      const response = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
        body: JSON.stringify({
          model: 'grok-3-mini',
          messages: [
            {
              role: 'system',
              content: `You score CRM contacts for a boutique consulting and product studio called Boxford Partners.

Workspaces: Real Estate (agents, brokers, buyers/sellers), Consulting (SMBs needing strategic help), Product (SaaS founders, operators), GravitasIndex (high-value network contacts).

Score the contact as one of:
- "opportunity": strong fit, clear problem or need, worth pursuing
- "reputation": valuable network contact, relationships > direct revenue
- "noise": low fit, unlikely to convert or add value
- "risk": potential negative signal (complaint, competition, bad actor)

Zero-hallucination rule: base your score only on the contact data provided. If insufficient data, score as "noise" with that rationale.

Return JSON: { "score": "<one of the four>", "rationale": "<one sentence>" }`,
            },
            { role: 'user', content: contextLines },
          ],
          max_tokens: 150,
          temperature: 0,
          response_format: { type: 'json_object' },
        }),
      })

      if (!response.ok) return

      const data = await response.json() as { choices: Array<{ message: { content: string } }> }
      const parsed = parseLLMJson<{ score: string; rationale: string }>(
        data.choices[0]?.message?.content || '{}',
        { score: '', rationale: '' }
      )

      const validScores = ['opportunity', 'noise', 'reputation', 'risk']
      if (!validScores.includes(parsed.score)) return

      await sql`
        UPDATE contacts
        SET gravitas_score = ${parsed.score},
            gravitas_rationale = ${parsed.rationale || null},
            gravitas_scored_at = NOW(),
            updated_at = NOW()
        WHERE id = ${contactId}`
    },
    undefined
  )
}
