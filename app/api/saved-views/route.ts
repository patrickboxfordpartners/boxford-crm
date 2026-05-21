import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const entityType = new URL(request.url).searchParams.get('entity_type')
  if (!entityType) return NextResponse.json({ error: 'entity_type required' }, { status: 400 })

  try {
    const views = await sql`
      SELECT *
      FROM saved_views
      WHERE entity_type = ${entityType}
        AND (is_public = true OR created_by = ${userId})
      ORDER BY created_at DESC`
    return NextResponse.json({ views })
  } catch (error) {
    console.error('GET /api/saved-views error:', error)
    return NextResponse.json({ error: 'Failed to fetch saved views' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await request.json()
    const { name, entity_type, filters, columns, sort_by, sort_dir, is_public } = body
    if (!name || !entity_type) {
      return NextResponse.json({ error: 'name and entity_type required' }, { status: 400 })
    }
    const result = await sql`
      INSERT INTO saved_views (name, entity_type, filters, columns, sort_by, sort_dir, is_public, created_by)
      VALUES (
        ${name},
        ${entity_type},
        ${filters ?? {}},
        ${columns ?? []},
        ${sort_by ?? null},
        ${sort_dir ?? 'desc'},
        ${is_public ?? false},
        ${userId}
      )
      RETURNING *`
    return NextResponse.json({ view: result[0] })
  } catch (error) {
    console.error('POST /api/saved-views error:', error)
    return NextResponse.json({ error: 'Failed to create saved view' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  try {
    const result = await sql`
      DELETE FROM saved_views
      WHERE id = ${id} AND created_by = ${userId}
      RETURNING id`
    if (!result.length) {
      return NextResponse.json({ error: 'Not found or not authorized' }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE /api/saved-views error:', error)
    return NextResponse.json({ error: 'Failed to delete saved view' }, { status: 500 })
  }
}
