import { config } from 'dotenv'
import { resolve } from 'path'
import { neon } from '@neondatabase/serverless'
import { readFileSync } from 'fs'

// Load .env.local first
config({ path: resolve(__dirname, '../.env.local') })

if (!process.env.DATABASE_URL) {
  console.error('❌ DATABASE_URL not set in .env.local')
  process.exit(1)
}

const sql = neon(process.env.DATABASE_URL)

async function initDb() {
  try {
    console.log('Loading base schema...')
    const schema = readFileSync(resolve(__dirname, '../boxford-schema.sql'), 'utf-8')

    // Split into individual statements and execute
    const statements = schema
      .split(';')
      .map(s => s.trim())
      .filter(s => s && !s.startsWith('--'))

    for (const statement of statements) {
      if (statement) {
        await sql([statement] as any, ...[] as any[])
      }
    }
    console.log('✓ Base schema loaded')

    console.log('\n✅ Database initialization complete')
    process.exit(0)
  } catch (error) {
    console.error('❌ Initialization failed:', error)
    process.exit(1)
  }
}

initDb()
