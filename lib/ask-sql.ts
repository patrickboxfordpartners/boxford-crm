/**
 * PostgreSQL-aware gate for Ask Copilot SQL.
 *
 * Regex checks are fooled by literals: a dollar-quoted string such as
 * `$$"$$` hides statement separators and write commands from a naive
 * quote-stripping regex, so the masked copy passes while the original
 * text executes. This tokenizer walks the statement the way PostgreSQL
 * lexes it — single-quoted strings (with '' doubling and E'' backslash
 * escapes), double-quoted identifiers, dollar-quoted strings ($$..$$ and
 * $tag$..$tag$), and both comment forms (block comments nest) — replacing
 * every literal and comment with a placeholder. The gate then checks the
 * masked copy: exactly one statement, starting with SELECT/WITH/TABLE/
 * VALUES, with no write verbs outside literals. The route executes only
 * the exact text that passed this check.
 */

export interface SqlGateResult {
  ok: boolean
  reason?: string
}

export interface MaskedSql {
  masked: string
  sawComment: boolean
  unterminated: boolean
}

function isWordChar(ch: string): boolean {
  return /[A-Za-z0-9_]/.test(ch)
}

/**
 * Return a copy of the SQL with every string literal, quoted identifier,
 * and comment replaced by a placeholder. Anything left visible is exactly
 * the structural SQL PostgreSQL will parse as code.
 */
export function maskSqlLiterals(sql: string): MaskedSql {
  let out = ''
  let i = 0
  let sawComment = false
  let unterminated = false
  const n = sql.length

  while (i < n) {
    const ch = sql[i]

    // Line comment: -- to end of line
    if (ch === '-' && sql[i + 1] === '-') {
      sawComment = true
      while (i < n && sql[i] !== '\n') i++
      out += ' '
      continue
    }

    // Block comment: /* ... */ — PostgreSQL nests them
    if (ch === '/' && sql[i + 1] === '*') {
      sawComment = true
      let depth = 1
      i += 2
      while (i < n && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') { depth++; i += 2 }
        else if (sql[i] === '*' && sql[i + 1] === '/') { depth--; i += 2 }
        else i++
      }
      if (depth > 0) unterminated = true
      out += ' '
      continue
    }

    // Escape-string constant: E'...' — backslash escapes the next byte
    if ((ch === 'e' || ch === 'E') && sql[i + 1] === "'" && (i === 0 || !isWordChar(sql[i - 1]))) {
      out += "''"
      i += 2
      let closed = false
      while (i < n) {
        if (sql[i] === '\\') { i += 2; continue }
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { i += 2; continue }
          i++
          closed = true
          break
        }
        i++
      }
      if (!closed) unterminated = true
      continue
    }

    // Single-quoted string: '' doubles a quote
    if (ch === "'") {
      out += "''"
      i++
      let closed = false
      while (i < n) {
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { i += 2; continue }
          i++
          closed = true
          break
        }
        i++
      }
      if (!closed) unterminated = true
      continue
    }

    // Double-quoted identifier: "" doubles a quote
    if (ch === '"') {
      out += '""'
      i++
      let closed = false
      while (i < n) {
        if (sql[i] === '"') {
          if (sql[i + 1] === '"') { i += 2; continue }
          i++
          closed = true
          break
        }
        i++
      }
      if (!closed) unterminated = true
      continue
    }

    // Dollar-quoted string: $$..$$ or $tag$..$tag$; a digit cannot start a
    // tag, so $1 parameters and bare $ pass through untouched
    if (ch === '$') {
      let j = i + 1
      while (j < n && isWordChar(sql[j])) {
        if (j === i + 1 && /[0-9]/.test(sql[j])) break
        j++
      }
      if (j < n && sql[j] === '$') {
        const tag = sql.slice(i, j + 1) // "$$" or "$tag$"
        const close = sql.indexOf(tag, j + 1)
        if (close === -1) {
          unterminated = true
          out += "''"
          break
        }
        out += "''"
        i = close + tag.length
        continue
      }
      out += ch
      i++
      continue
    }

    out += ch
    i++
  }

  return { masked: out, sawComment, unterminated }
}

// Verbs that write or otherwise mutate state. Transaction-control keywords
// (COMMIT, ROLLBACK, SET TRANSACTION, ...) cannot hide inside a single
// statement that starts with SELECT/WITH, and the semicolon check rejects
// any second statement, so they need no entry here. COMMENT is matched
// only with its ON keyword so a column named "comment" stays queryable.
const WRITE_VERBS = new RegExp(
  '\\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|CALL|COPY|EXECUTE|MERGE|DO|VACUUM|REINDEX|CLUSTER|LOCK|LISTEN|NOTIFY|CHECKPOINT|DISCARD|IMPORT|REFRESH|PREPARE|DEALLOCATE|EXPLAIN|SET|INTO)\\b' +
  '|\\bCOMMENT\\s+ON\\b'
)

/**
 * Validate that the SQL is exactly one read-only statement: no comments,
 * no second statement behind a semicolon, no write verbs outside string
 * literals, and a first keyword of SELECT, WITH, TABLE, or VALUES.
 */
export function assertSingleReadOnlySelect(rawSql: string): SqlGateResult {
  const { masked, sawComment, unterminated } = maskSqlLiterals(rawSql.trim())
  if (unterminated) return { ok: false, reason: 'unterminated literal' }
  if (sawComment) return { ok: false, reason: 'comments are not supported' }
  let body = masked.trim()
  if (body.endsWith(';')) body = body.slice(0, -1).trim()
  if (!body) return { ok: false, reason: 'empty statement' }
  if (body.includes(';')) return { ok: false, reason: 'only a single statement is supported' }
  const normalized = body.replace(/\s+/g, ' ').toUpperCase()
  if (!/^(SELECT|WITH|TABLE|VALUES)\b/.test(normalized)) {
    return { ok: false, reason: 'only read statements are supported' }
  }
  if (WRITE_VERBS.test(normalized)) return { ok: false, reason: 'write statements are not supported' }
  return { ok: true }
}
