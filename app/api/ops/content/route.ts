import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { fetchContentDrafts, updateDraftStatus } from '@/lib/ops/sources/content'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status') || undefined
  const limit = Math.min(Number(searchParams.get('limit') || 20), 50)

  const result = await fetchContentDrafts(status, limit)

  if (result.status === 'error') {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }

  return NextResponse.json({ drafts: result.data })
}

export async function PATCH(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { id, status } = body as { id: string; status: string }

  if (!id || !status) {
    return NextResponse.json({ error: 'id and status are required' }, { status: 400 })
  }

  if (!['approved', 'rejected', 'published'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  }

  const result = await updateDraftStatus(id, status as 'approved' | 'rejected' | 'published')

  if (result.status === 'error') {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }

  return NextResponse.json({ draft: result.data })
}
