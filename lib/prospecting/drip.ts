import { describeError, redactSecrets } from './errors.ts'

export type DripResult = { ok: true } | { ok: false; reason: string }

/**
 * Enrolls a recipient in the drip-engine follow-up sequence and reports exactly why it did not work.
 *
 * The reason names the problem (a blank setting, an invalid URL, the HTTP status and message the drip
 * engine answered with, or a network error) so a failure can be diagnosed from the logs. It never
 * includes the API key or the full response body.
 */
export async function enrollInDrip(params: {
  baseUrl: string | undefined
  apiKey: string | undefined
  body: unknown
  fetchImpl?: typeof fetch
  timeoutMs?: number
}): Promise<DripResult> {
  const baseUrl = params.baseUrl?.trim().replace(/\/+$/, '')
  const apiKey = params.apiKey?.trim()

  if (!baseUrl || !apiKey) {
    const missing = [!baseUrl && 'DRIP_ENGINE_URL', !apiKey && 'DRIP_ENGINE_API_KEY'].filter(Boolean)
    return { ok: false, reason: `not configured: ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} missing or blank` }
  }

  let url: URL
  try {
    url = new URL(`${baseUrl}/api/drip/enqueue`)
  } catch {
    return { ok: false, reason: 'DRIP_ENGINE_URL is not a valid URL (it should look like https://drip-engine.vercel.app)' }
  }

  try {
    const res = await (params.fetchImpl ?? fetch)(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(params.body),
      signal: AbortSignal.timeout(params.timeoutMs ?? 8000),
    })
    if (res.ok) return { ok: true }

    // Keep only the drip engine's short error message, never the whole body, and never the key.
    let detail = ''
    try {
      const json = (await res.json()) as { error?: unknown }
      if (typeof json.error === 'string') detail = redactSecrets(json.error.slice(0, 200), [apiKey])
    } catch {
      // Not JSON; the status alone is enough.
    }
    return { ok: false, reason: `${url.host} answered HTTP ${res.status}${detail ? `: ${detail}` : ''}` }
  } catch (error) {
    // Include the underlying cause (DNS, refused connection, timeout), not just "fetch failed".
    return { ok: false, reason: `request to ${url.host} failed: ${describeError(error, [apiKey])}` }
  }
}
