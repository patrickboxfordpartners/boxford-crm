/**
 * Pure helpers for reading and validating DATABASE_URL.
 *
 * Kept free of the Neon import so they can be unit-tested and reused by the
 * health endpoint without opening a connection.
 */

export interface DatabaseUrlInfo {
  url: string
  host: string
  database: string
  user: string
}

/**
 * Normalize a connection string copied from a dashboard. People regularly
 * paste the `psql '...'` snippet, or a value wrapped in quotes or with a
 * trailing newline; none of those are accepted by neon().
 */
export function sanitizeDatabaseUrl(raw: string | undefined | null): string {
  if (!raw) return ''
  let url = raw.trim()
  url = url.replace(/^psql\s+/i, '').trim()
  url = url.replace(/^["']+|["']+$/g, '').trim()
  return url
}

/** Parse and validate a Postgres URL. Throws with an actionable message. */
export function parseDatabaseUrl(raw: string | undefined | null): DatabaseUrlInfo {
  const url = sanitizeDatabaseUrl(raw)
  if (!url) {
    throw new Error(
      'DATABASE_URL environment variable is not set. Add the Neon connection string ' +
      '(postgresql://user:password@host/dbname?sslmode=require) to the Vercel project ' +
      'environment variables for this environment and redeploy.'
    )
  }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('DATABASE_URL is not a valid URL. Expected postgresql://user:password@host/dbname?sslmode=require')
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error(`DATABASE_URL must start with postgresql:// (got ${parsed.protocol}//)`)
  }
  if (!parsed.username || !parsed.hostname || !parsed.pathname || parsed.pathname === '/') {
    throw new Error('DATABASE_URL is missing the user, host, or database name. Expected postgresql://user:password@host/dbname?sslmode=require')
  }

  return {
    url,
    host: parsed.hostname,
    database: decodeURIComponent(parsed.pathname.slice(1)),
    user: decodeURIComponent(parsed.username),
  }
}

/** Strip credentials from anything that looks like a connection string. */
export function redactConnectionStrings(text: string): string {
  return text.replace(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^/\s?#]+@/gi, '$1***@')
}

/** A safe, human-readable message for an error raised by the database layer. */
export function describeDbError(error: unknown): string {
  if (error instanceof Error) {
    const parts = [error.message]
    const source = (error as { sourceError?: unknown }).sourceError
    if (source instanceof Error && source.message && !error.message.includes(source.message)) {
      parts.push(source.message)
    }
    return redactConnectionStrings(parts.join(': '))
  }
  return redactConnectionStrings(String(error))
}
