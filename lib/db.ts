import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { parseDatabaseUrl } from '@/lib/db-config'

type Sql = NeonQueryFunction<false, false>

let cached: Sql | undefined

/**
 * Return the cached Neon query function, initializing it from DATABASE_URL on
 * first use. Later calls reuse it even if the environment variable changes.
 * URL validation and Neon initialization errors propagate without caching a result.
 */
function getSql(): Sql {
  if (cached) {
    return cached
  }

  // Validates and normalizes the value (trims quotes / `psql ` prefixes) so a
  // sloppy paste into the Vercel dashboard still connects.
  const { url } = parseDatabaseUrl(process.env.DATABASE_URL)

  cached = neon(url)
  return cached
}

// Lazy so Next.js can import this module while collecting page data at build
// time without requiring DATABASE_URL. Runtime queries still need it set.
export const sql: Sql = new Proxy(function sqlProxy() {} as unknown as Sql, {
  apply(_target, _thisArg, argArray) {
    return Reflect.apply(getSql() as unknown as (...args: unknown[]) => unknown, undefined, argArray)
  },
  get(_target, prop, receiver) {
    const client = getSql()
    const value = Reflect.get(client as object, prop, receiver)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
