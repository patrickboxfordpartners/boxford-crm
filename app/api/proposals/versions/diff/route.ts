import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { compareVersions } from '@/lib/proposal-diff'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { proposalId, versionA, versionB } = await request.json()

    if (!proposalId || !versionA || !versionB) {
      return NextResponse.json({ error: 'proposalId, versionA, and versionB are required' }, { status: 400 })
    }

    async function fetchVersionData(versionId: string): Promise<Record<string, unknown> | null> {
      if (versionId === 'current') {
        const rows = await sql`SELECT proposal_data FROM proposals WHERE id = ${proposalId}`
        if (rows.length === 0) return null
        return typeof rows[0].proposal_data === 'string' ? JSON.parse(rows[0].proposal_data) : rows[0].proposal_data
      }

      const rows = await sql`SELECT proposal_data FROM proposal_versions WHERE id = ${versionId} AND proposal_id = ${proposalId}`
      if (rows.length === 0) return null
      return typeof rows[0].proposal_data === 'string' ? JSON.parse(rows[0].proposal_data) : rows[0].proposal_data
    }

    const [dataA, dataB] = await Promise.all([
      fetchVersionData(versionA),
      fetchVersionData(versionB),
    ])

    if (!dataA || !dataB) {
      return NextResponse.json({ error: 'One or both versions not found' }, { status: 404 })
    }

    const result = await compareVersions(dataA, dataB)
    return NextResponse.json(result)
  } catch (error) {
    console.error('POST /api/proposals/versions/diff error:', error)
    return NextResponse.json({ error: 'Diff comparison failed' }, { status: 500 })
  }
}
