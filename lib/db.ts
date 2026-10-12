import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

type Sql = NeonQueryFunction<false, false>

let cached: Sql | undefined

function getSql(): Sql {
  if (cached) {
    return cached
  }

  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not set')
  }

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
