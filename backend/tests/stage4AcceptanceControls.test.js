require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const pLimit = require('p-limit');
const { eq } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { businessProfiles, icpProfiles, crawlerPages } = require('../src/db/schema');
const {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  indexCrawledPagesToChunks,
  embedIcpProfile,
  searchChunks,
} = require('../src/crawler/embedder');
const { scoreDomainAgainstIcp } = require('../src/crawler/scorer');
const { pickBestOutreachEmail, getDomainHasMx } = require('../src/crawler/extractor');

async function runControl({ label, bp, icp, pages, rankedDomains }) {
  const limit = pLimit(3);
  const pageByDomain = new Map(pages.map((p) => [p.rootDomain, p]));
  const simByDomain = new Map(rankedDomains.map((r) => [r.rootDomain, r]));

  const results = await Promise.all(
    pages.map((page) =>
      limit(async () => {
        const simInfo = simByDomain.get(page.rootDomain);
        const retrievedChunks = simInfo ? simInfo.topChunks : [];
        const scoreResult = await scoreDomainAgainstIcp({
          workspaceId: bp.workspaceId,
          businessProfile: bp,
          icpProfile: icp,
          page,
          retrievedChunks,
        });

        const bestEmail = pickBestOutreachEmail(page.emails || []);
        const domainHasMx = getDomainHasMx(page.emails || []);

        return {
          rootDomain: page.rootDomain,
          diagnosticMaxSimilarity: simInfo ? simInfo.maxSimilarity : 0,
          diagnosticAvgSimilarity: simInfo ? simInfo.avgTopSimilarity : 0,
          fit: scoreResult.fit,
          geminiScore: scoreResult.score,
          wouldPublish: scoreResult.wouldPublish,
          rejectionReason: scoreResult.rejectionReason,
          verifiedEvidence: scoreResult.verifiedEvidence,
          droppedEvidenceCount: scoreResult.droppedEvidence ? scoreResult.droppedEvidence.length : 0,
          locationDetected: scoreResult.locationDetected,
          exclusionTriggered: scoreResult.exclusionTriggered,
          modelUsed: scoreResult.modelUsed,
          reason: scoreResult.reason,
          // Signals and email suitability reported separately (gates/tie-breakers, never inflate fit)
          signalsCount: Array.isArray(page.signals) ? page.signals.length : 0,
          outreachSuitableEmail: bestEmail ? bestEmail.email : null,
          outreachSuitability: bestEmail ? bestEmail.outreach_suitability : null,
          domainHasMx,
        };
      })
    )
  );

  results.sort((a, b) => b.diagnosticMaxSimilarity - a.diagnosticMaxSimilarity);
  console.log(`[Control: ${label}] Published=${results.filter((r) => r.wouldPublish).length}/${results.length}`);
  return results;
}

function compareRuns(run1, run2) {
  const map2 = new Map(run2.map((r) => [r.rootDomain, r]));
  const diffs = [];
  for (const r1 of run1) {
    const r2 = map2.get(r1.rootDomain);
    if (!r2 || r1.wouldPublish !== r2.wouldPublish || r1.fit !== r2.fit) {
      diffs.push({
        rootDomain: r1.rootDomain,
        run1Fit: r1.fit,
        run1Publish: r1.wouldPublish,
        run1Score: r1.geminiScore,
        run2Fit: r2?.fit,
        run2Publish: r2?.wouldPublish,
        run2Score: r2?.geminiScore,
      });
    }
  }
  return diffs;
}

function computeSeparation(results) {
  const accepted = results.filter((r) => r.wouldPublish);
  const rejected = results.filter((r) => !r.wouldPublish);
  const minAcceptedSimilarity =
    accepted.length > 0 ? Math.min(...accepted.map((a) => a.diagnosticMaxSimilarity)) : null;
  const maxRejectedSimilarity =
    rejected.length > 0 ? Math.max(...rejected.map((r) => r.diagnosticMaxSimilarity)) : null;
  const gap =
    minAcceptedSimilarity !== null && maxRejectedSimilarity !== null
      ? Number((minAcceptedSimilarity - maxRejectedSimilarity).toFixed(4))
      : null;

  return {
    acceptedCount: accepted.length,
    rejectedCount: rejected.length,
    minAcceptedSimilarity,
    maxRejectedSimilarity,
    gap,
    cleanSeparation: gap !== null ? gap > 0 : null,
  };
}

async function main() {
  const beforeScraper = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  assert.strictEqual(beforeScraper[0].cnt, 0, 'crm_prospects must start with 0 scraper rows');

  const pages = await db.select().from(crawlerPages);
  assert.strictEqual(pages.length, 18, `Expected 18 crawler_pages in pool, found ${pages.length}`);

  // 1. Chunk & embed all 18 crawler_pages using Gemini gemini-embedding-001 (768 dims) + chunk_hash cache
  console.log(`[Stage 4] Indexing ${pages.length} domains into crawler_chunks via ${EMBEDDING_MODEL} (${EMBEDDING_DIMENSIONS} dims)...`);
  const indexStats1 = await indexCrawledPagesToChunks(pages);
  console.log('[Stage 4] Index pass 1:', indexStats1);

  // Verify chunk_hash cache on pass 2 (should have 0 Gemini embed calls)
  const indexStats2 = await indexCrawledPagesToChunks(pages);
  console.log('[Stage 4] Index pass 2 (cache check):', indexStats2);
  assert.strictEqual(indexStats2.geminiEmbedCalls, 0, 'chunk_hash cache must prevent duplicate Gemini embed calls');

  const chunkCountRow = await client`SELECT COUNT(*)::int AS cnt FROM crawler_chunks`;
  assert.ok(chunkCountRow[0].cnt > 0, 'crawler_chunks must be persisted');

  // 2. Load Negative Control (mera profit, id=11) & Positive Control (ScaleAgent AI, id=7)
  const [bpMera] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 11));
  const [icpMera] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 9));
  assert.ok(bpMera && icpMera, 'mera profit profile (id=11) and ICP (id=9) must exist');

  const [bpScale] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 7));
  const [icpScale] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 5));
  assert.ok(bpScale && icpScale, 'ScaleAgent AI profile (id=7) and ICP (id=5) must exist');

  // 3. Embed ICP texts (no knowledge_base docs!) & rank via searchChunks()
  const meraIcpEmb = await embedIcpProfile(bpMera, icpMera);
  const meraRanked = await searchChunks(meraIcpEmb.embedding, { limitPerDomain: 4 });

  const scaleIcpEmb = await embedIcpProfile(bpScale, icpScale);
  const scaleRanked = await searchChunks(scaleIcpEmb.embedding, { limitPerDomain: 4 });

  // 4. Negative Control: Run twice
  console.log('\n[Stage 4] Running Negative Control (mera profit) - Run 1...');
  const meraRun1 = await runControl({
    label: 'mera profit #1',
    bp: bpMera,
    icp: icpMera,
    pages,
    rankedDomains: meraRanked,
  });

  console.log('[Stage 4] Running Negative Control (mera profit) - Run 2...');
  const meraRun2 = await runControl({
    label: 'mera profit #2',
    bp: bpMera,
    icp: icpMera,
    pages,
    rankedDomains: meraRanked,
  });

  const meraDiffs = compareRuns(meraRun1, meraRun2);
  assert.strictEqual(
    meraRun1.filter((r) => r.wouldPublish).length,
    0,
    'Negative control (mera profit) Run 1 must publish 0 leads'
  );
  assert.strictEqual(
    meraRun2.filter((r) => r.wouldPublish).length,
    0,
    'Negative control (mera profit) Run 2 must publish 0 leads'
  );

  // 5. Positive Control: Run twice
  console.log('\n[Stage 4] Running Positive Control (ScaleAgent AI) - Run 1...');
  const scaleRun1 = await runControl({
    label: 'ScaleAgent AI #1',
    bp: bpScale,
    icp: icpScale,
    pages,
    rankedDomains: scaleRanked,
  });

  console.log('[Stage 4] Running Positive Control (ScaleAgent AI) - Run 2...');
  const scaleRun2 = await runControl({
    label: 'ScaleAgent AI #2',
    bp: bpScale,
    icp: icpScale,
    pages,
    rankedDomains: scaleRanked,
  });

  const scaleDiffs = compareRuns(scaleRun1, scaleRun2);
  const scaleSeparationRun1 = computeSeparation(scaleRun1);
  const scaleSeparationRun2 = computeSeparation(scaleRun2);

  // 6. Verify ai_runs grouped by agent_name and confirm 0 crm_prospects with source='scraper'
  const aiRunsByAgent = await client`
    SELECT agent_name, model, COUNT(*)::int AS count
    FROM ai_runs
    GROUP BY agent_name, model
    ORDER BY agent_name, model
  `;
  const afterScraper = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  assert.strictEqual(afterScraper[0].cnt, 0, 'No rows may be inserted into crm_prospects with source=scraper');

  const report = {
    generatedAt: new Date().toISOString(),
    embeddingModel: EMBEDDING_MODEL,
    embeddingDimensions: EMBEDDING_DIMENSIONS,
    crawlerChunksCount: chunkCountRow[0].cnt,
    indexingStats: {
      pass1: indexStats1,
      pass2CacheCheck: indexStats2,
    },
    poolInfo: {
      totalDomainsInPool: pages.length,
      missingFromPrevious19: {
        domain: 'render.com',
        reason: 'In the pre-fix crawl, raw <script> text inflated clean_text past 80 chars. After Stage 3 fixed script/style stripping, render.com returned empty_or_thin_homepage (<80 chars visible static HTML) and was skipped alongside notion.so (redirected_to_external_domain:notion.com).',
      },
    },
    negativeControl: {
      businessProfile: { id: bpMera.id, companyName: bpMera.companyName, industry: bpMera.industry, region: bpMera.region },
      icpTextEmbedded: meraIcpEmb.icpText,
      run1PublishedCount: meraRun1.filter((r) => r.wouldPublish).length,
      run2PublishedCount: meraRun2.filter((r) => r.wouldPublish).length,
      run1ToRun2Diffs: meraDiffs,
      separation: computeSeparation(meraRun1),
      domains: meraRun1,
    },
    positiveControl: {
      businessProfile: { id: bpScale.id, companyName: bpScale.companyName, industry: bpScale.industry, region: bpScale.region },
      icpTextEmbedded: scaleIcpEmb.icpText,
      run1PublishedCount: scaleRun1.filter((r) => r.wouldPublish).length,
      run2PublishedCount: scaleRun2.filter((r) => r.wouldPublish).length,
      run1ToRun2Diffs: scaleDiffs,
      separationRun1: scaleSeparationRun1,
      separationRun2: scaleSeparationRun2,
      acceptedLeadsRun1: scaleRun1.filter((r) => r.wouldPublish).map((r) => ({
        rootDomain: r.rootDomain,
        diagnosticMaxSimilarity: r.diagnosticMaxSimilarity,
        geminiScore: r.geminiScore,
        fit: r.fit,
        verifiedEvidence: r.verifiedEvidence,
        outreachSuitableEmail: r.outreachSuitableEmail,
        domainHasMx: r.domainHasMx,
        signalsCount: r.signalsCount,
      })),
      domains: scaleRun1,
    },
    aiRunsByAgent,
    crmProspectsScraperCount: afterScraper[0].cnt,
  };

  const outPath = path.join(__dirname, 'stage4-acceptance-report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n=== Negative Control (mera profit) Top 5 Similarities & Rejections ===');
  console.table(meraRun1.map((r) => ({
    domain: r.rootDomain,
    sim: r.diagnosticMaxSimilarity,
    fit: r.fit,
    score: r.geminiScore,
    publish: r.wouldPublish,
    rejection: r.rejectionReason,
    mx: r.domainHasMx,
  })));

  console.log('\n=== Positive Control (ScaleAgent AI) Results ===');
  console.table(scaleRun1.map((r) => ({
    domain: r.rootDomain,
    sim: r.diagnosticMaxSimilarity,
    fit: r.fit,
    score: r.geminiScore,
    publish: r.wouldPublish,
    rejection: r.rejectionReason || '-',
    quotes: r.verifiedEvidence.length,
    dropped: r.droppedEvidenceCount,
    mx: r.domainHasMx,
  })));

  console.log('\n=== Separation & Stability ===');
  console.log('ScaleAgent AI Run 1 separation:', scaleSeparationRun1);
  console.log('ScaleAgent AI Run 2 separation:', scaleSeparationRun2);
  console.log('Negative control Run 1 vs Run 2 diffs:', meraDiffs.length, meraDiffs);
  console.log('Positive control Run 1 vs Run 2 diffs:', scaleDiffs.length, scaleDiffs);
  console.log('ai_runs grouped by agent_name:', aiRunsByAgent);
  console.log('crm_prospects with source="scraper":', afterScraper[0].cnt);
  console.log('Saved report:', outPath);
}

main()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ Stage 4 acceptance controls failed:', err);
    await client.end();
    process.exit(1);
  });
