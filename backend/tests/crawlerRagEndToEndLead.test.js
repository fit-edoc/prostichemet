require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { eq, inArray } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { businessProfiles, icpProfiles, crawlerPages, crmProspects } = require('../src/db/schema');
const { crawlAndExtractDomain } = require('../src/crawler/crawler');
const {
  indexCrawledPagesToChunks,
  embedIcpProfile,
  searchChunks,
} = require('../src/crawler/embedder');
const { scoreDomainAgainstIcp } = require('../src/crawler/scorer');
const { pickBestOutreachEmail, getDomainHasMx } = require('../src/crawler/extractor');

function buildLeadPayload({ workspaceId, icpProfileId, page, scoreResult }) {
  const bestEmail = pickBestOutreachEmail(page.emails || []);
  const domainHasMx = getDomainHasMx(page.emails || []);
  const signalDetails = Array.isArray(page.signals) ? page.signals : [];
  const signalStrings = signalDetails.map((s) => s.text).filter(Boolean);

  const evidenceQuotes = (scoreResult.verifiedEvidence || []).map((q) => ({
    quote: q,
    source_url: page.url,
  }));

  const brandName = (page.title || page.rootDomain)
    .split(/[|\-–—:]/)[0]
    .trim() || page.rootDomain;

  return {
    workspaceId,
    icpProfileId,
    companyName: brandName.slice(0, 120),
    ownerName: null,
    companySize: null,
    websiteLink: page.url,
    industry: null,
    location: scoreResult.locationDetected || null,
    contactName: null,
    contactTitle: null,
    contactEmail: bestEmail ? bestEmail.email : null,
    contactLinkedin: page.socialLinks?.linkedin || null,
    evidence: {
      trigger: signalStrings[0] || evidenceQuotes[0]?.quote || scoreResult.reason,
      painPointMatch: scoreResult.matchedCriteria?.join(', ') || scoreResult.companySummary,
      reason: scoreResult.reason,
      companyLinkedin: page.socialLinks?.linkedin || null,
      quotes: evidenceQuotes,
    },
    signals: signalStrings,
    signalDetails,
    status: 'New',
    score: Math.round((scoreResult.score || 0) * 100),
    source: 'scraper',
    domain: page.rootDomain,
    emailVerified: domainHasMx,
    icpScore: scoreResult.score,
    crawledAt: page.crawledAt || new Date(),
    lastVerifiedAt: new Date(),
    freshnessStatus: 'fresh',
    contentHash: page.contentHash,
  };
}

async function runEndToEndLeadTest() {
  const targetDomains = ['posthog.com', 'mintlify.com', 'axiom.co'];

  // 1. Crawler step (reuses normalized content_hash so unchanged pages don't re-write)
  console.log('[E2E] Step 1: Running crawler on', targetDomains.join(', '));
  const crawlResults = [];
  for (const d of targetDomains) {
    crawlResults.push(await crawlAndExtractDomain(d));
  }
  for (const cr of crawlResults) {
    assert.ok(['inserted', 'updated', 'unchanged'].includes(cr.status), `Crawl failed for ${cr.rootDomain}: ${cr.reason}`);
  }

  const pages = await db
    .select()
    .from(crawlerPages)
    .where(inArray(crawlerPages.rootDomain, targetDomains));
  assert.strictEqual(pages.length, targetDomains.length, 'All 3 domains must exist in crawler_pages');

  // 2. RAG / Vector Chunking + Retrieval step (768-dim Gemini embeddings, chunk_hash cache)
  console.log('[E2E] Step 2: Ensuring 768-dim crawler_chunks + embedding ScaleAgent AI ICP...');
  const indexStats = await indexCrawledPagesToChunks(pages);

  const [bpScale] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 7));
  const [icpScale] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 5));
  assert.ok(bpScale && icpScale, 'ScaleAgent AI profile (id=7) and ICP (id=5) required');

  const icpEmb = await embedIcpProfile(bpScale, icpScale);
  const retrievedByDomain = await searchChunks(icpEmb.embedding, {
    rootDomains: targetDomains,
    limitPerDomain: 4,
  });
  assert.strictEqual(retrievedByDomain.length, targetDomains.length, 'searchChunks must return all 3 target domains');

  // 3. ICP Scoring + Exact Evidence Verification step
  console.log('[E2E] Step 3: Scoring retrieved chunks with Gemini icpScorer...');
  const pageMap = new Map(pages.map((p) => [p.rootDomain, p]));
  const qualifiedLeads = [];
  const rejectedDomains = [];

  for (const item of retrievedByDomain) {
    const page = pageMap.get(item.rootDomain);
    const scoreResult = await scoreDomainAgainstIcp({
      workspaceId: bpScale.workspaceId,
      businessProfile: bpScale,
      icpProfile: icpScale,
      page,
      retrievedChunks: item.topChunks,
    });

    if (scoreResult.wouldPublish) {
      qualifiedLeads.push({
        diagnosticSimilarity: item.maxSimilarity,
        scoreResult,
        leadPayload: buildLeadPayload({
          workspaceId: bpScale.workspaceId,
          icpProfileId: icpScale.id,
          page,
          scoreResult,
        }),
      });
    } else {
      rejectedDomains.push({
        rootDomain: item.rootDomain,
        diagnosticSimilarity: item.maxSimilarity,
        fit: scoreResult.fit,
        score: scoreResult.score,
        rejectionReason: scoreResult.rejectionReason,
      });
    }
  }

  const outPath = path.join(__dirname, 'e2e-crawler-rag-lead.json');
  const draftOutput = {
    generatedAt: new Date().toISOString(),
    crawlResults: crawlResults.map((c) => ({ rootDomain: c.rootDomain, status: c.status, emailsCount: c.emailsCount, signalsCount: c.signalsCount })),
    indexStats,
    positiveProfile: { id: bpScale.id, companyName: bpScale.companyName, icpId: icpScale.id },
    qualifiedLeadsCount: qualifiedLeads.length,
    qualifiedLeads: qualifiedLeads.map((q) => ({
      diagnosticSimilarity: q.diagnosticSimilarity,
      lead: q.leadPayload,
    })),
    rejectedDomains,
  };
  fs.writeFileSync(outPath, JSON.stringify(draftOutput, null, 2), 'utf8');

  assert.ok(
    qualifiedLeads.length >= 1,
    `Expected at least 1 qualified lead from crawler + RAG + scorer, got 0. Rejections: ${JSON.stringify(rejectedDomains)}`
  );

  // Also verify negative control rejects posthog.com for mera profit (GST Delhi NCR)
  const [bpMera] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 11));
  const [icpMera] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 9));
  const meraEmb = await embedIcpProfile(bpMera, icpMera);
  const meraChunks = await searchChunks(meraEmb.embedding, {
    rootDomains: ['posthog.com'],
    limitPerDomain: 4,
  });
  const meraScore = await scoreDomainAgainstIcp({
    workspaceId: bpMera.workspaceId,
    businessProfile: bpMera,
    icpProfile: icpMera,
    page: pageMap.get('posthog.com'),
    retrievedChunks: meraChunks[0].topChunks,
  });
  assert.strictEqual(meraScore.wouldPublish, false, 'Negative control must reject posthog.com for GST Delhi NCR');

  // 4. Transactional crm_prospects insert + idempotent upsert check (rolled back so DB remains clean)
  const ROLLBACK_SENTINEL = 'E2E_ROLLBACK_SENTINEL';
  const dbVerifiedIds = [];
  try {
    await db.transaction(async (tx) => {
      for (const q of qualifiedLeads) {
        const [inserted] = await tx
          .insert(crmProspects)
          .values(q.leadPayload)
          .onConflictDoUpdate({
            target: [crmProspects.workspaceId, crmProspects.domain],
            targetWhere: require('drizzle-orm').sql`${crmProspects.domain} IS NOT NULL`,
            set: {
              icpScore: q.leadPayload.icpScore,
              score: q.leadPayload.score,
              lastVerifiedAt: new Date(),
            },
          })
          .returning();

        assert.strictEqual(inserted.source, 'scraper');
        assert.strictEqual(inserted.domain, q.leadPayload.domain);

        // Re-insert same domain to prove onConflictDoUpdate updates rather than duplicates
        const [updated] = await tx
          .insert(crmProspects)
          .values(q.leadPayload)
          .onConflictDoUpdate({
            target: [crmProspects.workspaceId, crmProspects.domain],
            targetWhere: require('drizzle-orm').sql`${crmProspects.domain} IS NOT NULL`,
            set: {
              icpScore: q.leadPayload.icpScore,
              score: q.leadPayload.score,
              lastVerifiedAt: new Date(),
            },
          })
          .returning();

        assert.strictEqual(updated.id, inserted.id, 'Upsert on (workspace_id, domain) must update same row');
        dbVerifiedIds.push(inserted.id);
      }
      throw new Error(ROLLBACK_SENTINEL);
    });
  } catch (err) {
    if (err.message !== ROLLBACK_SENTINEL) throw err;
  }

  const scraperCount = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  assert.strictEqual(scraperCount[0].cnt, 0, 'crm_prospects must remain clean (0 scraper rows) until Stage 5 approval');

  const output = {
    generatedAt: new Date().toISOString(),
    crawlResults: crawlResults.map((c) => ({ rootDomain: c.rootDomain, status: c.status, emailsCount: c.emailsCount, signalsCount: c.signalsCount })),
    indexStats,
    positiveProfile: { id: bpScale.id, companyName: bpScale.companyName, icpId: icpScale.id },
    qualifiedLeadsCount: qualifiedLeads.length,
    qualifiedLeads: qualifiedLeads.map((q) => ({
      diagnosticSimilarity: q.diagnosticSimilarity,
      lead: q.leadPayload,
    })),
    rejectedDomains,
    negativeControlCheck: {
      profile: bpMera.companyName,
      domain: 'posthog.com',
      wouldPublish: meraScore.wouldPublish,
      rejectionReason: meraScore.rejectionReason,
    },
    txUpsertVerifiedCount: dbVerifiedIds.length,
    crmProspectsScraperCountAfterRollback: scraperCount[0].cnt,
  };

  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), 'utf8');

  console.log('\n=== Qualified Leads Produced by Crawler + RAG + Scorer ===');
  console.table(
    qualifiedLeads.map((q) => ({
      company: q.leadPayload.companyName,
      domain: q.leadPayload.domain,
      sim: q.diagnosticSimilarity,
      score: q.leadPayload.score,
      email: q.leadPayload.contactEmail || '-',
      mx: q.leadPayload.emailVerified,
      linkedin: q.leadPayload.contactLinkedin || '-',
      signals: q.leadPayload.signals.length,
      quotes: q.leadPayload.evidence.quotes.length,
    }))
  );
  console.log('Negative control (mera profit vs posthog.com):', output.negativeControlCheck);
  console.log(`✔ E2E Crawler + RAG Lead test passed! Saved JSON: ${outPath}`);
}

runEndToEndLeadTest()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ E2E Crawler + RAG Lead test failed:', err);
    await client.end();
    process.exit(1);
  });
