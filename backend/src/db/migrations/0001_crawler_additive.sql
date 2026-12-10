-- Additive, idempotent migration for the PostRichment web-crawling ingestion layer.
-- Run via: npm run crawler:migrate

-- 1. Additive nullable/defaulted columns on crm_prospects
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'gemini';
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS domain TEXT;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS email_verified BOOLEAN;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS icp_score REAL;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS crawled_at TIMESTAMP;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMP;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS freshness_status TEXT;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS content_hash TEXT;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS signal_details JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS crm_prospects_workspace_domain_uidx
  ON crm_prospects (workspace_id, domain)
  WHERE domain IS NOT NULL;

-- 2. Workspace-scoped crawler runs
CREATE TABLE IF NOT EXISTS crawler_runs (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id),
  icp_profile_id INTEGER NOT NULL REFERENCES icp_profiles(id),
  status TEXT NOT NULL DEFAULT 'queued',
  seed_config JSONB,
  counters JSONB,
  error TEXT,
  started_at TIMESTAMP DEFAULT NOW() NOT NULL,
  finished_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS crawler_runs_workspace_idx
  ON crawler_runs (workspace_id);

-- 3. Global public crawled pages keyed by root_domain
CREATE TABLE IF NOT EXISTS crawler_pages (
  id SERIAL PRIMARY KEY,
  root_domain TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  company_name TEXT,
  title TEXT,
  hq_location TEXT,
  clean_text TEXT,
  text_length INTEGER,
  language TEXT,
  http_status INTEGER,
  emails JSONB,
  phones JSONB,
  social_links JSONB,
  signals JSONB,
  content_hash TEXT,
  etag TEXT,
  last_modified TEXT,
  crawled_at TIMESTAMP DEFAULT NOW() NOT NULL
);

ALTER TABLE crawler_pages ADD COLUMN IF NOT EXISTS text_length INTEGER;
ALTER TABLE crawler_pages ADD COLUMN IF NOT EXISTS company_name TEXT;
ALTER TABLE crawler_pages ADD COLUMN IF NOT EXISTS hq_location TEXT;

-- 4. Semantic chunks with jsonb embeddings (cosine similarity ranked in JS via searchChunks)
CREATE TABLE IF NOT EXISTS crawler_chunks (
  id SERIAL PRIMARY KEY,
  root_domain TEXT NOT NULL,
  page_url TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  chunk_hash TEXT NOT NULL,
  embedding JSONB,
  crawled_at TIMESTAMP DEFAULT NOW() NOT NULL
);

ALTER TABLE crawler_pages ADD COLUMN IF NOT EXISTS text_length INTEGER;

CREATE INDEX IF NOT EXISTS crawler_chunks_root_domain_idx
  ON crawler_chunks (root_domain);

-- 5. Workspace-scoped rejection audit log
CREATE TABLE IF NOT EXISTS crawler_rejections (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id),
  run_id INTEGER REFERENCES crawler_runs(id),
  root_domain TEXT NOT NULL,
  reason TEXT NOT NULL,
  score REAL,
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS crawler_rejections_workspace_run_idx
  ON crawler_rejections (workspace_id, run_id);
