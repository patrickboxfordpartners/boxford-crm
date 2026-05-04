#!/usr/bin/env tsx
import { readFileSync } from 'fs'
import { neon } from '@neondatabase/serverless'

const DATABASE_URL = 'postgresql://neondb_owner:npg_D6ekKoGSyzb9@ep-small-glade-aa2l1reb-pooler.westus3.azure.neon.tech/neondb?sslmode=require'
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
