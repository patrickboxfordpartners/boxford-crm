export function resolveSdrTarget(env: {
  url?: string | null
  key?: string | null
}): { url: string; key: string | null } {
  const url = env.url?.trim() || 'https://aggressive-sdr.vercel.app'
  const key = env.key?.trim() || null
  return { url, key }
}

export type SdrPushDecision = {
  success: boolean
  status: number
  note: string
  activity: string
}

/**
 * Decide the HTTP result after the SDR call has been awaited.
 * "SDR pipeline notified" is only true when a key was present and the app returned 2xx.
 */
export function sdrPushResult(input: {
  keyPresent: boolean
  httpStatus?: number
  networkError?: boolean
}): SdrPushDecision {
  if (!input.keyPresent) {
    return {
      success: false,
      status: 503,
      note: 'SDR API key is not configured — activity logged only',
      activity: 'SDR push skipped because the API key is not configured',
    }
  }
  if (input.networkError) {
    return {
      success: false,
      status: 502,
      note: 'SDR pipeline request failed — activity logged only',
      activity: 'SDR push failed because the SDR app did not respond',
    }
  }
  const httpStatus = input.httpStatus
  if (httpStatus === undefined || httpStatus < 200 || httpStatus >= 300) {
    return {
      success: false,
      status: 502,
      note: 'SDR pipeline did not accept the contact — activity logged only',
      activity: `SDR push failed (HTTP ${httpStatus ?? 'unknown'})`,
    }
  }
  return {
    success: true,
    status: 200,
    note: 'SDR pipeline notified',
    activity: 'Contact pushed to aggressive-sdr qualification pipeline',
  }
}
