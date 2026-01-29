-- Migration: Create feedback table
-- Created: 2025-01-29

DROP TABLE IF EXISTS feedback;

CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,           -- 'support', 'discord', 'github', 'email', 'twitter', 'forum'
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT,
  sentiment TEXT,                 -- 'positive', 'neutral', 'negative'
  sentiment_score REAL,           -- -1.0 to 1.0
  urgency TEXT,                   -- 'p0', 'p1', 'p2', 'p3'
  urgency_score INTEGER,          -- 0-100
  themes TEXT,                    -- JSON array of extracted themes
  status TEXT DEFAULT 'new',      -- 'new', 'reviewed', 'in_progress', 'resolved'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Index for common queries
CREATE INDEX idx_source ON feedback(source);
CREATE INDEX idx_sentiment ON feedback(sentiment);
CREATE INDEX idx_urgency ON feedback(urgency);
CREATE INDEX idx_created_at ON feedback(created_at);
CREATE INDEX idx_status ON feedback(status);

-- Metadata table for analytics
DROP TABLE IF EXISTS analytics_cache;

CREATE TABLE analytics_cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at DATETIME NOT NULL
);
