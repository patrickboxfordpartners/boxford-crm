import Anthropic from '@anthropic-ai/sdk'
import { requireEnv } from './env'

let client: Anthropic | null = null

/**
 * Lazily construct (and memoize) the Anthropic client. The SDK throws when it
 * cannot resolve an API key, so construction is deferred to first use to keep
 * `next build` and unrelated routes working when `ANTHROPIC_API_KEY` is absent.
 */
export function getAnthropic(): Anthropic {
  if (!client) {
    client = new Anthropic({
      apiKey: requireEnv('ANTHROPIC_API_KEY', 'required for Claude AI features'),
    })
  }
  return client
}

/**
 * Proxy that forwards access to the lazily-created Anthropic client.
 */
export const anthropic: Anthropic = new Proxy({} as Anthropic, {
  get(_target, prop, receiver) {
    return Reflect.get(getAnthropic() as object, prop, receiver)
  },
})
