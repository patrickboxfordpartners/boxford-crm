import type { NeonQueryFunction } from '@neondatabase/serverless'

type Sql = NeonQueryFunction<false, false>

export type ContactSearchFilters = {
  q: string | null
  type: string | null
  workspace: string | null
  status: string | null
  limit: number
  offset: number
}

/** Missing values use defaults; supplied values must be safe decimal integers.
 * Zero/negative/fractional/malformed limits are 400, not a silent default.
 * Positive limits above 500 are capped; offsets are nonnegative safe integers.
 * Exact-ID lookups do not use pagination and bypass this parser.
 */
export function contactPagination(params: URLSearchParams): { limit: number; offset: number } | { error: string } {
  const limitText = params.get('limit')
  const offsetText = params.get('offset')
  const limit = limitText === null ? 100 : Number(limitText)
  const offset = offsetText === null ? 0 : Number(offsetText)
  if ((limitText !== null && !/^\d+$/.test(limitText)) || !Number.isSafeInteger(limit) || limit < 1) {
    return { error: 'limit must be a positive decimal integer (default 100, maximum 500)' }
  }
  if ((offsetText !== null && !/^\d+$/.test(offsetText)) || !Number.isSafeInteger(offset) || offset < 0) {
    return { error: 'offset must be a nonnegative decimal integer (default 0)' }
  }
  return { limit: Math.min(limit, 500), offset }
}

/** ! is an explicit LIKE escape, so percent, underscore AND backslash remain
 * literal user text. Escape ! itself before surrounding the bound value by %.
 */
export function literalContactPattern(value: string): string {
  return `%${value.replace(/[!%_]/g, '!$&')}%`
}

/** One bounded lookahead row; never count/fetch the entire matching dataset. */
export async function queryContactsPage(sql: Sql, filters: ContactSearchFilters, orderClause: string) {
  const rows = await queryContacts(sql, { ...filters, limit: filters.limit + 1 }, orderClause)
  return { contacts: rows.slice(0, filters.limit), hasMore: rows.length > filters.limit }
}

// orderClause must be built by the caller from an allowlist (never from user
// input) — it is interpolated as raw SQL.
export function queryContacts(sql: Sql, filters: ContactSearchFilters, orderClause: string = 'c.created_at DESC, c.id ASC') {
  const { q, type, workspace, status, limit, offset } = filters
  const pattern = literalContactPattern(q || '')
  return sql`
    SELECT c.*,
      COALESCE(json_agg(
        json_build_object('id', a.id, 'type', a.type, 'description', a.description, 'date', a.date)
        ORDER BY a.date DESC
      ) FILTER (WHERE a.id IS NOT NULL), '[]') AS activities
    FROM contacts c
    LEFT JOIN activities a ON a.contact_id = c.id
    LEFT JOIN LATERAL (
      SELECT pi.stage FROM pipeline_items pi
      WHERE pi.contact_id = c.id
      ORDER BY pi.created_at ASC
      LIMIT 1
    ) p ON true
    WHERE (${q}::text IS NULL OR
            c.name ILIKE ${pattern} ESCAPE '!' OR
            c.email ILIKE ${pattern} ESCAPE '!' OR
            c.company ILIKE ${pattern} ESCAPE '!' OR
            c.title ILIKE ${pattern} ESCAPE '!' OR
            EXISTS (
              SELECT 1 FROM unnest(COALESCE(c.tags, ARRAY[]::text[])) AS tag
              WHERE tag ILIKE ${pattern} ESCAPE '!'
            ))
      AND (${type}::text IS NULL OR c.contact_type = ${type})
      AND (${workspace}::text IS NULL OR c.workspace = ${workspace})
      AND (${status}::text IS NULL OR c.status = ${status})
    GROUP BY c.id, p.stage
    ORDER BY ${sql.unsafe(orderClause)}
    LIMIT ${limit} OFFSET ${offset}
  `
}
