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
    let duplicates = 0
    const errors: string[] = []

    const batch = rows.slice(0, 500)
    const candidateEmails = Array.from(new Set(
      batch
        .map(row => (typeof row.email === 'string' ? row.email.trim().toLowerCase() : ''))
        .filter(Boolean)
    ))

    // contacts.email has no UNIQUE constraint, so ON CONFLICT (email) is not
    // usable here. Dedupe explicitly, case-insensitively, like the rest of the app.
    const existing = new Set<string>()
    if (candidateEmails.length > 0) {
      const found = await sql`
        SELECT LOWER(email) AS email FROM contacts
        WHERE LOWER(email) = ANY(${candidateEmails})` as { email: string }[]
      for (const r of found) existing.add(r.email)
    }

    for (const row of batch) {
      const name = typeof row.name === 'string' ? row.name.trim() : ''
      const email = typeof row.email === 'string' ? row.email.trim().toLowerCase() : ''
      if (!name || !email) {
        skipped++
        continue
      }

      if (existing.has(email)) {
        duplicates++
        continue
      }

      const workspace = VALID_WORKSPACES.includes(row.workspace || '') ? row.workspace : 'Consulting'
      const contactType = VALID_TYPES.includes(row.contact_type || '') ? row.contact_type : 'lead'
      const source = VALID_SOURCES.includes(row.source || '') ? row.source : 'import'
      const tags = row.tags ? row.tags.split(';').map(t => t.trim()).filter(Boolean) : []
      const nextActionDate = row.next_action_date?.trim() || null

      try {
        await sql`
          INSERT INTO contacts (name, email, phone, company, title, workspace, contact_type, status, source, tags, notes, next_action, next_action_date, last_activity_at)
          VALUES (
            ${name}, ${email},
            ${row.phone?.trim() || null}, ${row.company?.trim() || null}, ${row.title?.trim() || null},
            ${workspace}, ${contactType}, 'active', ${source},
            ${tags}, ${row.notes?.trim() || null},
            ${row.next_action?.trim() || null}, ${nextActionDate},
            NOW()
          )`
        existing.add(email)
        imported++
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e)
        errors.push(`${email}: ${message}`)
        skipped++
      }
    }

    return NextResponse.json({ imported, skipped, duplicates, errors: errors.slice(0, 10) })
  } catch (error) {
    console.error('POST /api/contacts/import error:', error)
    return NextResponse.json({ error: 'Import failed' }, { status: 500 })
  }
}
