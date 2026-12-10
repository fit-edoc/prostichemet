require('dotenv').config();

function getCrawlerConfig() {
  return {
    enabled: process.env.POSTRICHMENT_CRAWLER_ENABLED === 'true',
    icpThreshold: parseFloat(process.env.CRAWLER_ICP_THRESHOLD || '0.75'),
    concurrency: Math.max(1, parseInt(process.env.CRAWLER_CONCURRENCY || '4', 10)),
    perDomainDelayMs: Math.max(250, parseInt(process.env.CRAWLER_PER_DOMAIN_DELAY_MS || '1500', 10)),
    userAgent: process.env.CRAWLER_USER_AGENT || 'PostRichmentBot/1.0 (+https://prospail.vercel.app/bot)',
    geminiDailyCap: Math.max(1, parseInt(process.env.GEMINI_DAILY_CAP || '500', 10)),
    geminiDailyTokenCap: Math.max(1000, parseInt(process.env.GEMINI_DAILY_TOKEN_CAP || '250000', 10)),
    scorerMaxOutputTokens: Math.max(128, parseInt(process.env.CRAWLER_SCORER_MAX_OUTPUT_TOKENS || '512', 10)),
    requestTimeoutMs: parseInt(process.env.CRAWLER_REQUEST_TIMEOUT_MS || '12000', 10),
    maxRetries: parseInt(process.env.CRAWLER_MAX_RETRIES || '2', 10),
    maxChunksPerDomain: parseInt(process.env.CRAWLER_MAX_CHUNKS_PER_DOMAIN || '8', 10),
    defaultPhoneRegion: process.env.CRAWLER_DEFAULT_PHONE_REGION || 'US',
    textCap: parseInt(process.env.CRAWLER_TEXT_CAP || '45000', 10),
  };
}

/**
 * Builds a direct PostgreSQL connection string for pg-boss (Stage 5+).
 * Locally constructs it from DB_* env vars; on Render uses CRAWLER_DATABASE_URL or DATABASE_URL.
 */
function buildCrawlerDatabaseUrl() {
  if (process.env.CRAWLER_DATABASE_URL) {
    return process.env.CRAWLER_DATABASE_URL;
  }
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  const user = encodeURIComponent(process.env.DB_USER || 'postgres');
  const password = encodeURIComponent(process.env.DB_PASSWORD || 'postgres');
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const dbName = process.env.DB_NAME || 'postrichment';
  return `postgresql://${user}:${password}@${host}:${port}/${dbName}`;
}

module.exports = {
  getCrawlerConfig,
  buildCrawlerDatabaseUrl,
};
