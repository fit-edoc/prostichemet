require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { desc } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { crmProspects, crawlerPages } = require('../src/db/schema');
const ragService = require('../src/services/ragService');
const llmProvider = require('../src/services/llm');

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function testFetchAndCleaningGate() {
  // 1. Confirm Stage 4 table crawler_chunks is completely empty (0 rows) and no scraper leads exist
  const chunkCount = await client`SELECT COUNT(*)::int AS cnt FROM crawler_chunks`;
  assert.strictEqual(chunkCount[0].cnt, 0, 'crawler_chunks must remain empty (0 rows) until Stage 4');

  const scraperProspects = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  assert.strictEqual(scraperProspects[0].cnt, 0, 'No scraper leads may be in crm_prospects in Stage 3');

  // 2. Fetch all cleaned crawler_pages rows via Drizzle
  const pages = await db.select().from(crawlerPages).orderBy(desc(crawlerPages.crawledAt));
  assert.ok(pages.length > 0, 'crawler_pages must contain fetched domains');

  for (const p of pages) {
    assert.ok(typeof p.cleanText === 'string' && p.cleanText.length >= 80, `${p.rootDomain} cleanText too short`);
    assert.ok(typeof p.textLength === 'number' && p.textLength >= p.cleanText.length, `${p.rootDomain} textLength missing`);
    assert.ok(!p.cleanText.includes('"@context":"https://schema.org"'), `${p.rootDomain} leaked JSON-LD`);
    assert.ok(!p.cleanText.includes('document.documentElement'), `${p.rootDomain} leaked inline JS`);

    if (Array.isArray(p.emails)) {
      for (const e of p.emails) {
        assert.strictEqual(e.verified, undefined, `${p.rootDomain} email must not expose verified field`);
        assert.ok(typeof e.domain_has_mx === 'boolean', `${p.rootDomain} email must have domain_has_mx`);
        assert.ok(['mailto', 'visible_text'].includes(e.found_in));
        assert.ok(['role', 'personal', 'freemail'].includes(e.classification));
        assert.ok(['good', 'low', 'never'].includes(e.outreach_suitability));
      }
    }

    if (Array.isArray(p.signals)) {
      for (const s of p.signals) {
        assert.ok(s.text.length <= 200, `${p.rootDomain} signal exceeded 200 chars`);
        assert.ok(!/\\"|":\s*\{/.test(s.text), `${p.rootDomain} signal leaked JSON fragment: ${s.text}`);
        assert.ok(!/SOC 2|ISO 27001|HIPAA|experiments/i.test(s.text), `${p.rootDomain} signal leaked banned boilerplate: ${s.text}`);
      }
    }
  }

  // 3. Existing knowledge_base RAG check (uses llmProvider.embed 128-dim local hashing)
  const kbDocs = await ragService.retrieveContext('B2B SaaS outbound pipeline hiring signals cold email', null, 4);
  assert.ok(kbDocs.length > 0, 'knowledge_base retrieval must return docs');

  // 4. Stage 4 Gate check (in-memory only, NO writes to crawler_chunks, NO Gemini calls):
  // Using llmProvider.embed (128-dim local bag-of-words hashing), cleaned posthog.com must rank #1
  const gateQuery = 'product analytics session replay feature flags error tracking';
  const queryVec = await llmProvider.embed(gateQuery);

  const scoredPages = await Promise.all(
    pages.map(async (p) => {
      const vec = await llmProvider.embed(`${p.title || ''} ${p.cleanText.slice(0, 4000)}`);
      return {
        rootDomain: p.rootDomain,
        similarity: Number(cosineSimilarity(queryVec, vec).toFixed(4)),
      };
    })
  );
  scoredPages.sort((a, b) => b.similarity - a.similarity);

  assert.strictEqual(
    scoredPages[0].rootDomain,
    'posthog.com',
    `Stage 4 gate failed: expected posthog.com first, got ${scoredPages[0].rootDomain} (${JSON.stringify(scoredPages.slice(0, 5))})`
  );

  // Append gate & embedder verification into crawler-verification-report.json if it exists
  const reportPath = path.join(__dirname, 'crawler-verification-report.json');
  if (fs.existsSync(reportPath)) {
    const existingReport = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    existingReport.stage4GateCheck = {
      embedderUsed: 'llmProvider.embed (local 128-dim bag-of-words feature hashing, zero Gemini calls)',
      crawlerChunksRowCount: chunkCount[0].cnt,
      query: gateQuery,
      top5Ranked: scoredPages.slice(0, 5),
      posthogRankedFirst: scoredPages[0].rootDomain === 'posthog.com',
    };
    fs.writeFileSync(reportPath, JSON.stringify(existingReport, null, 2), 'utf8');
  }

  const existingProspects = await db.select({ id: crmProspects.id }).from(crmProspects).limit(1);
  assert.ok(Array.isArray(existingProspects));

  console.log(
    `✔ Fetch & cleaning gate passed (${pages.length} cleaned crawler_pages, 0 crawler_chunks, posthog.com ranked #1 at ${scoredPages[0].similarity})`
  );
}

testFetchAndCleaningGate()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ Fetch & cleaning gate test failed:', err);
    await client.end();
    process.exit(1);
  });
