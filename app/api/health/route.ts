import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { sql } from '@/lib/db'
import { describeDbError, parseDatabaseUrl } from '@/lib/db-config'

export const dynamic = 'force-dynamic'

/**
 * GET /api/health — signed-in diagnostics for the production deployment.
 *
 * Reports database configuration, host, name, username, and contacts count,
 * plus deployment metadata and the check time. Queries contacts only when
 * DATABASE_URL validates.
 *
 * Returns 401 without a session, 200 when configured and reachable, or 503
 * otherwise. Configuration and query errors become response error details;
 * passwords in matching Postgres URLs are redacted, while usernames remain
 * visible. Errors from authentication propagate.
 */
export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const database: {
    configured: boolean
    host: string | null
    name: string | null
    user: string | null
    reachable: boolean
    contacts: number | null
    error: string | null
  } = { configured: false, host: null, name: null, user: null, reachable: false, contacts: null, error: null }

  try {
    const info = parseDatabaseUrl(process.env.DATABASE_URL)
    database.configured = true
    database.host = info.host
    database.name = info.database
    database.user = info.user
  } catch (error) {
    database.error = describeDbError(error)
  }

  if (database.configured) {
    try {
      const rows = await sql`SELECT count(*)::int AS n FROM contacts`
      database.reachable = true
      database.contacts = (rows[0] as { n: number }).n
    } catch (error) {
      database.error = describeDbError(error)
    }
  }

  const ok = database.configured && database.reachable
  return NextResponse.json(
    {
      ok,
      database,
      deployment: {
        env: process.env.VERCEL_ENV ?? null,
        commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
        region: process.env.VERCEL_REGION ?? null,
      },
      checkedAt: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  )
}
