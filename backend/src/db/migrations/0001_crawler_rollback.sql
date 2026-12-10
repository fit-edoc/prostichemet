-- Rollback migration for the PostRichment web-crawling ingestion layer.
-- Removes scraper-sourced leads, drops crawler_* tables, and removes additive crm_prospects columns/index.
-- Remember to set POSTRICHMENT_CRAWLER_ENABLED=false before running.

DELETE FROM crm_prospects WHERE source = 'scraper';

DROP INDEX IF EXISTS crm_prospects_workspace_domain_uidx;

DROP TABLE IF EXISTS crawler_rejections;
DROP TABLE IF EXISTS crawler_chunks;
DROP TABLE IF EXISTS crawler_pages;
DROP TABLE IF EXISTS crawler_runs;

ALTER TABLE crm_prospects DROP COLUMN IF EXISTS signal_details;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS content_hash;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS freshness_status;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS last_verified_at;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS crawled_at;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS icp_score;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS email_verified;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS domain;
ALTER TABLE crm_prospects DROP COLUMN IF EXISTS source;
