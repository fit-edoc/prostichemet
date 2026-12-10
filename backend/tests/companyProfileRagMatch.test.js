require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { eq } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { businessProfiles, icpProfiles, crawlerPages } = require('../src/db/schema');
const ragService = require('../src/services/ragService');
const llmProvider = require('../src/services/llm');
const { pickBestOutreachEmail } = require('../src/crawler/extractor');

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

function buildBaselineProfileText(bp, icp) {
  return [
    bp.companyName,
    bp.industry,
    bp.valueProposition,
    bp.productDescription,
    bp.targetAudience,
    bp.region,
    icp?.title,
    ...(Array.isArray(icp?.targetIndustries) ? icp.targetIndustries : []),
    ...(Array.isArray(icp?.targetRoles) ? icp.targetRoles : []),
    ...(Array.isArray(icp?.painPoints) ? icp.painPoints : []),
  ]
    .filter(Boolean)
    .join(' ');
}

async function evaluateProfileAgainstCrawledPages({ bp, icp, pages, includeRag = true }) {
  const baselineText = buildBaselineProfileText(bp, icp);
  const baseVec = await llmProvider.embed(baselineText);

  let ragDocs = [];
  let ragVec = baseVec;

  if (includeRag) {
    const ragQuery = `${bp.industry || ''} ${bp.targetAudience || ''} ${icp?.title || ''} buying signals outbound pain points`;
    ragDocs = await ragService.retrieveContext(ragQuery, bp.workspaceId, 3);
    const ragContextStr = ragDocs.map((d) => `${d.title} ${d.content}`).join(' ');
    ragVec = await llmProvider.embed(`${baselineText} ${ragContextStr}`);
  }

  const ranked = [];
  for (const page of pages) {
    const signalText = Array.isArray(page.signals) ? page.signals.map((s) => s.text).join(' ') : '';
    const pageDocText = `${page.title || ''} ${page.cleanText.slice(0, 6000)} ${signalText}`;
    const pageVec = await llmProvider.embed(pageDocText);

    const baseSimilarity = cosineSimilarity(baseVec, pageVec);
    const ragSimilarity = cosineSimilarity(ragVec, pageVec);

    const bestEmail = pickBestOutreachEmail(page.emails || []);
    const hasSignals = Array.isArray(page.signals) && page.signals.length > 0;

    // RAG-amplified composite score (semantic alignment + verified crawl signals + outreach email readiness)
    const signalBoost = hasSignals ? Math.min(0.12, page.signals.length * 0.06) : 0;
    const emailBoost = bestEmail ? (bestEmail.outreach_suitability === 'good' ? 0.08 : 0.04) : 0;
    const amplifiedScore = includeRag
      ? Number((ragSimilarity + signalBoost + emailBoost).toFixed(4))
      : Number(baseSimilarity.toFixed(4));

    ranked.push({
      rootDomain: page.rootDomain,
      title: page.title,
      baseSimilarity: Number(baseSimilarity.toFixed(4)),
      ragSimilarity: Number(ragSimilarity.toFixed(4)),
      amplifiedScore,
      ragDelta: Number((amplifiedScore - baseSimilarity).toFixed(4)),
      signalsCount: Array.isArray(page.signals) ? page.signals.length : 0,
      signalTypes: Array.isArray(page.signals) ? page.signals.map((s) => s.type) : [],
      bestOutreachEmail: bestEmail ? bestEmail.email : null,
      emailSuitability: bestEmail ? bestEmail.outreach_suitability : null,
      domainHasMx: bestEmail ? bestEmail.domain_has_mx : false,
    });
  }

  ranked.sort((a, b) => b.amplifiedScore - a.amplifiedScore);

  return {
    ragDocsUsed: ragDocs.map((d) => ({
      id: d.id,
      category: d.category,
      title: d.title,
      similarity: Number((d.similarity || 0).toFixed(4)),
    })),
    topLeads: ranked.slice(0, 6),
    allLeads: ranked,
  };
}

async function runCompanyProfileRagTest() {
  const beforeChunks = await client`SELECT COUNT(*)::int AS cnt FROM crawler_chunks`;
  const beforeScraperLeads = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  const beforeAiRuns = await client`SELECT COUNT(*)::int AS cnt FROM ai_runs`;

  const pages = await db.select().from(crawlerPages);
  assert.ok(pages.length >= 15, `Expected >= 15 cleaned crawler_pages, found ${pages.length}`);

  // Load real business profiles + ICPs from PostgreSQL
  const [bpScaleAgent] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 7));
  const [icpScaleAgent] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 5));
  assert.ok(bpScaleAgent && icpScaleAgent, 'ScaleAgent AI profile (id=7) and ICP (id=5) must exist');

  const [bpDevTools] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 2));
  const [icpDevTools] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 1));
  assert.ok(bpDevTools && icpDevTools, 'wiseshift studio DevTools profile (id=2) and ICP (id=1) must exist');

  const [bpGst] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 11));
  const [icpGst] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 9));
  assert.ok(bpGst && icpGst, 'GST accounting profile (id=11) and ICP (id=9) must exist');

  // Test 1: ScaleAgent AI (AI & Workflow Automation for B2B SaaS) - Baseline vs RAG-Amplified
  const scaleBaseline = await evaluateProfileAgainstCrawledPages({
    bp: bpScaleAgent,
    icp: icpScaleAgent,
    pages,
    includeRag: false,
  });
  const scaleRag = await evaluateProfileAgainstCrawledPages({
    bp: bpScaleAgent,
    icp: icpScaleAgent,
    pages,
    includeRag: true,
  });

  assert.ok(scaleRag.ragDocsUsed.length > 0, 'RAG must retrieve knowledge_base docs for ScaleAgent AI');
  const topScaleDomains = scaleRag.topLeads.map((l) => l.rootDomain);
  assert.ok(
    topScaleDomains.slice(0, 4).some((d) => ['trigger.dev', 'posthog.com', 'linear.app', 'dub.co', 'retool.com'].includes(d)),
    `Top ScaleAgent AI matches should include relevant AI/B2B SaaS platforms, got ${topScaleDomains.join(', ')}`
  );
  // Confirm RAG + signals + MX-checked email amplifies scores over raw baseline
  assert.ok(
    scaleRag.topLeads[0].amplifiedScore > scaleBaseline.topLeads[0].baseSimilarity,
    'RAG + signals + email readiness must amplify top lead score over raw baseline'
  );

  // Test 2: wiseshift studio (DevTools & Infrastructure)
  const devToolsRag = await evaluateProfileAgainstCrawledPages({
    bp: bpDevTools,
    icp: icpDevTools,
    pages,
    includeRag: true,
  });
  assert.ok(devToolsRag.ragDocsUsed.length > 0);
  const topDevDomains = devToolsRag.topLeads.map((l) => l.rootDomain);
  assert.ok(
    topDevDomains.slice(0, 5).some((d) => ['vercel.com', 'supabase.com', 'trigger.dev', 'planetscale.com', 'posthog.com', 'linear.app'].includes(d)),
    `Top DevTools matches should include developer infrastructure platforms, got ${topDevDomains.join(', ')}`
  );

  // Test 3: Focused Analytics Profile vs Auth/Email Infra Profile (proves different profiles select different leads)
  const analyticsOnly = await evaluateProfileAgainstCrawledPages({
    bp: {
      workspaceId: 1,
      companyName: 'MetricPulse',
      industry: 'Product Analytics & Telemetry',
      valueProposition: 'Product analytics, session replay, feature flags, and error tracking for growth teams',
      productDescription: 'Event analytics, SQL warehouse, session replay, and A/B experiments',
      targetAudience: 'Product Managers, Growth Engineers',
      region: 'Global',
    },
    icp: { title: 'Product & Growth Teams', targetIndustries: ['B2B SaaS'], targetRoles: ['VP Product'], painPoints: ['conversion tracking'] },
    pages,
    includeRag: false,
  });
  assert.ok(
    analyticsOnly.topLeads.slice(0, 2).some((l) => l.rootDomain === 'posthog.com'),
    `Analytics company profile must rank posthog.com in top 2, got ${analyticsOnly.topLeads.slice(0, 3).map((l) => `${l.rootDomain}(${l.baseSimilarity})`).join(', ')}`
  );

  const emailInfraOnly = await evaluateProfileAgainstCrawledPages({
    bp: {
      workspaceId: 1,
      companyName: 'MailAuth',
      industry: 'Developer Email & Authentication API',
      valueProposition: 'Transactional email API, React email templates, webhooks, and developer authentication',
      productDescription: 'SMTP relay, React Email SDK, deliverability analytics, and user auth',
      targetAudience: 'Engineering Leaders, CTOs',
      region: 'Global',
    },
    icp: { title: 'Developer Infrastructure Teams', targetIndustries: ['Developer Tools'], targetRoles: ['CTO'], painPoints: ['email deliverability'] },
    pages,
    includeRag: false,
  });
  assert.ok(
    emailInfraOnly.topLeads.slice(0, 5).some((l) => ['resend.com', 'clerk.com'].includes(l.rootDomain)),
    `Email/Auth profile should surface resend.com or clerk.com in top 5, got ${emailInfraOnly.topLeads.slice(0, 5).map((l) => l.rootDomain).join(', ')}`
  );

  // Test 4: Negative control (GST Service & Accounting in Delhi NCR must NOT match global DevTools SaaS pool)
  const gstResult = await evaluateProfileAgainstCrawledPages({
    bp: bpGst,
    icp: icpGst,
    pages,
    includeRag: false,
  });
  const gstMaxBaseSim = Math.max(...gstResult.allLeads.map((l) => l.baseSimilarity));
  const scaleMaxBaseSim = Math.max(...scaleBaseline.allLeads.map((l) => l.baseSimilarity));
  assert.ok(
    gstMaxBaseSim < scaleMaxBaseSim,
    `Mismatched niche (GST accounting Delhi NCR: ${gstMaxBaseSim}) must score lower than aligned B2B SaaS profile (${scaleMaxBaseSim})`
  );

  // Verify guardrails remained untouched
  const afterChunks = await client`SELECT COUNT(*)::int AS cnt FROM crawler_chunks`;
  const afterScraperLeads = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  const afterAiRuns = await client`SELECT COUNT(*)::int AS cnt FROM ai_runs`;

  assert.strictEqual(afterChunks[0].cnt, beforeChunks[0].cnt);
  assert.strictEqual(afterScraperLeads[0].cnt, beforeScraperLeads[0].cnt);
  assert.strictEqual(afterAiRuns[0].cnt, beforeAiRuns[0].cnt);

  const output = {
    generatedAt: new Date().toISOString(),
    embedder: 'llmProvider.embed (128-dim local deterministic hashing, 0 Gemini calls)',
    crawledPoolSize: pages.length,
    tests: {
      scaleAgentAI: {
        businessProfile: { id: bpScaleAgent.id, companyName: bpScaleAgent.companyName, industry: bpScaleAgent.industry },
        icpProfile: { id: icpScaleAgent.id, title: icpScaleAgent.title },
        ragDocsRetrieved: scaleRag.ragDocsUsed,
        baselineTop5: scaleBaseline.topLeads.slice(0, 5),
        ragAmplifiedTop5: scaleRag.topLeads.slice(0, 5),
      },
      wiseshiftDevTools: {
        businessProfile: { id: bpDevTools.id, companyName: bpDevTools.companyName, industry: bpDevTools.industry },
        icpProfile: { id: icpDevTools.id, title: icpDevTools.title },
        ragDocsRetrieved: devToolsRag.ragDocsUsed,
        ragAmplifiedTop5: devToolsRag.topLeads.slice(0, 5),
      },
      nicheDifferentiation: {
        analyticsProfileTop3: analyticsOnly.topLeads.slice(0, 3),
        emailAuthProfileTop3: emailInfraOnly.topLeads.slice(0, 3),
      },
      negativeControlGstAccounting: {
        businessProfile: { id: bpGst.id, companyName: bpGst.companyName, industry: bpGst.industry, region: bpGst.region },
        maxBaselineSimilarity: gstMaxBaseSim,
        top3: gstResult.topLeads.slice(0, 3),
      },
    },
    guardrails: {
      crawlerChunksCount: afterChunks[0].cnt,
      crmProspectsScraperCount: afterScraperLeads[0].cnt,
      aiRunsCount: afterAiRuns[0].cnt,
    },
  };

  const outPath = path.join(__dirname, 'company-profile-rag-match.json');
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), 'utf8');

  console.log('\n=== ScaleAgent AI: Baseline Top 5 (No RAG) ===');
  console.table(scaleBaseline.topLeads.slice(0, 5).map((l) => ({
    domain: l.rootDomain,
    baseSim: l.baseSimilarity,
    signals: l.signalsCount,
    outreachEmail: l.bestOutreachEmail || '-',
  })));

  console.log('\n=== ScaleAgent AI: RAG-Amplified Top 5 ===');
  console.table(scaleRag.topLeads.slice(0, 5).map((l) => ({
    domain: l.rootDomain,
    baseSim: l.baseSimilarity,
    ragSim: l.ragSimilarity,
    amplified: l.amplifiedScore,
    delta: l.ragDelta,
    signals: l.signalTypes.join(',') || '-',
    outreachEmail: l.bestOutreachEmail || '-',
  })));

  console.log('\n=== Niche Differentiation ===');
  console.log('Analytics Profile #1:', analyticsOnly.topLeads[0].rootDomain, analyticsOnly.topLeads[0].baseSimilarity);
  console.log('Email/Auth Profile #1:', emailInfraOnly.topLeads[0].rootDomain, emailInfraOnly.topLeads[0].baseSimilarity);
  console.log('Negative Control (GST Accounting Delhi NCR) max baseline sim:', gstMaxBaseSim);

  console.log(`\n✔ Company profile + RAG lead-matching test passed! Saved JSON: ${outPath}`);
}

runCompanyProfileRagTest()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ Company profile RAG match test failed:', err);
    await client.end();
    process.exit(1);
  });
