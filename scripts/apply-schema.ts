/**
 * Apply database schema to Neon
 */

import { config } from 'dotenv'
import { readFileSync } from 'fs'
import { Pool } from '@neondatabase/serverless'

config({ path: '.env.local' })

async function applySchema() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const schema = readFileSync('neon-schema.sql', 'utf-8')

  console.log('🔄 Applying schema to Neon database...')
  console.log('Database:', process.env.DATABASE_URL?.split('@')[1]?.split('/')[0])
  console.log()

  try {
    // Execute the entire schema file
    await pool.query(schema)

    console.log('✅ Schema applied successfully!')
    console.log()
    console.log('Created tables:')
    console.log('  - users')
    console.log('  - contacts')
    console.log('  - pipeline_items')
    console.log('  - activities')
    console.log('  - tasks')
    console.log('  - inbox_items')
    console.log('  - reviews')
    console.log()
    console.log('Created indexes and triggers')

    await pool.end()
  } catch (error) {
    console.error('❌ Error applying schema:', error)
    await pool.end()
    process.exit(1)
  }
}

applySchema()
