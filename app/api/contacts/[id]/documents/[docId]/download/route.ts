import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id, docId } = await params

  const rows = await sql`
    SELECT file_name, file_type, content_base64
    FROM contact_documents
    WHERE id = ${docId} AND contact_id = ${id}
    LIMIT 1
  `

  if (rows.length === 0) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const { file_name, file_type, content_base64 } = rows[0] as {
    file_name: string
    file_type: string | null
    content_base64: string
  }

  const buffer = Buffer.from(content_base64 as string, 'base64')
  const mime = file_type || 'application/octet-stream'

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': mime,
      'Content-Disposition': `attachment; filename="${file_name}"`,
      'Content-Length': String(buffer.length),
    },
  })
}
