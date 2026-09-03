import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

let client: NeonQueryFunction<false, false> | null = null

function getClient(): NeonQueryFunction<false, false> {
  if (!client) {
    const url = process.env.DATABASE_URL
    if (!url) {
      throw new Error('DATABASE_URL environment variable is not set')
    }
    client = neon(url)
  }
  return client
}

/**
 * Lazily-initialized Neon SQL client.
 *
 * Exposed as a Proxy so the existing `sql\`...\`` tagged-template and
 * `sql.query(...)` / `sql.transaction(...)` call sites keep working, while the
 * underlying connection (and the `DATABASE_URL` requirement) is deferred until a
 * query actually runs. This prevents module import — and therefore `next build`
 * page-data collection — from failing when the database is not configured.
 */
export const sql: NeonQueryFunction<false, false> = new Proxy(
  function () {} as unknown as NeonQueryFunction<false, false>,
  {
    apply(_target, _thisArg, args: unknown[]) {
      return (getClient() as unknown as (...a: unknown[]) => unknown)(...args)
    },
    get(_target, prop, receiver) {
      return Reflect.get(getClient() as object, prop, receiver)
    },
  }
)
