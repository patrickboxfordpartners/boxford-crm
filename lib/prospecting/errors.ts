/** Replaces every occurrence of each secret in the text, so a credential echoed by a server never reaches a log. */
export function redactSecrets(text: string, secrets: Array<string | undefined>): string {
  let out = text
  for (const secret of secrets) {
    const s = secret?.trim()
    if (s) out = out.split(s).join('[redacted]')
  }
  return out
}

/**
 * A readable description of an error, including its causes. Node's fetch rejects with the unhelpful
 * "TypeError: fetch failed" and puts the real reason (DNS failure, refused connection, TLS problem)
 * in `error.cause`, so follow the chain and include any error codes.
 */
export function describeError(error: unknown, secrets: Array<string | undefined> = []): string {
  const parts: string[] = []
  let current: unknown = error
  for (let depth = 0; depth < 4 && current != null; depth++) {
    if (current instanceof Error) {
      const code = (current as { code?: unknown }).code
      parts.push(typeof code === 'string' ? `${current.message} (${code})` : current.message)
      current = (current as { cause?: unknown }).cause
    } else {
      parts.push(String(current))
      break
    }
  }
  return redactSecrets(parts.join(': caused by '), secrets)
}
