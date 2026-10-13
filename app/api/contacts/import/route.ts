import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

interface ImportRow {
  name: string
  email: string
  phone?: string
  company?: string
  title?: string
  workspace?: string
  contact_type?: string
  source?: string
  tags?: string
  notes?: string
  next_action?: string
  next_action_date?: string
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { rows }: { rows: ImportRow[] } = await request.json()
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: 'No rows provided' }, { status: 400 })
    }

    const VALID_WORKSPACES = ['Real Estate', 'Consulting', 'Product', 'GravitasIndex']
    const VALID_TYPES = ['lead', 'client', 'partner', 'vendor', 'other']
    const VALID_SOURCES = ['website', 'referral', 'manual', 'mailboxford', 'import', 'other']

    let imported = 0
    let skipped = 0
    const errors: string[] = []

    for (const row of rows.slice(0, 500)) {
      if (!row.name?.trim() || !row.email?.trim()) {
        skipped++
        continue
      }

      const workspace = VALID_WORKSPACES.includes(row.workspace || '') ? row.workspace : 'Consulting'
      const contactType = VALID_TYPES.includes(row.contact_type || '') ? row.contact_type : 'lead'
      const source = VALID_SOURCES.includes(row.source || '') ? row.source : 'import'
      const tags = row.tags ? row.tags.split(';').map(t => t.trim()).filter(Boolean) : []

      try {
        // Requires uq_contacts_email (migrations/016_contacts_email_unique.sql).
        // DO NOTHING returns no RETURNING row, so duplicates are not counted as imported.
        const inserted = await sql`
          INSERT INTO contacts (name, email, phone, company, title, workspace, contact_type, status, source, tags, notes, next_action, next_action_date, last_activity_at)
          VALUES (
            ${row.name.trim()}, ${row.email.trim().toLowerCase()},
            ${row.phone?.trim() || null}, ${row.company?.trim() || null}, ${row.title?.trim() || null},
            ${workspace}, ${contactType}, 'active', ${source},
            ${tags}, ${row.notes?.trim() || null},
            ${row.next_action?.trim() || null}, ${row.next_action_date || null},
            NOW()
          )
          ON CONFLICT (email) DO NOTHING
          RETURNING id`
        if (inserted.length > 0) {
          imported++
        } else {
          skipped++
        }
      } catch (e: any) {
        errors.push(`${row.email}: ${e.message}`)
        skipped++
      }
    }

    return NextResponse.json({ imported, skipped, errors: errors.slice(0, 10) })
  } catch (error) {
    console.error('POST /api/contacts/import error:', error)
    return NextResponse.json({ error: 'Import failed' }, { status: 500 })
  }
}
