require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const pLimit = require('p-limit');
const { eq, sql } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { businessProfiles, icpProfiles, crawlerPages, crmProspects } = require('../src/db/schema');
const {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  indexCrawledPagesToChunks,
  embedIcpProfile,
  searchChunks,
} = require('../src/crawler/embedder');
const { scoreDomainAgainstIcp } = require('../src/crawler/scorer');
const { pickBestOutreachEmail, getDomainHasMx } = require('../src/crawler/extractor');

function buildLeadRecord({ workspaceId, icpProfileId, page, scoreResult, diagnosticMaxSimilarity }) {
  const bestEmail = pickBestOutreachEmail(page.emails || []);
  const domainHasMx = getDomainHasMx(page.emails || []);
  const signalDetails = Array.isArray(page.signals) ? page.signals : [];
  const signalStrings = signalDetails.map((s) => s.text).filter(Boolean);
  const evidenceQuotes = (scoreResult.verifiedEvidence || []).map((q) => ({
    quote: q,
    source_url: page.url,
  }));

  const brandName =
    (page.title || page.rootDomain)
      .split(/[|\-–—:]/)[0]
      .trim() || page.rootDomain;

  return {
    diagnosticMaxSimilarity,
    tokensUsedForDomain: scoreResult.tokensUsed,
    modelUsed: scoreResult.modelUsed,
    lead: {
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
      socialLinks: page.socialLinks || {},
      phones: page.phones || [],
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
    },
  };
}

async function runCompanyPipeline({ bp, icp, pages }) {
  const limit = pLimit(2);
  const pageMap = new Map(pages.map((p) => [p.rootDomain, p]));

  const icpEmb = await embedIcpProfile(bp, icp);
  const rankedDomains = await searchChunks(icpEmb.embedding, { limitPerDomain: 4 });

  const evaluated = await Promise.all(
    rankedDomains.map((item) =>
      limit(async () => {
        const page = pageMap.get(item.rootDomain);
        const scoreResult = await scoreDomainAgainstIcp({
          workspaceId: bp.workspaceId,
          businessProfile: bp,
          icpProfile: icp,
          page,
          retrievedChunks: item.topChunks,
        });
        return { item, page, scoreResult };
      })
    )
  );

  const leads = [];
  const rejected = [];
  let totalTokensUsed = 0;

  for (const { item, page, scoreResult } of evaluated) {
    if (typeof scoreResult.tokensUsed === 'number') {
      totalTokensUsed += scoreResult.tokensUsed;
    }

    if (scoreResult.wouldPublish) {
      leads.push(
        buildLeadRecord({
          workspaceId: bp.workspaceId,
          icpProfileId: icp.id,
          page,
          scoreResult,
          diagnosticMaxSimilarity: item.maxSimilarity,
        })
      );
    } else {
      rejected.push({
        rootDomain: item.rootDomain,
        diagnosticMaxSimilarity: item.maxSimilarity,
        fit: scoreResult.fit,
        score: scoreResult.score,
        rejectionReason: scoreResult.rejectionReason,
        reason: scoreResult.reason,
        tokensUsed: scoreResult.tokensUsed,
      });
    }
  }

  return {
    businessProfile: {
      id: bp.id,
      workspaceId: bp.workspaceId,
      companyName: bp.companyName,
      industry: bp.industry,
      valueProposition: bp.valueProposition,
      targetAudience: bp.targetAudience,
      region: bp.region,
    },
    icpProfile: {
      id: icp.id,
      title: icp.title,
      targetIndustries: icp.targetIndustries,
      targetRoles: icp.targetRoles,
    },
    summary: {
      domainsEvaluated: evaluated.length,
      leadsQualifiedCount: leads.length,
      rejectedCount: rejected.length,
      totalScorerTokensUsed: totalTokensUsed,
      avgTokensPerDomain: evaluated.length ? Math.round(totalTokensUsed / evaluated.length) : 0,
    },
    leads,
    rejected,
  };
}

async function main() {
  const beforeScraper = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  assert.strictEqual(beforeScraper[0].cnt, 0, 'crm_prospects must start with 0 scraper rows');

  const pages = await db.select().from(crawlerPages);
  assert.strictEqual(pages.length, 18, `Expected 18 crawler_pages in pool, found ${pages.length}`);

  const indexStats = await indexCrawledPagesToChunks(pages);
  console.log('[Pipeline] Chunk index stats:', indexStats);

  // Load previous company profiles from DB
  const [bpScale] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 7));
  const [icpScale] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 5));
  assert.ok(bpScale && icpScale, 'ScaleAgent AI (bp=7, icp=5) must exist');

  const [bpMera] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 11));
  const [icpMera] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 9));
  assert.ok(bpMera && icpMera, 'mera profit (bp=11, icp=9) must exist');

  console.log('[Pipeline] Running ScaleAgent AI across all 18 crawled domains...');
  const scaleResult = await runCompanyPipeline({ bp: bpScale, icp: icpScale, pages });

  console.log('[Pipeline] Running mera profit (negative control) across all 18 crawled domains...');
  const meraResult = await runCompanyPipeline({ bp: bpMera, icp: icpMera, pages });

  // Verify transactional upsert for qualified leads (rolled back cleanly so crm_prospects stays untouched)
  const ROLLBACK_SENTINEL = 'RESULT_PIPELINE_ROLLBACK_SENTINEL';
  let txUpsertedCount = 0;
  try {
    await db.transaction(async (tx) => {
      for (const item of scaleResult.leads) {
        const { socialLinks, phones, ...dbRow } = item.lead;
        const [inserted] = await tx
          .insert(crmProspects)
          .values(dbRow)
          .onConflictDoUpdate({
            target: [crmProspects.workspaceId, crmProspects.domain],
            targetWhere: sql`${crmProspects.domain} IS NOT NULL`,
            set: {
              icpScore: dbRow.icpScore,
              score: dbRow.score,
              lastVerifiedAt: new Date(),
            },
          })
          .returning();
        assert.strictEqual(inserted.source, 'scraper');
        txUpsertedCount++;
      }
      throw new Error(ROLLBACK_SENTINEL);
    });
  } catch (err) {
    if (err.message !== ROLLBACK_SENTINEL) throw err;
  }

  assert.ok(scaleResult.leads.length >= 1, 'ScaleAgent AI must qualify at least 1 lead');
  assert.strictEqual(meraResult.leads.length, 0, 'mera profit negative control must qualify 0 leads');

  const afterScraper = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  assert.strictEqual(afterScraper[0].cnt, 0, 'crm_prospects must remain clean (0 scraper rows)');

  const finalReport = {
    generatedAt: new Date().toISOString(),
    embeddingModel: EMBEDDING_MODEL,
    embeddingDimensions: EMBEDDING_DIMENSIONS,
    indexStats,
    txUpsertVerifiedCount: txUpsertedCount,
    crmProspectsScraperCount: afterScraper[0].cnt,
    companies: {
      scaleAgentAI: scaleResult,
      meraProfitNegativeControl: meraResult,
    },
  };

  const outPath = path.join(__dirname, 'result.json');
  fs.writeFileSync(outPath, JSON.stringify(finalReport, null, 2), 'utf8');

  console.log('\n=== ScaleAgent AI Qualified Leads ===');
  console.table(
    scaleResult.leads.map((x) => ({
      company: x.lead.companyName,
      domain: x.lead.domain,
      sim: x.diagnosticMaxSimilarity,
      score: x.lead.score,
      email: x.lead.contactEmail || '-',
      mx: x.lead.emailVerified,
      signals: x.lead.signals.length,
      quotes: x.lead.evidence.quotes.length,
      tokens: x.tokensUsedForDomain,
    }))
  );
  console.log('ScaleAgent AI summary:', scaleResult.summary);
  console.log('mera profit summary:', meraResult.summary);
  console.log(`✔ Full E2E pipeline result saved to: ${outPath}`);
}

main()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ E2E result pipeline test failed:', err);
    await client.end();
    process.exit(1);
  });
