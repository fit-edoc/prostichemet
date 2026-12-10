require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { eq } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { crawlerPages, crmProspects } = require('../src/db/schema');
const { indexCrawledPagesToChunks, embedIcpProfile, searchChunks } = require('../src/crawler/embedder');
const { scoreDomainAgainstIcp } = require('../src/crawler/scorer');
const { dedupeCandidateDomains, getWorkspaceExistingKeys, isDuplicateLeadCandidate } = require('../src/crawler/dedupe');

const WISESHIFT_BUSINESS = {
  id: 12,
  workspaceId: 1,
  companyName: 'WISESHIFT STUDIO',
  website: 'https://wiseshiftstudio.space',
  industry: 'Web Agency & Custom SaaS Development Studio',
  valueProposition:
    'Builds custom web applications, headless e-commerce storefronts, SaaS platforms, and conversion-focused digital flagships with direct founder execution.',
  productDescription:
    'Web agency and SaaS studio delivering custom Next.js storefronts, CRM/SaaS web platforms, and high-converting digital experiences.',
  targetAudience: 'Founders, CEOs, D2C Brands, Tech Startups, and Growth Teams',
  typicalCustomer: 'D2C retail brands, growing SaaS startups, and consumer businesses',
  region: 'Delhi NCR',
};

const WISESHIFT_ICP = {
  id: 13,
  workspaceId: 1,
  businessProfileId: 12,
  title: 'Delhi NCR D2C Brands, SaaS Startups & Digital Businesses',
  targetIndustries: [
    'D2C & Modern Digital Retail Brands',
    'B2B SaaS & Tech-Enabled Startups',
    'Consumer Brands & E-Commerce',
    'Digital Agencies & Tech Services',
  ],
  targetRoles: ['Founder', 'CEO', 'Head of Growth', 'E-Commerce Director', 'VP Marketing'],
  companySize: ['1-50 employees (Startup/SMB)', '51-500 employees (Growth/Mid-Market)', '500+ (Enterprise)'],
  painPoints: [
    'Outdated web templates and slow storefront UX reducing online conversions',
    'Need custom SaaS dashboards, web portals, or high-performing digital experiences',
    'Scaling D2C e-commerce or digital customer acquisition in Delhi NCR',
  ],
};

function pickBestEmailForPreview(emails) {
  if (!Array.isArray(emails) || emails.length === 0) return null;
  const eligible = emails.filter((e) => e.outreach_suitability !== 'never');
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => {
    const rank = { good: 0, low: 1, never: 2 };
    return (rank[a.outreach_suitability] ?? 9) - (rank[b.outreach_suitability] ?? 9);
  });
  return eligible[0];
}

async function runWiseshiftPipelineTest() {
  const allPages = await db.select().from(crawlerPages);
  assert.ok(allPages.length >= 25, `Expected >= 25 crawled pages in DB, got ${allPages.length}`);

  // 1. Deduplication & self-domain exclusion check
  const rawDomains = allPages.map((p) => p.rootDomain);
  const dedupeResult = await dedupeCandidateDomains(rawDomains, 1, {
    excludeDomains: ['https://wiseshiftstudio.space'],
  });
  assert.ok(
    dedupeResult.skipped.some((s) => s.rootDomain === 'wiseshiftstudio.space' && s.reason === 'self_or_excluded_domain'),
    'Expected wiseshiftstudio.space to be excluded as seller self-domain'
  );

  const candidatePages = allPages.filter((p) => dedupeResult.accepted.includes(p.rootDomain));
  const existingKeys = await getWorkspaceExistingKeys(1);

  // 2. Index chunks into crawler_chunks (reusing chunk_hash cache for existing pages, embedding new/updated ones)
  const indexStats = await indexCrawledPagesToChunks(candidatePages);

  // 3. Embed ICP profile & rank via searchChunks()
  const { icpText, embedding: icpEmbedding, cached: icpCached } = await embedIcpProfile(
    WISESHIFT_BUSINESS,
    WISESHIFT_ICP
  );
  const ranked = await searchChunks(icpEmbedding, {
    rootDomains: dedupeResult.accepted,
    limitPerDomain: 4,
  });
  const rankMap = new Map(ranked.map((r) => [r.rootDomain, r]));

  const publishedLeads = [];
  const rejectedDomains = [];
  const allEvaluations = [];
  let totalTokensUsed = 0;

  // 4. Score all candidate domains against WISESHIFT STUDIO (Delhi NCR)
  for (let i = 0; i < candidatePages.length; i++) {
    const page = candidatePages[i];
    const ranking = rankMap.get(page.rootDomain);
    const retrievedChunks = ranking ? ranking.topChunks : [];
    const bestEmail = pickBestEmailForPreview(page.emails);
    const dupCheck = isDuplicateLeadCandidate(
      { domain: page.rootDomain, companyName: page.companyName || page.title },
      existingKeys
    );

    let scoreRes;
    if (dupCheck.duplicate) {
      scoreRes = {
        wouldPublish: false,
        rejectionReason: dupCheck.reason,
        fit: 'none',
        score: 0,
        tokensUsed: 0,
        matchedCriteria: [],
        evidence: [],
        locationDetected: page.hqLocation || null,
        industryDetected: null,
        reason: dupCheck.reason,
      };
    } else {
      scoreRes = await scoreDomainAgainstIcp({
        workspaceId: 1,
        businessProfile: WISESHIFT_BUSINESS,
        icpProfile: WISESHIFT_ICP,
        page,
        retrievedChunks,
      });
    }

    totalTokensUsed += scoreRes.tokensUsed || 0;

    const record = {
      rootDomain: page.rootDomain,
      companyName: page.companyName || page.title,
      hqLocation: page.hqLocation || null,
      locationDetected: scoreRes.locationDetected || null,
      industryDetected: scoreRes.industryDetected || null,
      maxSimilarity: ranking ? ranking.maxSimilarity : 0,
      fit: scoreRes.fit,
      score: scoreRes.score,
      wouldPublish: scoreRes.wouldPublish,
      rejectionReason: scoreRes.rejectionReason || null,
      matchedCriteria: scoreRes.matchedCriteria || [],
      evidence: scoreRes.verifiedEvidence || [],
      reason: scoreRes.reason || '',
      reasonAuditFlagged: Boolean(scoreRes.reasonAudit?.hasUnverifiedClaims),
      reasonAuditDetails: scoreRes.reasonAudit || null,
      contactEmail: bestEmail ? bestEmail.email : null,
      noEmail: !bestEmail,
      domainHasMx: bestEmail ? Boolean(bestEmail.domain_has_mx) : null,
      emailSuitability: bestEmail ? bestEmail.outreach_suitability : null,
      socialLinkedin: page.socialLinks?.linkedin || null,
      tokensUsed: scoreRes.tokensUsed || 0,
      modelUsed: scoreRes.modelUsed || null,
    };

    allEvaluations.push(record);

    if (scoreRes.wouldPublish) {
      publishedLeads.push({
        id: publishedLeads.length + 1,
        workspaceId: 1,
        icpId: WISESHIFT_ICP.id,
        companyName: record.companyName,
        websiteLink: page.url || `https://${page.rootDomain}`,
        domain: page.rootDomain,
        contactEmail: record.contactEmail,
        noEmail: record.noEmail,
        emailVerified: record.domainHasMx,
        domainHasMx: record.domainHasMx,
        contactLinkedin: record.socialLinkedin,
        icpScore: Math.round(scoreRes.score * 100),
        fit: scoreRes.fit,
        matchedCriteria: record.matchedCriteria,
        evidence: record.evidence,
        hqLocation: record.locationDetected || record.hqLocation,
        industryDetected: record.industryDetected,
        source: 'scraper',
        status: 'new',
      });
    } else {
      rejectedDomains.push(record);
    }

    if (i < candidatePages.length - 1) {
      await new Promise((r) => setTimeout(r, 1200));
    }
  }

  // 5. Verify zero scraper leaks in crm_prospects
  const [{ cnt: scraperRowsInDb }] = await client.unsafe
    ? await (async () => {
        const rows = await db.select().from(crmProspects).where(eq(crmProspects.source, 'scraper'));
        return [{ cnt: rows.length }];
      })()
    : [{ cnt: 0 }];
  assert.strictEqual(scraperRowsInDb, 0, 'crm_prospects must keep 0 source=scraper rows');

  // 6. Assertions on geography & edge cases
  const usSgLeaks = publishedLeads.filter((l) =>
    [
      'linear.app',
      'supabase.com',
      'resend.com',
      'vercel.com',
      'raycast.com',
      'stripe.com',
      'cal.com',
      'loom.com',
      'mintlify.com',
      'retool.com',
      'planetscale.com',
      'fly.io',
      'figma.com',
      'clerk.com',
      'axiom.co',
      'dub.co',
      'trigger.dev',
      'posthog.com',
    ].includes(l.domain)
  );
  assert.strictEqual(
    usSgLeaks.length,
    0,
    `Expected 0 US/SG leads published for Delhi NCR, got: ${JSON.stringify(usSgLeaks)}`
  );

  const report = {
    seller: {
      companyName: WISESHIFT_BUSINESS.companyName,
      website: WISESHIFT_BUSINESS.website,
      businessModel: WISESHIFT_BUSINESS.industry,
      targetGeography: WISESHIFT_BUSINESS.region,
      icpQueryText: icpText,
      icpEmbeddingCached: icpCached,
    },
    poolSummary: {
      totalCrawledPages: allPages.length,
      excludedByDedupe: dedupeResult.skipped,
      candidatesScored: candidatePages.length,
      indexStats,
      publishedCount: publishedLeads.length,
      rejectedCount: rejectedDomains.length,
      totalGeminiScorerTokens: totalTokensUsed,
      crmScraperRowsInDb: scraperRowsInDb,
    },
    publishedLeads,
    rejectedSummary: rejectedDomains.map((r) => ({
      rootDomain: r.rootDomain,
      companyName: r.companyName,
      hqLocation: r.hqLocation,
      locationDetected: r.locationDetected,
      fit: r.fit,
      score: r.score,
      maxSimilarity: r.maxSimilarity,
      rejectionReason: r.rejectionReason,
      reason: r.reason,
    })),
    allEvaluations,
  };

  const outPath = path.join(__dirname, 'wiseshift-ncr-result.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  console.log('=== WISESHIFT STUDIO (wiseshiftstudio.space -> Delhi NCR) PIPELINE SUMMARY ===');
  console.log(JSON.stringify(report.poolSummary, null, 2));
  console.log('Published Leads:', publishedLeads.map((l) => `${l.companyName} (${l.domain}) [${l.hqLocation}] score=${l.icpScore} email=${l.contactEmail || 'null'}`));
  console.log('Non-US/SG Rejections:', rejectedDomains.filter((r) => ['rategain.com', 'browserstack.com', 'infeedo.ai', 'peoplestrong.com', 'shiprocket.in', 'sleepyowl.co', 'thedermaco.com', 'bombayshavingcompany.com', 'wingify.com'].includes(r.rootDomain)).map((r) => `${r.rootDomain}: fit=${r.fit} score=${r.score} hq=${r.hqLocation}/${r.locationDetected} reason=${r.rejectionReason}`));
  console.log('Report saved to:', outPath);

  await client.end();
}

runWiseshiftPipelineTest().catch(async (err) => {
  console.error('Test failed:', err);
  await client.end().catch(() => {});
  process.exit(1);
});
