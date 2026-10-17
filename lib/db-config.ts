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

/**
 * Normalize and validate a postgres:// or postgresql:// URL with a user, host,
 * and database path. Returns the normalized URL (including any password),
 * hostname without the port, and percent-decoded database and user names.
 *
 * Throws Error for an empty or malformed URL, an unsupported protocol, or a
 * missing user, host, or database path. Invalid percent encoding in the
 * database or user name propagates as URIError.
 */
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

/**
 * Replace passwords in matching postgres:// and postgresql:// URLs with ***.
 * Usernames, URL suffixes, and text outside matches are preserved.
 */
export function redactConnectionStrings(text: string): string {
  return text.replace(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^/\s?#]+@/gi, '$1***@')
}

/**
 * Return an error's message, appending a nonempty sourceError message if it is
 * an Error and its message is not already included. Other values are converted
 * to strings; conversion errors propagate. Passwords in matching Postgres URLs
 * are redacted, while usernames and other text remain visible.
 */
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
