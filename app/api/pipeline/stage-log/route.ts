import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const pipelineItemId = new URL(request.url).searchParams.get('pipeline_item_id')
  if (!pipelineItemId) return NextResponse.json({ error: 'pipeline_item_id required' }, { status: 400 })

  try {
    const entries = await sql`
      SELECT *
      FROM pipeline_stage_log
      WHERE pipeline_item_id = ${pipelineItemId}
      ORDER BY changed_at DESC`
    return NextResponse.json({ entries })
  } catch (error) {
    console.error('GET /api/pipeline/stage-log error:', error)
    return NextResponse.json({ error: 'Failed to fetch stage log' }, { status: 500 })
  }
}
