require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { eq } = require('drizzle-orm');
const { db, client } = require('../src/db');
const { businessProfiles, icpProfiles, crawlerPages, workspaces, crmProspects } = require('../src/db/schema');
const { extractPageData } = require('../src/crawler/extractor');
const { chunkDomainPage } = require('../src/crawler/embedder');
const { doesLocationMatchIcp, scoreDomainAgainstIcp } = require('../src/crawler/scorer');
const {
  canonicalizeDomain,
  getWorkspaceExistingKeys,
  dedupeCandidateDomains,
  isDuplicateLeadCandidate,
} = require('../src/crawler/dedupe');

async function testBackendEdgeCases() {
  // 1. Clean companyName & HQ location extraction
  const sampleHtml = `
  <!doctype html>
  <html lang="en">
  <head>
    <title>Build internal software better, with AI. | Retool</title>
    <meta property="og:site_name" content="Retool" />
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Retool",
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "San Francisco",
        "addressRegion": "CA",
        "addressCountry": "United States"
      }
    }
    </script>
  </head>
  <body>
    <main>
      <h1>Build internal tools remarkably fast</h1>
      <p>Engineers at modern B2B companies connect databases, APIs, and AI workflows in minutes.</p>
    </main>
    <footer><p>San Francisco, CA</p></footer>
  </body>
  </html>`;

  const extracted = extractPageData({
    html: sampleHtml,
    pageUrl: 'https://retool.com/',
    rootDomain: 'retool.com',
  });
  assert.strictEqual(extracted.companyName, 'Retool', 'Must extract clean org name instead of tagline');
  assert.strictEqual(extracted.hqLocation, 'San Francisco, CA, United States');

  // 2. Word-boundary chunking (never start mid-word like "ers and...")
  const longText = Array.from({ length: 120 }, (_, i) => `word${i} organizations multi-tenant software`).join(' ');
  const chunks = chunkDomainPage({ rootDomain: 'example.io', url: 'https://example.io/', cleanText: `[HOMEPAGE | https://example.io/]\n${longText}` }, 8);
  assert.ok(chunks.length >= 2);
  for (const ch of chunks) {
    const body = ch.chunkText.replace(/^\[HOMEPAGE\]\s*/, '');
    assert.ok(/^(?:word\d+|organizations|multi-tenant|software)/.test(body), `Chunk started mid-word: "${body.slice(0, 30)}"`);
  }

  // 3. Strict regional matching (North America & UK is NOT global; delhi rejects US/Remote/null)
  assert.strictEqual(doesLocationMatchIcp('San Francisco, CA', 'North America & UK', null), true);
  assert.strictEqual(doesLocationMatchIcp('London, UK', 'North America & UK', null), true);
  assert.strictEqual(doesLocationMatchIcp('Berlin, Germany', 'North America & UK', null), false);
  assert.strictEqual(doesLocationMatchIcp(null, 'North America & UK', null), false);
  assert.strictEqual(doesLocationMatchIcp('Global', 'North America & UK', null), false);
  assert.strictEqual(doesLocationMatchIcp('Globally remote', 'delhi', null), false);
  assert.strictEqual(doesLocationMatchIcp(null, 'delhi', 'Okhla Phase III, New Delhi, India'), true);
  assert.strictEqual(doesLocationMatchIcp('Gurugram, Haryana', 'delhi ncr', null), true);
  assert.strictEqual(doesLocationMatchIcp('Bengaluru, Karnataka', 'delhi', null), false);
  assert.strictEqual(doesLocationMatchIcp('San Francisco, CA', 'delhi', null), false);
  assert.strictEqual(doesLocationMatchIcp(null, 'Global', null), true);

  // 4. Deduplication (batch, alias, and cross-source against existing gemini rows where domain IS NULL)
  assert.strictEqual(canonicalizeDomain('https://app.clerk.dev/docs'), 'clerk.com');
  assert.strictEqual(canonicalizeDomain('https://www.posthog.com/pricing'), 'posthog.com');

  let deduped;
  const [tempWs] = await db.insert(workspaces).values({ name: 'Temp Dedupe Edge Case WS' }).returning();
  try {
    await db.insert(crmProspects).values([
      {
        workspaceId: tempWs.id,
        companyName: 'DataFlow Solutions',
        websiteLink: 'https://www.dataflowsolutions.com',
        domain: null,
        source: 'gemini',
        status: 'New',
        score: 85,
      },
      {
        workspaceId: tempWs.id,
        companyName: 'NexusLabs',
        websiteLink: 'https://nexuslabs.io',
        domain: null,
        source: 'gemini',
        status: 'New',
        score: 82,
      },
    ]);

    const ws1Keys = await getWorkspaceExistingKeys(tempWs.id);
    assert.ok(ws1Keys.existingDomains.has('dataflowsolutions.com'), 'Must detect legacy gemini website_link domain even when domain column is null');
    assert.ok(ws1Keys.existingCompanySlugs.has('nexuslabs'), 'Must detect existing company name slug in workspace');

    deduped = await dedupeCandidateDomains(
      [
        'https://posthog.com',
        'https://www.posthog.com/about',
        'https://clerk.dev',
        'https://clerk.com',
        'https://dataflowsolutions.com', // already in tempWs as source='gemini'
      ],
      tempWs.id
    );
    assert.deepStrictEqual(deduped.accepted, ['posthog.com', 'clerk.com']);
    assert.strictEqual(deduped.skipped.length, 3);
    assert.strictEqual(deduped.skipped[2].reason, 'duplicate_in_workspace');

    const dupByName = isDuplicateLeadCandidate({ domain: 'nexus-labs-new.com', companyName: 'NexusLabs Inc.' }, ws1Keys);
    assert.strictEqual(dupByName.duplicate, true, 'Must catch company name slug duplicate even across domains');
  } finally {
    await db.delete(crmProspects).where(eq(crmProspects.workspaceId, tempWs.id));
    await db.delete(workspaces).where(eq(workspaces.id, tempWs.id));
  }

  // 5. Real DB Profile Edge Case: WISESHIFT STUDIO (bp=12, icp=13, region='delhi')
  // Check against US DevTools pages (must reject ALL for location_mismatch or vertical mismatch)
  const [bpWiseshift] = await db.select().from(businessProfiles).where(eq(businessProfiles.id, 12));
  const [icpWiseshift] = await db.select().from(icpProfiles).where(eq(icpProfiles.id, 13));
  assert.ok(bpWiseshift && icpWiseshift, 'WISESHIFT STUDIO (bp=12, icp=13) must exist in workspace 1');

  const usPages = await db.select().from(crawlerPages).limit(3);
  const wiseshiftUsResults = [];
  for (const p of usPages) {
    const res = await scoreDomainAgainstIcp({
      workspaceId: bpWiseshift.workspaceId,
      businessProfile: bpWiseshift,
      icpProfile: icpWiseshift,
      page: p,
      retrievedChunks: [{ chunkText: p.cleanText.slice(0, 2400) }],
    });
    assert.strictEqual(res.wouldPublish, false, `WISESHIFT (delhi) must NOT publish US site ${p.rootDomain}`);
    wiseshiftUsResults.push({ domain: p.rootDomain, fit: res.fit, score: res.score, rejectionReason: res.rejectionReason });
  }

  // 6. Real Regional Positive vs Out-of-Region & Exclusion Edge Cases for WISESHIFT STUDIO (delhi)
  const delhiD2cPage = {
    rootDomain: 'kairabotanicals.in',
    url: 'https://kairabotanicals.in/',
    companyName: 'Kaira Botanicals',
    title: 'Kaira Botanicals — Natural Skincare Made in New Delhi',
    hqLocation: 'Hauz Khas, New Delhi, India',
    httpStatus: 200,
    cleanText:
      'Kaira Botanicals is a fast-growing D2C modern digital skincare retail brand based in New Delhi, India. Founded in 2023 in Hauz Khas, New Delhi, our retail storefront and online commerce store serve customers across India. Our digital brand team is expanding e-commerce merchandising and looking to upgrade our online storefront UX.',
    crawledAt: new Date(),
  };

  const mumbaiAgencyPage = {
    rootDomain: 'pixelcraftmumbai.in',
    url: 'https://pixelcraftmumbai.in/',
    companyName: 'PixelCraft Mumbai',
    title: 'PixelCraft Mumbai — Creative Agency',
    hqLocation: 'Bandra West, Mumbai, Maharashtra, India',
    httpStatus: 200,
    cleanText:
      'PixelCraft is a creative digital marketing agency headquartered in Bandra West, Mumbai, Maharashtra, India. We build brand campaigns for retail clients.',
    crawledAt: new Date(),
  };

  const delhiJobPortalPage = {
    rootDomain: 'delhijobsportal.in',
    url: 'https://delhijobsportal.in/',
    companyName: 'Delhi Jobs Portal',
    title: 'Delhi Jobs Portal — Find Jobs in Delhi',
    hqLocation: 'Connaught Place, New Delhi, India',
    httpStatus: 200,
    cleanText:
      'Delhi Jobs Portal is an online job portal and classifieds directory listing thousands of open vacancies in New Delhi and NCR.',
    crawledAt: new Date(),
  };

  const delhiRes = await scoreDomainAgainstIcp({
    workspaceId: bpWiseshift.workspaceId,
    businessProfile: bpWiseshift,
    icpProfile: icpWiseshift,
    page: delhiD2cPage,
    retrievedChunks: [{ chunkText: delhiD2cPage.cleanText }],
  });

  const mumbaiRes = await scoreDomainAgainstIcp({
    workspaceId: bpWiseshift.workspaceId,
    businessProfile: bpWiseshift,
    icpProfile: icpWiseshift,
    page: mumbaiAgencyPage,
    retrievedChunks: [{ chunkText: mumbaiAgencyPage.cleanText }],
  });

  const portalRes = await scoreDomainAgainstIcp({
    workspaceId: bpWiseshift.workspaceId,
    businessProfile: bpWiseshift,
    icpProfile: icpWiseshift,
    page: delhiJobPortalPage,
    retrievedChunks: [{ chunkText: delhiJobPortalPage.cleanText }],
  });

  assert.strictEqual(delhiRes.wouldPublish, true, `Expected Delhi D2C brand to qualify for WISESHIFT (delhi), got ${JSON.stringify(delhiRes)}`);
  assert.strictEqual(mumbaiRes.wouldPublish, false, 'Mumbai company must be rejected for delhi region');
  assert.strictEqual(portalRes.wouldPublish, false, 'Job portal must be rejected by exclusions');

  const report = {
    generatedAt: new Date().toISOString(),
    wiseshiftProfile: { id: bpWiseshift.id, companyName: bpWiseshift.companyName, region: bpWiseshift.region },
    dedupeChecks: { ws1LegacyDetected: true, skippedBatch: deduped.skipped },
    usSitesAgainstDelhiIcp: wiseshiftUsResults,
    regionalEdgeCases: {
      delhiD2cBrand: { wouldPublish: delhiRes.wouldPublish, fit: delhiRes.fit, score: delhiRes.score, location: delhiRes.locationDetected, industry: delhiRes.industryDetected, quotes: delhiRes.verifiedEvidence },
      mumbaiOutOfRegion: { wouldPublish: mumbaiRes.wouldPublish, fit: mumbaiRes.fit, rejectionReason: mumbaiRes.rejectionReason },
      delhiJobPortalExcluded: { wouldPublish: portalRes.wouldPublish, fit: portalRes.fit, rejectionReason: portalRes.rejectionReason },
    },
  };

  fs.writeFileSync(path.join(__dirname, 'pipeline-edge-cases-report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log('\n=== Edge Case Results ===');
  console.log('US pages vs WISESHIFT (delhi):', wiseshiftUsResults);
  console.log('Delhi D2C brand:', report.regionalEdgeCases.delhiD2cBrand);
  console.log('Mumbai out-of-region:', report.regionalEdgeCases.mumbaiOutOfRegion);
  console.log('Delhi job portal excluded:', report.regionalEdgeCases.delhiJobPortalExcluded);
  console.log('✔ All backend pipeline edge-case tests passed!');
}

testBackendEdgeCases()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ Edge case test failed:', err);
    await client.end();
    process.exit(1);
  });
