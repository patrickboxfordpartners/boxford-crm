/**
 * Apply database schema to Neon
 */

import { config } from 'dotenv'
import { readFileSync } from 'fs'
import { Pool } from '@neondatabase/serverless'

config({ path: '.env.local' })

async function applySchema() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL environment variable is required (set it in .env.local)')
    process.exit(1)
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const schema = readFileSync('boxford-schema.sql', 'utf-8')

  console.log('🔄 Applying schema to Neon database...')
  console.log('Database:', process.env.DATABASE_URL?.split('@')[1]?.split('/')[0])
  console.log()

  try {
    // Execute the entire schema file
    await pool.query(schema)

    console.log('✅ Schema applied successfully from boxford-schema.sql')

    await pool.end()
  } catch (error) {
    console.error('❌ Error applying schema:', error)
    await pool.end()
    process.exit(1)
  }
}

applySchema()
