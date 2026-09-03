#!/usr/bin/env tsx
import { readFileSync } from 'fs'
import { neon } from '@neondatabase/serverless'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required')
  process.exit(1)
}
const sql = neon(DATABASE_URL)

const cleanSQL = readFileSync('/tmp/ai-usage-migration.sql', 'utf-8')

async function run() {
  console.log('Running AI usage migration...')

  const statements = cleanSQL.split(';').map(s => s.trim()).filter(s => s.length > 0)

  for (const stmt of statements) {
    console.log('Executing:', stmt.substring(0, 50) + '...')
    await sql.query(stmt)
  }

  console.log('✅ Done!')
}

run().catch(console.error)
