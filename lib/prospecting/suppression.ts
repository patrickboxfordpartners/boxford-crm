import { sql } from '@/lib/db'
import { normalizeEmail } from '@/lib/prospecting/compliance'

let ensured: Promise<void> | undefined

/** Creates the suppression table on first use. Safe to call repeatedly. */
export function ensureSuppressionTable(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS email_suppressions (
          email      TEXT PRIMARY KEY,
          reason     TEXT NOT NULL,
          source     TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
    })().catch(err => {
      ensured = undefined
      throw err
    })
  }
  return ensured
}

export async function isSuppressed(email: string): Promise<boolean> {
  await ensureSuppressionTable()
  const rows = await sql`SELECT 1 FROM email_suppressions WHERE email = ${normalizeEmail(email)} LIMIT 1`
  return rows.length > 0
}

export async function suppressEmail(email: string, reason: string, source: string): Promise<void> {
  await ensureSuppressionTable()
  await sql`
    INSERT INTO email_suppressions (email, reason, source)
    VALUES (${normalizeEmail(email)}, ${reason}, ${source})
    ON CONFLICT (email) DO NOTHING
  `
}
