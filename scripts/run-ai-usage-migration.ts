#!/usr/bin/env tsx
/**
 * Apply AI usage tracking schema to production database
 * Run with: npx tsx scripts/run-ai-usage-migration.ts
 */

import { readFileSync } from 'fs'
import { neon } from '@neondatabase/serverless'

// Use production database URL
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_D6ekKoGSyzb9@ep-small-glade-aa2l1reb-pooler.westus3.azure.neon.tech/neondb?sslmode=require'

const sql = neon(DATABASE_URL)

async function runMigration() {
  console.log('🚀 Running AI usage tracking migration...\n')

  try {
    // Read the migration file
    const migrationSQL = readFileSync('migrations/add-ai-usage-tracking.sql', 'utf-8')

    console.log('📄 Migration SQL:')
    console.log('─'.repeat(60))
    console.log(migrationSQL.substring(0, 500) + '...\n')
    console.log('─'.repeat(60))
    console.log()

    console.log('Executing migration statements...\n')

    // Split and execute each statement
    const statements = migrationSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'))

    for (let i = 0; i < statements.length; i++) {
      console.log(`  ${i + 1}/${statements.length}...`)
      try {
        await sql.query(statements[i])
      } catch (err: any) {
        // Ignore "already exists" errors
        if (!err.message?.includes('already exists')) {
          throw err
        }
      }
    }

    console.log('✓ Migration executed successfully')

    console.log()
    console.log('✅ AI usage tracking is now live!')
    console.log()
    console.log('📊 Tables created:')
    console.log('   - ai_usage_logs (tracks every AI API call)')
    console.log('   - ai_usage_caps (monthly spend limits per project)')
    console.log()
    console.log('💰 Default caps:')
    console.log('   - boxford-crm: $100/month')
    console.log('   - a-team-design-studio: $200/month')
    console.log()
    console.log('Next: Check /api/ops/ai-usage for real-time dashboard!')

  } catch (error) {
    console.error('❌ Migration failed:', error)
    process.exit(1)
  }
}

runMigration()
