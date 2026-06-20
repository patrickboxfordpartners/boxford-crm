import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { extractDocumentInsight } from '@/lib/document-extractor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id: contactId, docId } = await params

  // Fetch document
  const docs = await sql`
    SELECT file_name, file_type, content_base64
    FROM contact_documents
    WHERE id = ${docId} AND contact_id = ${contactId}
    LIMIT 1
  ` as Array<{ file_name: string; file_type: string | null; content_base64: string }>

  if (docs.length === 0) {
    return NextResponse.json({ error: 'Document not found' }, { status: 404 })
  }

  const doc = docs[0]

  if (!doc.file_type?.includes('pdf') && !doc.file_name.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json({ error: 'Only PDF documents can be analyzed' }, { status: 422 })
  }

  // Fetch contact context for better extraction
  const contacts = await sql`
    SELECT name, email, phone, company, title, notes, workspace, contact_type, next_action
    FROM contacts WHERE id = ${contactId} LIMIT 1
  ` as Array<Record<string, unknown>>

  const contact = contacts[0] ?? {}
  const contactContext = [
    `Name: ${contact.name ?? 'Unknown'}`,
    contact.company ? `Company: ${contact.company}` : null,
    contact.email ? `Email: ${contact.email}` : null,
    contact.workspace ? `Workspace: ${contact.workspace}` : null,
    contact.contact_type ? `Type: ${contact.contact_type}` : null,
    contact.notes ? `Notes: ${contact.notes}` : null,
  ].filter(Boolean).join('\n')

  const insight = await extractDocumentInsight(
    doc.content_base64,
    contactContext,
    doc.file_name
  )

  return NextResponse.json({ insight })
}
