import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { serverError } from '@/lib/api-errors'
import { normalizeContactInput, type ContactInput } from '@/lib/contacts/normalize'
import { MAX_IMPORT_ROWS, type ImportResult } from '@/lib/contacts/import-types'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let rows: ContactInput[]
  try {
    const body = await request.json()
    rows = body?.rows
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: 'No rows provided' }, { status: 400 })
  }

  const result: ImportResult = { imported: 0, duplicates: 0, skipped: 0, total: rows.length, errors: [] }
  const seenEmails = new Set<string>()

  try {
    for (const [index, row] of rows.slice(0, MAX_IMPORT_ROWS).entries()) {
      const rowLabel = `Row ${index + 1}`

      let contact
      try {
        // CSV rows default to Consulting / import, matching the UI help text.
        contact = normalizeContactInput(row ?? {}, { workspace: 'Consulting', source: 'import' })
      } catch (e) {
        result.skipped++
        result.errors.push(`${rowLabel}: ${e instanceof Error ? e.message : String(e)}`)
        continue
      }

      if (seenEmails.has(contact.email)) {
        result.duplicates++
        result.errors.push(`${rowLabel} (${contact.email}): duplicate email within the file`)
        continue
      }
      seenEmails.add(contact.email)

      try {
        // The contacts table has no unique index on email, so ON CONFLICT (email)
        // cannot be used. Dedupe explicitly and count only rows actually inserted.
        const inserted = await sql`
          INSERT INTO contacts (
            name, email, phone, company, title,
            workspace, contact_type, status, source,
            tags, notes, metadata,
            next_action, next_action_date, last_activity_at
          )
          SELECT
            ${contact.name}, ${contact.email}, ${contact.phone}, ${contact.company}, ${contact.title},
            ${contact.workspace}, ${contact.contactType}, ${contact.status}, ${contact.source},
            ${contact.tags}::text[], ${contact.notes}, ${JSON.stringify(contact.metadata)}::jsonb,
            ${contact.nextAction}, ${contact.nextActionDate}::date, NOW()
          WHERE NOT EXISTS (
            SELECT 1 FROM contacts WHERE LOWER(email) = ${contact.email}
          )
          RETURNING id`

        if (inserted.length > 0) {
          result.imported++
        } else {
          result.duplicates++
        }
      } catch (e) {
        result.skipped++
        result.errors.push(`${rowLabel} (${contact.email}): ${e instanceof Error ? e.message : String(e)}`)
      }
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      result.skipped += rows.length - MAX_IMPORT_ROWS
      result.errors.push(`Only the first ${MAX_IMPORT_ROWS} rows were processed`)
    }

    return NextResponse.json({ ...result, errors: result.errors.slice(0, 25) })
  } catch (error) {
    return serverError('Import failed', error)
  }
}
