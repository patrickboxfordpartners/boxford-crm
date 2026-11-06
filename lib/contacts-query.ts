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

// orderClause must be built by the caller from an allowlist (never from user
// input) — it is interpolated as raw SQL.
export function queryContacts(sql: Sql, filters: ContactSearchFilters, orderClause: string = 'c.created_at DESC') {
  const { q, type, workspace, status, limit, offset } = filters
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
            c.name ILIKE ${'%' + (q || '') + '%'} OR
            c.email ILIKE ${'%' + (q || '') + '%'} OR
            c.company ILIKE ${'%' + (q || '') + '%'} OR
            c.title ILIKE ${'%' + (q || '') + '%'} OR
            EXISTS (
              SELECT 1 FROM unnest(COALESCE(c.tags, ARRAY[]::text[])) AS tag
              WHERE tag ILIKE ${'%' + (q || '') + '%'}
            ))
      AND (${type}::text IS NULL OR c.contact_type = ${type})
      AND (${workspace}::text IS NULL OR c.workspace = ${workspace})
      AND (${status}::text IS NULL OR c.status = ${status})
    GROUP BY c.id, p.stage
    ORDER BY ${sql.unsafe(orderClause)}
    LIMIT ${limit} OFFSET ${offset}
  `
}
