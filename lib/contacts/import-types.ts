export const MAX_IMPORT_ROWS = 500

/** Response shape of POST /api/contacts/import. */
export interface ImportResult {
  /** Rows that were actually inserted. */
  imported: number
  /** Rows whose email already existed (in the DB or earlier in the file). */
  duplicates: number
  /** Rows that were invalid or failed to insert; see `errors`. */
  skipped: number
  /** Rows received. */
  total: number
  /** Human-readable per-row messages (capped). */
  errors: string[]
}
