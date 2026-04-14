-- Migration 001: Create reviews table
-- Run in Neon SQL Editor or via psql

CREATE TABLE IF NOT EXISTS reviews (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  platform        TEXT NOT NULL CHECK (platform IN ('google', 'zillow', 'realtor', 'facebook', 'yelp', 'other')),
  rating          INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text     TEXT NOT NULL,
  reviewer_name   TEXT,
  review_url      TEXT,
  posted_at       TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status          TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'processed', 'responded', 'archived')),
  processed_at    TIMESTAMP WITH TIME ZONE,
  sentiment_score NUMERIC(3,2),
  themes          TEXT[] DEFAULT '{}',
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_platform  ON reviews(platform);
CREATE INDEX IF NOT EXISTS idx_reviews_rating    ON reviews(rating);
CREATE INDEX IF NOT EXISTS idx_reviews_status    ON reviews(status);
CREATE INDEX IF NOT EXISTS idx_reviews_posted_at ON reviews(posted_at DESC);

CREATE TRIGGER update_reviews_updated_at
  BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
