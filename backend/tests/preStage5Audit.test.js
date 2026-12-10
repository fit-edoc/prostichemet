require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const pLimit = require('p-limit');
const cheerio = require('cheerio');
const { eq } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { businessProfiles, icpProfiles, crawlerPages } = require('../src/db/schema');
const { embedIcpProfile, searchChunks } = require('../src/crawler/embedder');
const { scoreDomainAgainstIcp } = require('../src/crawler/scorer');
const {
  pickBestOutreachEmail,
  getDomainHasMx,
  extractSocialLinksWithProvenance,
  discoverSubpageLinks,
} = require('../src/crawler/extractor');
const { getCrawlerConfig } = require('../src/crawler/config');

async function resolveLinkedinProvenance(page) {
  const targetUrl = page.socialLinks?.linkedin;
  if (!targetUrl) {
    return { url: null, found_in: null, page_url: null, snippet: null };
  }

  const cfg = getCrawlerConfig();
  const origin = new URL(page.url).origin;
  const candidateUrls = [page.url, `${origin}/about`, `${origin}/contact`];

  for (const url of candidateUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': cfg.userAgent, Accept: 'text/html' },
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const html = await res.text();
      const $ = cheerio.load(html);

      const sameAsUrls = [];
      $('script[type="application/ld+json"]').each((_, el) => {
        try {
          const parsed = JSON.parse($(el).html() || '{}');
          const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
          for (const item of items) {
            if (Array.isArray(item?.sameAs)) sameAsUrls.push(...item.sameAs);
            else if (typeof item?.sameAs === 'string') sameAsUrls.push(item.sameAs);
          }
        } catch {
          // ignore
        }
      });

      const { provenance } = extractSocialLinksWithProvenance($, url, page.rootDomain, sameAsUrls);
      if (provenance.linkedin) {
        return provenance.linkedin;
      }

      if (url === page.url) {
        const linked = discoverSubpageLinks($, url, page.rootDomain);
        if (linked.about && !candidateUrls.includes(linked.about)) candidateUrls.push(linked.about);
        if (linked.contact && !candidateUrls.includes(linked.contact)) candidateUrls.push(linked.contact);
      }
    } catch {
      // ignore timeout
    } finally {
      clearTimeout(timer);
    }
  }

  // Never construct URLs if not found on live HTML; strip unverified URL
  return { url: null, found_in: null, page_url: null, snippet: 'not_found_on_recheck_stripped' };
}

function buildApiLeadShape({ fakeId, workspaceId, icpProfileId, page, scoreResult, linkedinProv }) {
  const bestEmail = pickBestOutreachEmail(page.emails || []);
  const domainHasMx = getDomainHasMx(page.emails || []);
  const signalDetails = Array.isArray(page.signals) ? page.signals : [];
  const signalStrings = signalDetails.map((s) => s.text).filter(Boolean);

  const evidenceQuotes = (scoreResult.verifiedEvidence || []).map((e) => ({
    criterion: e.criterion,
    quote: e.quote,
    source_url: page.url,
  }));

  const brandName =
    (page.title || page.rootDomain).split(/[|\-–—:]/)[0].trim() || page.rootDomain;

  const contactLinkedin = linkedinProv?.url || null;
  const nowIso = new Date().toISOString();

  // Exact GET /api/crm/leads row shape (crm_prospects schema)
  return {
    id: fakeId,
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
    contactLinkedin,
    evidence: {
      trigger: signalStrings[0] || evidenceQuotes[0]?.quote || scoreResult.reason,
      matched_criteria: scoreResult.matchedCriteria,
      reason: scoreResult.reason,
      companyLinkedin: contactLinkedin,
      quotes: evidenceQuotes,
    },
    signals: signalStrings,
    status: 'New',
    score: Math.round((scoreResult.score || 0) * 100),
    source: 'scraper',
    domain: page.rootDomain,
    emailVerified: domainHasMx, // domain_has_mx semantics ("Domain can receive mail")
    noEmail: !bestEmail,
    icpScore: scoreResult.score,
    crawledAt: page.crawledAt ? new Date(page.crawledAt).toISOString() : nowIso,
    lastVerifiedAt: page.crawledAt ? new Date(page.crawledAt).toISOString() : nowIso, // Only changes on actual page re-fetch
    freshnessStatus: 'fresh',
    contentHash: page.contentHash,
    signalDetails,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function computeScoreDistribution(results) {
  const buckets = {
    below_0_4: 0,
    between_0_4_and_0_74: 0,
    between_0_75_and_0_84: 0,
    gte_0_85: 0,
  };
  for (const r of results) {
    if (r.score < 0.4) buckets.below_0_4++;
    else if (r.score < 0.75) buckets.between_0_4_and_0_74++;
    else if (r.score < 0.85) buckets.between_0_75_and_0_84++;
    else buckets.gte_0_85++;
  }
  const scores = results.map((r) => r.score);
  return {
    total: results.length,
    min: Math.min(...scores),
    max: Math.max(...scores),
    mean: Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(4)),
    buckets,
    majorityAtOrAbove85: buckets.gte_0_85 > results.length / 2,
  };
}

async function evaluatePool({ bp, icp, pages }) {
  const limit = pLimit(2);
  const pageMap = new Map(pages.map((p) => [p.rootDomain, p]));
  const icpEmb = await embedIcpProfile(bp, icp);
  const ranked = await searchChunks(icpEmb.embedding, { limitPerDomain: 4 });

  const results = await Promise.all(
    ranked.map((item) =>
      limit(async () => {
        const page = pageMap.get(item.rootDomain);
        const s = await scoreDomainAgainstIcp({
          workspaceId: bp.workspaceId,
          businessProfile: bp,
          icpProfile: icp,
          page,
          retrievedChunks: item.topChunks,
        });
        return {
          rootDomain: item.rootDomain,
          diagnosticSimilarity: item.maxSimilarity,
          fit: s.fit,
          score: s.score,
          wouldPublish: s.wouldPublish,
          rejectionReason: s.rejectionReason,
          matchedCriteria: s.matchedCriteria,
          verifiedEvidence: s.verifiedEvidence,
          droppedEvidence: s.droppedEvidence,
          reason: s.reason,
          reasonAudit: s.reasonAudit,
          locationDetected: s.locationDetected,
          modelUsed: s.modelUsed,
          tokensUsed: s.tokensUsed,
        };
      })
    )
  );

  return results;
}

async function main() {
  const pages = await db.select().from(crawlerPages);
  assert.strictEqual(pages.length, 18, `Expected 18 crawler_pages, got ${pages.length}`);
  const pageMap = new Map(pages.map((p) => [p.rootDomain, p]));

  const [bpScale] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 7));
  const [icpScale] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 5));
  const [bpMera] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 11));
  const [icpMera] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 9));

  console.log('[Audit] Running ScaleAgent AI Run 1 across all 18 domains...');
  const scaleRun1 = await evaluatePool({ bp: bpScale, icp: icpScale, pages });

  console.log('[Audit] Running ScaleAgent AI Run 2 across all 18 domains...');
  const scaleRun2 = await evaluatePool({ bp: bpScale, icp: icpScale, pages });

  console.log('[Audit] Running mera profit (negative control) across all 18 domains...');
  const meraRun = await evaluatePool({ bp: bpMera, icp: icpMera, pages });
  assert.strictEqual(meraRun.filter((r) => r.wouldPublish).length, 0, 'mera profit must publish 0 leads');

  // Compare Run 1 vs Run 2 (any fit or score change)
  const run2Map = new Map(scaleRun2.map((r) => [r.rootDomain, r]));
  const runDiffs = [];
  for (const r1 of scaleRun1) {
    const r2 = run2Map.get(r1.rootDomain);
    if (!r2 || r1.fit !== r2.fit || r1.score !== r2.score || r1.wouldPublish !== r2.wouldPublish) {
      runDiffs.push({
        rootDomain: r1.rootDomain,
        run1Fit: r1.fit,
        run1Score: r1.score,
        run1Publish: r1.wouldPublish,
        run2Fit: r2?.fit,
        run2Score: r2?.score,
        run2Publish: r2?.wouldPublish,
      });
    }
  }

  // Verify contact_linkedin provenance for all published leads in Run 1 & build output/leads.json
  const publishedRun1 = scaleRun1.filter((r) => r.wouldPublish);
  const linkedinProvenanceReport = [];
  const exportedLeads = [];

  let fakeId = 1001;
  for (const item of publishedRun1) {
    const page = pageMap.get(item.rootDomain);
    const prov = await resolveLinkedinProvenance(page);
    linkedinProvenanceReport.push({
      rootDomain: item.rootDomain,
      storedUrl: page.socialLinks?.linkedin || null,
      verifiedLiveUrl: prov.url,
      foundIn: prov.found_in,
      sourcePageUrl: prov.page_url,
      snippet: prov.snippet,
    });
    exportedLeads.push(
      buildApiLeadShape({
        fakeId: fakeId++,
        workspaceId: bpScale.workspaceId,
        icpProfileId: icpScale.id,
        page,
        scoreResult: item,
        linkedinProv: prov,
      })
    );
  }

  // Write output/leads.json at repo root in exact GET /api/crm/leads response shape
  const outputDir = path.join(__dirname, '..', '..', 'output');
  fs.mkdirSync(outputDir, { recursive: true });
  const leadsJsonPath = path.join(outputDir, 'leads.json');
  fs.writeFileSync(
    leadsJsonPath,
    JSON.stringify({ success: true, data: exportedLeads }, null, 2),
    'utf8'
  );

  // Effect of no_email policy on 3-domain subset and full 18-domain pool
  const threeLeadsDomains = ['mintlify.com', 'axiom.co', 'posthog.com'];
  const threeLeadsSubset = exportedLeads.filter((l) => threeLeadsDomains.includes(l.domain));
  const noEmailEffect = {
    threeDomainSubset: {
      optionA_publishWithNoEmailFlag: threeLeadsSubset.map((l) => ({ domain: l.domain, contactEmail: l.contactEmail, noEmail: l.noEmail })),
      optionB_holdBackNoEmail: threeLeadsSubset.filter((l) => !l.noEmail).map((l) => ({ domain: l.domain, contactEmail: l.contactEmail })),
    },
    full18PoolPublished: {
      totalPublishedOptionA: exportedLeads.length,
      withEmailOptionB: exportedLeads.filter((l) => !l.noEmail).length,
      withoutEmailCount: exportedLeads.filter((l) => l.noEmail).length,
    },
  };

  const flaggedReasonsScale1 = scaleRun1
    .filter((r) => r.reasonAudit.hasUnverifiedClaims)
    .map((r) => ({
      rootDomain: r.rootDomain,
      reason: r.reason,
      flaggedProperNouns: r.reasonAudit.flaggedProperNouns,
      flaggedNumbers: r.reasonAudit.flaggedNumbers,
    }));

  const auditReport = {
    generatedAt: new Date().toISOString(),
    scoreDistributionRun1: computeScoreDistribution(scaleRun1),
    scoreDistributionRun2: computeScoreDistribution(scaleRun2),
    run1VsRun2Changes: runDiffs,
    linkedinProvenance: linkedinProvenanceReport,
    flaggedReasonClaimsRun1: flaggedReasonsScale1,
    noEmailPolicyEffect: noEmailEffect,
    scaleAgentRun1: scaleRun1,
    scaleAgentRun2: scaleRun2,
    meraProfitNegativeControl: meraRun,
  };

  const auditPath = path.join(__dirname, 'pre-stage5-audit.json');
  fs.writeFileSync(auditPath, JSON.stringify(auditReport, null, 2), 'utf8');

  console.log('\n=== ScaleAgent AI Full 18-Domain Results (Run 1) ===');
  console.table(
    scaleRun1.map((r) => ({
      domain: r.rootDomain,
      fit: r.fit,
      score: r.score,
      pub: r.wouldPublish,
      reasonOrReject: r.rejectionReason || r.matchedCriteria.join(','),
      evCount: r.verifiedEvidence.length,
      droppedEv: r.droppedEvidence.length,
      reasonFlags: r.reasonAudit.flaggedProperNouns.concat(r.reasonAudit.flaggedNumbers).join('|') || '-',
    }))
  );

  console.log('\n=== Score Distribution (Run 1) ===', auditReport.scoreDistributionRun1);
  console.log('=== Run 1 vs Run 2 Changes ===', runDiffs.length, runDiffs);
  console.log('=== Flagged Proper Nouns / Numbers in Reason (Run 1) ===', flaggedReasonsScale1.length);
  console.log('=== LinkedIn Provenance ===', linkedinProvenanceReport);
  console.log('=== no_email Policy Effect ===', JSON.stringify(noEmailEffect, null, 2));
  console.log('=== mera profit (Negative Control) === Published:', meraRun.filter((r) => r.wouldPublish).length, '/ 18');
  console.log(`Exported ${exportedLeads.length} leads to: ${leadsJsonPath}`);
  console.log(`Saved full audit to: ${auditPath}`);
}

main()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ Pre-Stage 5 audit failed:', err);
    await client.end();
    process.exit(1);
  });
