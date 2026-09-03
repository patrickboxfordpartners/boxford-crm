/**
 * Centralized environment-variable access.
 *
 * Values are read lazily (at call time, not module-load time) so that importing
 * a module which happens to reference a secret never crashes the process — this
 * keeps `next build` and unrelated routes working even when a given integration
 * is not configured. Use `requireEnv` for values a code path genuinely needs,
 * and `optionalEnv` for integrations that should degrade gracefully.
 */

export function requireEnv(name: string, hint?: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}${hint ? ` — ${hint}` : ''}`
    )
  }
  return value
}

export function optionalEnv(name: string): string | undefined {
  return process.env[name] || undefined
}

export function hasEnv(name: string): boolean {
  return Boolean(process.env[name])
}
