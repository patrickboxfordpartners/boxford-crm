import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const proposalId = new URL(request.url).searchParams.get('proposal_id')
  if (!proposalId) return NextResponse.json({ error: 'proposal_id required' }, { status: 400 })

  try {
    const versions = await sql`
      SELECT id, version_number, saved_at
      FROM proposal_versions
      WHERE proposal_id = ${proposalId}
      ORDER BY version_number DESC`
    return NextResponse.json({ versions })
  } catch (error) {
    console.error('GET /api/proposals/versions error:', error)
    return NextResponse.json({ error: 'Failed to fetch versions' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Restore a version — swap it back into the proposal
  try {
    const { proposal_id, version_id } = await request.json()
    if (!proposal_id || !version_id) return NextResponse.json({ error: 'proposal_id and version_id required' }, { status: 400 })

    const version = await sql`SELECT proposal_data FROM proposal_versions WHERE id = ${version_id} AND proposal_id = ${proposal_id}`
    if (version.length === 0) return NextResponse.json({ error: 'Version not found' }, { status: 404 })

    // Snapshot current before restoring
    const current = await sql`SELECT proposal_data FROM proposals WHERE id = ${proposal_id}`
    if (current.length > 0 && current[0].proposal_data) {
      const lastVersion = await sql`SELECT COALESCE(MAX(version_number), 0) AS v FROM proposal_versions WHERE proposal_id = ${proposal_id}`
      await sql`
        INSERT INTO proposal_versions (proposal_id, version_number, proposal_data)
        VALUES (${proposal_id}, ${(lastVersion[0]?.v || 0) + 1}, ${JSON.stringify(current[0].proposal_data)})`
    }

    await sql`UPDATE proposals SET proposal_data = ${JSON.stringify(version[0].proposal_data)}, updated_at = NOW() WHERE id = ${proposal_id}`
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('POST /api/proposals/versions error:', error)
    return NextResponse.json({ error: 'Failed to restore version' }, { status: 500 })
  }
}
