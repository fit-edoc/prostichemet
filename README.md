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
Find Leads uses a curated public candidate list by default. Use an India target profile matching one of the catalog industries: logistics, manufacturing, software, fintech, ecommerce, or healthcare. The crawler checks company identity, location, and first-party industry evidence before publishing. Candidate listings and their provenance are stored in [publicProspects.json](backend/src/services/publicProspects.json). The current list is maintained manually.

Set `LEAD_DISCOVERY_PROVIDER=gemini` or `openai` for one budgeted web-search request on a cache miss. The app selects the other provider only when the preferred key is missing. Profile analysis is separate and uses its existing cached Gemini flow.

### Public lead sources

| Source | What to ingest |
| --- | --- |
| [Startup India Showcase](https://www.startupindia.gov.in/content/sih/en/startup_india_showcase.html) | Startup profiles, sectors, official websites |
| [Y Combinator India directory](https://www.ycombinator.com/companies/location/india) | Company profiles and official domains |
| [NSRCEL startup directory](https://nsrcel.org/portfolio/) | Incubated companies and their sectors |
| [India Government e-Marketplace](https://bidplus.gem.gov.in/all-bids) | Government bid notices and deadlines |
| [India Central Public Procurement Portal](https://eprocure.gov.in/cppp/latestactive) | Active public tenders and buyer agencies |
| [UN Global Marketplace](https://www.ungm.org/Public/Notice) | UN procurement notices and submission deadlines |
| [World Bank procurement opportunities](https://projects.worldbank.org/en/projects-operations/potentialopportunities) | Project procurement notices and countries |
| [EU Tenders Electronic Daily](https://docs.ted.europa.eu/api/latest/search.html) | Published EU notices via search API |
| [UK Find a Tender](https://www.find-tender.service.gov.uk/Search) | UK public contracting notices |
| [US SAM.gov Opportunities API](https://open.gsa.gov/api/get-opportunities-public-api/) | US federal opportunities via API key |

A company listing provides a prospect domain. An open tender provides a buying opportunity with a deadline. Tender records need their own import path. GeM and CPPP can list the same bid, so deduplicate by reference and buyer.

The backend applies the additive research budget migration on startup. The shared budget resets at midnight UTC and defaults to 20 requests with two reserved. Normal calls stop after 18, and a provider quota response stops calls for the rest of the UTC day. `npm test` runs the mocked test suite, `npm run research:dry` runs the mocked research tests, and `npm run test:live` makes one budgeted public discovery request without writing CRM leads. Run these commands from `backend`.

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
