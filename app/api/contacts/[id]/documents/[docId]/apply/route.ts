import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import type { DocumentInsight } from '@/lib/document-extractor'

export const dynamic = 'force-dynamic'

interface ApplyBody {
  insight: DocumentInsight
  approved: {
    contact_fields: boolean
    tasks: number[]
    activities: number[]
    contracts: number[]
    pipeline: boolean
  }
}

const ALLOWED_CONTACT_FIELDS = new Set(['name', 'email', 'phone', 'company', 'title', 'notes', 'next_action', 'website'])

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id: contactId } = await params
  const { insight, approved } = await req.json() as ApplyBody

  const applied = { contact_fields: 0, tasks: 0, activities: 0, contracts: 0, pipeline: false }

  // Apply contact field updates
  if (approved.contact_fields && insight.contact_fields.length > 0) {
    for (const f of insight.contact_fields) {
      if (!ALLOWED_CONTACT_FIELDS.has(f.field)) continue
      if (f.field === 'name') {
        await sql`UPDATE contacts SET name = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'email') {
        await sql`UPDATE contacts SET email = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'phone') {
        await sql`UPDATE contacts SET phone = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'company') {
        await sql`UPDATE contacts SET company = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'title') {
        await sql`UPDATE contacts SET title = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'notes') {
        await sql`UPDATE contacts SET notes = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'next_action') {
        await sql`UPDATE contacts SET next_action = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      } else if (f.field === 'website') {
        await sql`UPDATE contacts SET website = ${f.proposed}, updated_at = NOW() WHERE id = ${contactId}`
      }
      applied.contact_fields++
    }
    await sql`UPDATE contacts SET last_activity_at = NOW() WHERE id = ${contactId}`
  }

  // Create selected tasks
  for (const idx of approved.tasks) {
    const task = insight.tasks[idx]
    if (!task) continue
    const dueDate = new Date(Date.now() + task.due_days * 86400 * 1000).toISOString().split('T')[0]
    await sql`
      INSERT INTO tasks (workspace, description, due_date, priority, linked_contact_id)
      SELECT workspace, ${task.description}, ${dueDate}, ${task.priority}, ${contactId}
      FROM contacts WHERE id = ${contactId}
    `
    applied.tasks++
  }

  // Log selected activities
  for (const idx of approved.activities) {
    const activity = insight.activities[idx]
    if (!activity) continue
    await sql`
      INSERT INTO activities (contact_id, type, description, date)
      VALUES (${contactId}, ${activity.type}, ${activity.description}, CURRENT_DATE)
    `
    applied.activities++
  }

  // Create selected contracts
  for (const idx of approved.contracts) {
    const contract = insight.contracts[idx]
    if (!contract) continue
    await sql`
      INSERT INTO contracts (contact_id, title, status, value_cents, notes)
      VALUES (${contactId}, ${contract.title}, 'sent', ${contract.value_cents}, ${contract.notes})
    `
    applied.contracts++
  }

  // Create/update pipeline item
  if (approved.pipeline && insight.pipeline) {
    const p = insight.pipeline
    const existing = await sql`SELECT id FROM pipeline_items WHERE contact_id = ${contactId} AND stage NOT IN ('closed', 'lost') LIMIT 1`
    if (existing.length > 0) {
      await sql`
        UPDATE pipeline_items SET
          stage = ${p.stage}, deal_name = ${p.deal_name},
          deal_value = ${p.deal_value}, next_action = ${p.next_action},
          last_touch = CURRENT_DATE, updated_at = NOW()
        WHERE id = ${existing[0].id as string}
      `
    } else {
      const contactRow = await sql`SELECT workspace FROM contacts WHERE id = ${contactId} LIMIT 1`
      const workspace = (contactRow[0]?.workspace as string) ?? 'Consulting'
      await sql`
        INSERT INTO pipeline_items (contact_id, workspace, stage, deal_name, deal_value, next_action, last_touch)
        VALUES (${contactId}, ${workspace}, ${p.stage}, ${p.deal_name}, ${p.deal_value}, ${p.next_action}, CURRENT_DATE)
      `
    }
    applied.pipeline = true
  }

  return NextResponse.json({ applied })
}
