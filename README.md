# Prospail (Postrichment) - Autonomous AI GTM & Prospect Enrichment

An agentic AI-powered outbound sales & prospecting platform.

## Live Deployments
- **Frontend App**: [https://prospail.vercel.app](https://prospail.vercel.app)


## Tech Stack
- **Frontend**: Next.js 16 (App Router, Turbopack, React 19), Redux Toolkit, TailwindCSS, Auth.js v5
- **Backend**: Node.js, Express, Drizzle ORM, PostgreSQL, Google Auth Library
- **AI/LLM**: Google Gemini 2.0 / 1.5 Flash, Web Scraping & Semantic Ingestion

## Deploy the backend to Render

Set the Render web service root directory to `backend`, the build command to `npm ci`, the start command to `npm start`, and the health check path to `/ready`. Express binds to Render's `PORT`. `/health` checks HTTP liveness and `/ready` checks PostgreSQL and the core tables.

Set `DATABASE_URL` from the database's **Connect** menu in Render. Use the internal URL if the service and database are in the same Render account and region, or the external URL otherwise. Set `GOOGLE_CLIENT_ID` to match the frontend's Google OAuth client, set a strong `JWT_SECRET`, and include the deployed frontend origin in `ALLOWED_ORIGINS`. Add a discovery provider key when available.

Set `NEXT_PUBLIC_BACKEND_URL` on the frontend to the Render service's public HTTPS URL and redeploy the frontend if it changes. Register `https://<frontend-domain>/api/auth/callback/google` with Google for deployed login. Add `http://localhost:3000/api/auth/callback/google` only if you also want to test Google sign-in on localhost.

## Crawler Ingestion Layer: Migration & Rollback
Lead research uses Gemini Google Search or OpenAI web search for discovery and a bounded first-party crawl for qualification. It saves companies with sourced evidence and leaves mailbox verification pending for published personal addresses. Both manual research and ICP auto-discovery use this path. Set `GEMINI_API_KEY`, `OPENAI_API_KEY`, or both in the backend environment. The default order is Gemini then OpenAI. Set `LEAD_DISCOVERY_PROVIDER=openai` to try OpenAI first. Missing credentials are skipped. Quota, API availability, and invalid discovery responses trigger fallback when a second provider is configured. A successful empty result ends discovery. Optional overrides are `GEMINI_MODEL` and `OPENAI_MODEL`. These settings apply to lead discovery. ICP text and email generation use their existing Gemini path.

The optional crawler storage migration below is used by the standalone crawler and scoring harnesses. The in-request research crawl does not require crawler storage tables.

### Apply Crawler Schema Migration
Ensure your target PostgreSQL database is configured (`DB_HOST`/`DB_NAME`/`DB_USER`/`DB_PASSWORD` locally, or `DATABASE_URL` / `CRAWLER_DATABASE_URL` via one-off command-line env for Render), then run:
```bash
cd backend
npm run crawler:migrate
```
This applies `backend/src/db/migrations/0001_crawler_additive.sql` (additive `crm_prospects` columns + partial unique index, and `crawler_*` tables).

### Rollback
1. Disable the feature flag in `backend/.env`:
   ```env
   POSTRICHMENT_CRAWLER_ENABLED=false
   ```
2. Remove scraper-sourced leads and drop all `crawler_*` tables:
   ```sql
   DELETE FROM crm_prospects WHERE source = 'scraper';
   DROP TABLE IF EXISTS crawler_rejections, crawler_chunks, crawler_pages, crawler_runs;
   ```
   Or run the full reversible rollback SQL file (`backend/src/db/migrations/0001_crawler_rollback.sql`):
   ```bash
   cd backend
   node src/crawler/migrate.js --rollback
   ```
