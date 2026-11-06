import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { Pool } from '@neondatabase/serverless'
import { assertSingleReadOnlySelect } from '@/lib/ask-sql'
import { parseDatabaseUrl } from '@/lib/db-config'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const XAI_API_KEY = process.env.XAI_API_KEY

/**
 * Connection for Ask Copilot. ASK_DATABASE_URL names a read-only Postgres
 * role (CREATE ROLE ask_reader ...; GRANT SELECT ON ALL TABLES ...) so a
 * gate bug cannot turn into a write — the role itself refuses. Falls back
 * to DATABASE_URL, where BEGIN + SET TRANSACTION READ ONLY still prevents
 * writes inside the transaction.
 */
function askDatabaseUrl(): string {
  const raw = process.env.ASK_DATABASE_URL || process.env.DATABASE_URL
  return parseDatabaseUrl(raw).url
}

const SCHEMA_CONTEXT = `
Database schema (PostgreSQL):

contacts: id (uuid), name, email, phone, company, title,
  workspace ('Real Estate'|'Consulting'|'Product'|'GravitasIndex'),
  contact_type ('lead'|'client'|'partner'|'vendor'|'other'),
  status ('active'|'inactive'|'closed'),
  source ('website'|'referral'|'manual'|'mailboxford'|'import'|'other'),
  tags (text[]), notes,
  gravitas_score ('opportunity'|'noise'|'reputation'|'risk'),
  next_action (text), next_action_date (date),
  last_activity_at (timestamptz), created_at, updated_at

pipeline_items: id (uuid), contact_id (fk -> contacts.id),
  workspace, stage (text), deal_name, deal_value (integer, dollars),
  close_date (date), probability (0-100 integer),
  last_touch (date), next_action (text), created_at, updated_at

activities: id (uuid), contact_id (fk -> contacts.id),
  type ('call'|'email'|'meeting'|'note'|'system'),
  description (text), date (date), created_at

tasks: id (uuid), workspace, description (text),
  due_date (date), completed (bool),
  linked_contact_id (fk -> contacts.id), created_at, updated_at

inbox_items: id (uuid), workspace, from_name, from_email,
  subject, preview, classification ('opportunity'|'noise'|'reputation'|'risk'),
  recommended_action, handled (bool), date (date), created_at
`

async function generateSql(question: string): Promise<string> {
  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
    body: JSON.stringify({
      model: 'grok-3-latest',
      messages: [
        {
          role: 'system',
          content: `You are a SQL expert for a CRM database. Generate a single PostgreSQL SELECT query to answer the user's question.
${SCHEMA_CONTEXT}
Rules:
- Only generate SELECT statements. Never INSERT, UPDATE, DELETE, DROP, ALTER, or any write operation.
- Add LIMIT 50 unless the question asks for counts, aggregates, or totals.
- Use NOW() for current date comparisons.
- For "at risk" or "stale" deals, use: last_touch < CURRENT_DATE - INTERVAL '7 days'
- Return only the raw SQL query. No markdown, no explanation, no code fences.`,
        },
        { role: 'user', content: question },
      ],
      max_tokens: 500,
      temperature: 0,
    }),
  })

  if (!response.ok) throw new Error(`SQL generation failed: ${response.status}`)
  const data = await response.json()
  return data.choices[0]?.message?.content?.trim() ?? ''
}

async function generateAnswer(question: string, rows: unknown[], rowCount: number): Promise<string> {
  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${XAI_API_KEY}` },
    body: JSON.stringify({
      model: 'grok-3-mini',
      messages: [
        {
          role: 'system',
          content: `You answer questions about a CRM. Be concise and direct.

Zero-hallucination rule: answer based only on the query results provided. Do not add context, guesses, or information not present in the data. If results are empty, say so plainly. If the question asks for a number, state the number first.`,
        },
        {
          role: 'user',
          content: `Question: ${question}\n\nResults (${rowCount} rows total, showing up to 20):\n${JSON.stringify(rows.slice(0, 20), null, 2)}`,
        },
      ],
      max_tokens: 400,
      temperature: 0,
    }),
  })

  if (!response.ok) throw new Error(`Answer generation failed: ${response.status}`)
  const data = await response.json()
  return data.choices[0]?.message?.content?.trim() ?? ''
}

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!XAI_API_KEY) return NextResponse.json({ error: 'XAI_API_KEY not configured' }, { status: 500 })

  try {
    const { question } = await request.json()
    if (!question?.trim()) return NextResponse.json({ error: 'question required' }, { status: 400 })

    // Generate SQL
    const generatedSql = await generateSql(question)

    // Safety gate: exactly one read-only statement, checked with a
    // PostgreSQL-aware tokenizer so literals cannot hide verbs or
    // separators. Only the exact text that passed the gate is executed.
    const sqlText = generatedSql.trim().replace(/;+\s*$/, '')
    const gate = assertSingleReadOnlySelect(sqlText)
    if (!gate.ok) {
      return NextResponse.json(
        { error: 'Only single read-only SELECT queries are supported' },
        { status: 400 },
      )
    }

    // Execute against Neon in a READ ONLY transaction. When
    // ASK_DATABASE_URL names a read-only role, the role itself refuses
    // writes; SET TRANSACTION READ ONLY is the second layer.
    const pool = new Pool({ connectionString: askDatabaseUrl() })
    const client = await pool.connect()
    let rows: unknown[] = []
    try {
      await client.query('BEGIN')
      await client.query('SET TRANSACTION READ ONLY')
      const result = await client.query(sqlText)
      rows = result.rows
      await client.query('ROLLBACK')
    } catch (sqlError) {
      try { await client.query('ROLLBACK') } catch { /* ignore */ }
      client.release()
      await pool.end()
      return NextResponse.json({
        error: 'Query could not be executed for that question. Try rephrasing.',
        sql: sqlText,
      }, { status: 400 })
    }
    client.release()
    await pool.end()

    // Generate plain-language answer
    const answer = await generateAnswer(question, rows, rows.length)

    return NextResponse.json({
      answer,
      rows: rows.slice(0, 50),
      row_count: rows.length,
      sql: sqlText,
    })
  } catch (error) {
    console.error('POST /api/ask error:', error)
    return NextResponse.json({ error: 'Failed to process question' }, { status: 500 })
  }
}
