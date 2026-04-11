import { config } from 'dotenv'
import { resolve } from 'path'
import { neon } from '@neondatabase/serverless'

// Load .env.local first
config({ path: resolve(__dirname, '../.env.local') })

if (!process.env.DATABASE_URL) {
  console.error('❌ DATABASE_URL not set in .env.local')
  process.exit(1)
}

const sql = neon(process.env.DATABASE_URL)

async function migrate() {
  try {
    // Create extension
    await sql`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`
    console.log('✓ uuid-ossp extension created')

    // Create table
    await sql`
      CREATE TABLE IF NOT EXISTS portal_tokens (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
        token UUID UNIQUE NOT NULL DEFAULT uuid_generate_v4(),
        label TEXT,
        expires_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `
    console.log('✓ portal_tokens table created')

    // Create indexes
    await sql`CREATE INDEX IF NOT EXISTS idx_portal_tokens_token ON portal_tokens(token)`
    await sql`CREATE INDEX IF NOT EXISTS idx_portal_tokens_contact ON portal_tokens(contact_id)`
    console.log('✓ Indexes created')

    console.log('\n✅ Portal tokens migration complete')
    process.exit(0)
  } catch (error) {
    console.error('❌ Migration failed:', error)
    process.exit(1)
  }
}

migrate()
