#!/usr/bin/env tsx
/**
 * Run all pending migrations on the production database
 * Usage: DATABASE_URL=your_db_url tsx scripts/run-migrations.ts
 */

import { neon } from '@neondatabase/serverless'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const DATABASE_URL = process.env.DATABASE_URL

if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is required')
  process.exit(1)
}

const sql = neon(DATABASE_URL)

async function runMigrations() {
  console.log('🔍 Checking for migrations...\n')

  const migrationsDir = join(process.cwd(), 'migrations')
  const files = readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort()

  console.log(`Found ${files.length} migration files:\n`)

  for (const file of files) {
    console.log(`📄 Running: ${file}`)
    const migrationSQL = readFileSync(join(migrationsDir, file), 'utf-8')

    try {
      await sql(migrationSQL)
      console.log(`   ✅ Success\n`)
    } catch (error: any) {
      // If table/index already exists, it's fine
      if (error.code === '42P07' || error.code === '42710') {
        console.log(`   ⚠️  Already exists (skipped)\n`)
      } else {
        console.error(`   ❌ Failed: ${error.message}\n`)
        throw error
      }
    }
  }

  console.log('✨ All migrations completed!')
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
