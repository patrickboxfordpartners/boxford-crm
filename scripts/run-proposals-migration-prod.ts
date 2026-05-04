#!/usr/bin/env tsx
/**
 * Apply proposals schema to production database
 * Run with: npx tsx scripts/run-proposals-migration-prod.ts
 */

import { readFileSync } from 'fs'
import { neon } from '@neondatabase/serverless'

// Use production database URL directly
const DATABASE_URL = 'postgresql://neondb_owner:npg_D6ekKoGSyzb9@ep-small-glade-aa2l1reb-pooler.westus3.azure.neon.tech/neondb?sslmode=require'

const sql = neon(DATABASE_URL)

async function runMigration() {
  console.log('🚀 Running proposals module migration on PRODUCTION database...\n')

  try {
    // Read the migration file
    const migrationSQL = readFileSync('migrations/apply-proposals-schema.sql', 'utf-8')

    console.log('📄 Migration SQL:')
    console.log('─'.repeat(60))
    console.log(migrationSQL.substring(0, 500) + '...\n')
    console.log('─'.repeat(60))
    console.log()

    console.log('Executing migration...\n')

    // Split SQL into individual statements and execute each one
    const statements = migrationSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'))

    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i]
      console.log(`  Executing statement ${i + 1}/${statements.length}...`)

      // Use neon client's query method for raw SQL
      await sql.query(stmt)
    }

    console.log('✓ Migration executed successfully')

    console.log()
    console.log('✅ Migration complete on PRODUCTION database!')
    console.log()
    console.log('🎉 Proposals module is now ready!')
    console.log('   - proposals table created')
    console.log('   - proposal_versions table created')
    console.log('   - sequences table created')
    console.log()
    console.log('Next: Deploy to Vercel to pick up the new DATABASE_URL!')

  } catch (error) {
    console.error('❌ Migration failed:', error)
    process.exit(1)
  }
}

runMigration()
