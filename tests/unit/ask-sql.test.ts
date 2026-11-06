import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assertSingleReadOnlySelect, maskSqlLiterals } from '../../lib/ask-sql.ts'

function ok(sql: string) {
  const result = assertSingleReadOnlySelect(sql)
  assert.equal(result.ok, true, `expected acceptance for: ${sql} (reason: ${result.reason})`)
}

function rejected(sql: string, reasonHint?: RegExp) {
  const result = assertSingleReadOnlySelect(sql)
  assert.equal(result.ok, false, `expected rejection for: ${sql}`)
  if (reasonHint) assert.match(result.reason ?? '', reasonHint)
}

test('allows ordinary single SELECT statements', () => {
  ok("SELECT * FROM contacts WHERE status = 'active' LIMIT 50")
  ok("SELECT type, COUNT(*) FROM activities WHERE type IN ('call', 'email') GROUP BY type")
  ok('WITH t AS (SELECT 1 AS n) SELECT n FROM t')
  ok('SELECT next_action FROM contacts WHERE due <= NOW() - INTERVAL \'7 days\'')
  // Literal containing SQL keywords, quotes, semicolons, and comment markers
  ok("SELECT * FROM contacts WHERE notes = 'buy UPDATE; -- ok' AND name = 'it''s'")
})

test('allows TABLE and VALUES statements', () => {
  ok('TABLE contacts LIMIT 5')
  ok('VALUES (1), (2)')
})

test('rejects the dollar-quoted bypass payload', () => {
  rejected(
    'SELECT $$"$$; COMMIT; UPDATE contacts SET name = $$changed$$; SELECT $$"$$',
    /single statement/,
  )
})

test('dollar-quoted strings cannot hide separators or write verbs', () => {
  rejected("SELECT 1; UPDATE contacts SET name = $tag$lead$tag$")
  rejected('SELECT name FROM contacts; DROP TABLE tasks')

  // $$..$$ quotes everything between the markers: in "SELECT $$; DELETE$$
  // FROM contacts" the literal is "; DELETE" and FROM contacts is ordinary
  // code — a harmless SELECT. Verbs inside a dollar-quoted literal are
  // values, not code.
  ok('SELECT $$; DELETE$$ FROM contacts')
  ok('SELECT notes FROM contacts WHERE notes = $$please UPDATE me$$')
  ok("SELECT 'UPDATE' AS word")
})

test('rejects write verbs outside literals', () => {
  for (const sql of [
    "INSERT INTO contacts (name) VALUES ('x')",
    'UPDATE contacts SET name = \'x\'',
    'DELETE FROM tasks',
    'DROP TABLE contacts',
    'ALTER TABLE contacts ADD COLUMN x text',
    'TRUNCATE activities',
    'CREATE TABLE x (a int)',
    'GRANT SELECT ON contacts TO public',
    'COPY contacts TO STDOUT',
    'EXPLAIN ANALYZE SELECT 1',
    'PREPARE q AS SELECT 1',
    'SET search_path = public',
    'SELECT 1 INTO newtable',
    'COMMENT ON TABLE contacts IS \'x\'',
    'SELECT * FROM contacts FOR UPDATE', // FOR UPDATE is handled below via INTO check
  ]) {
    rejected(sql)
  }
})

test('rejects comments — visibility into the real statement is required', () => {
  rejected('SELECT 1 -- hidden; DELETE FROM contacts')
  rejected('SELECT /* hidden */ 1')
  rejected('SELECT /* /* nested */ 1')
  // A dash inside a string literal is a value, not a comment marker.
  ok('SELECT * FROM contacts WHERE notes = \'has -- dash\'')
})

test('rejects multiple statements and unterminated literals', () => {
  rejected('SELECT 1; SELECT 2', /single statement/)
  rejected("SELECT 'unterminated", /unterminated/)
  rejected('SELECT $$unterminated', /unterminated/)
  rejected('SELECT "col', /unterminated/)
  rejected('SELECT /* unterminated', /(unterminated|comments)/)
  rejected('SELECT E\'unterminated', /unterminated/)
  // Note: a bare "SELECT" passes the gate (it starts a read statement);
  // Postgres syntax-errors it at execution and the route surfaces a 400.
})

test('maskSqlLiterals replaces all literal kinds with placeholders', () => {
  const { masked } = maskSqlLiterals("SELECT 'a', \"b\", $$c$$, $tag$d$tag$, E'e\\\\f'")
  assert.equal(masked, "SELECT '', \"\", '', '', ''")
  // Identifiers and parameters stay visible
  assert.equal(maskSqlLiterals('SELECT $1, $2 FROM t WHERE x = $3').masked, 'SELECT $1, $2 FROM t WHERE x = $3')
  assert.equal(maskSqlLiterals('SELECT $$"$$; COMMIT;').masked, "SELECT ''; COMMIT;")
})
