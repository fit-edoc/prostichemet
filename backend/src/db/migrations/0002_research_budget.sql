ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS icp_segments JSONB;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS site_summary TEXT;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS fit_score INTEGER;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS fit_reasons JSONB;
ALTER TABLE crm_prospects ADD COLUMN IF NOT EXISTS segment_key TEXT;

CREATE TABLE IF NOT EXISTS llm_usage (
  day DATE NOT NULL,
  provider TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  input_tokens BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  quota_exhausted BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (day, provider)
);

CREATE TABLE IF NOT EXISTS llm_cache (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS lead_feedback (
  lead_id INTEGER NOT NULL REFERENCES crm_prospects(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('opened', 'contacted', 'won', 'lost')),
  PRIMARY KEY (lead_id, action)
);
