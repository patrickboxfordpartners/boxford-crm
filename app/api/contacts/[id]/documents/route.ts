import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const MAX_BYTES = 10 * 1024 * 1024 // 10MB in base64 is ~13.3MB string, check decoded size

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const rows = await sql`
    SELECT id, contact_id, file_name, file_type, file_size_bytes, uploaded_at
    FROM contact_documents
    WHERE contact_id = ${id}
    ORDER BY uploaded_at DESC
  `
  return NextResponse.json({ documents: rows })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json() as {
    file_name: string
    file_type: string
    file_size_bytes: number
    content_base64: string
  }

  const { file_name, file_type, file_size_bytes, content_base64 } = body

  if (!file_name || !content_base64) {
    return NextResponse.json({ error: 'file_name and content_base64 required' }, { status: 400 })
  }

  if (file_size_bytes > MAX_BYTES) {
    return NextResponse.json({ error: 'File exceeds 10MB limit' }, { status: 413 })
  }

  if (content_base64.length > MAX_BYTES * 1.34) {
    return NextResponse.json({ error: 'Encoded content exceeds limit' }, { status: 413 })
  }

  const rows = await sql`
    INSERT INTO contact_documents (contact_id, file_name, file_type, file_size_bytes, content_base64)
    VALUES (${id}, ${file_name}, ${file_type ?? null}, ${file_size_bytes ?? null}, ${content_base64})
    RETURNING id, contact_id, file_name, file_type, file_size_bytes, uploaded_at
  `

  await sql`
    INSERT INTO activities (contact_id, type, description, date)
    VALUES (${id}, 'system', ${`Document uploaded: ${file_name}`}, CURRENT_DATE)
  `

  return NextResponse.json({ document: rows[0] })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const docId = new URL(req.url).searchParams.get('doc_id')
  if (!docId) return NextResponse.json({ error: 'doc_id required' }, { status: 400 })

  await sql`
    DELETE FROM contact_documents
    WHERE id = ${docId} AND contact_id = ${id}
  `

  return NextResponse.json({ success: true })
}
