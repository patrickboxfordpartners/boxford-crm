/**
 * Add reviews table to Neon database
 */

import { config } from 'dotenv'
import { Pool } from '@neondatabase/serverless'

config({ path: '.env.local' })

async function addReviewsTable() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })

  console.log('🔄 Adding reviews table to Neon database...')
  console.log('Database:', process.env.DATABASE_URL?.split('@')[1]?.split('/')[0])
  console.log()

  try {
    // Create reviews table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        platform TEXT NOT NULL CHECK (platform IN ('google', 'zillow', 'realtor', 'facebook', 'yelp', 'other')),
        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
        review_text TEXT NOT NULL,
        reviewer_name TEXT,
        review_url TEXT,
        posted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'processed', 'responded', 'archived')),
        processed_at TIMESTAMP WITH TIME ZONE,
        sentiment_score NUMERIC(3,2),
        themes TEXT[] DEFAULT '{}',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `)

    console.log('✅ Reviews table created')

    // Create indexes
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_reviews_platform ON reviews(platform);
    `)
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_reviews_rating ON reviews(rating);
    `)
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status);
    `)
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_reviews_posted_at ON reviews(posted_at DESC);
    `)

    console.log('✅ Indexes created')

    // Create trigger for updated_at
    await pool.query(`
      CREATE TRIGGER update_reviews_updated_at
      BEFORE UPDATE ON reviews
      FOR EACH ROW
      EXECUTE FUNCTION update_updated_at_column();
    `)

    console.log('✅ Trigger created')
    console.log()
    console.log('✅ Reviews table setup complete!')

    await pool.end()
  } catch (error) {
    console.error('❌ Error:', error)
    await pool.end()
    process.exit(1)
  }
}

addReviewsTable()
