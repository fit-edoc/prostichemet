require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pLimit = require('p-limit');
const { desc } = require('drizzle-orm');
const { db, client } = require('../db');
const { crawlerPages } = require('../db/schema');
const { getCrawlerConfig } = require('./config');
const { crawlAndExtractDomain } = require('./crawler');
const { pickBestOutreachEmail } = require('./extractor');

const DEFAULT_TEST_DOMAINS = [
  'linear.app',
  'posthog.com',
  'resend.com',
  'supabase.com',
  'vercel.com',
  'stripe.com',
  'raycast.com',
  'cal.com',
  'loom.com',
  'notion.so',
  'figma.com',
  'retool.com',
  'planetscale.com',
  'render.com',
  'fly.io',
  'clerk.com',
  'axiom.co',
  'trigger.dev',
  'mintlify.com',
  'dub.co',
];

function escapeCsv(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(val) {
  return String(val === null || val === undefined ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writeVerificationArtifacts(report) {
  const outDir = path.join(__dirname, '..', '..', 'tests');
  const jsonPath = path.join(outDir, 'crawler-verification-report.json');
  const csvPath = path.join(outDir, 'verification.csv');
  const htmlPath = path.join(outDir, 'verification.html');

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');

  const csvHeaders = [
    'root_domain',
    'status',
    'reason',
    'page_id',
    'http_status',
    'raw_text_length',
    'stored_text_length',
    'text_cap',
    'emails_count',
    'outreach_suitable_email',
    'phones_count',
    'social_links',
    'signals_count',
    'content_hash',
  ];

  const csvRows = [csvHeaders.join(',')];
  for (const row of report.attemptedDomains) {
    csvRows.push(
      [
        row.rootDomain,
        row.status,
        row.reason || '',
        row.pageId || '',
        row.httpStatus || '',
        row.rawTextLength || 0,
        row.storedTextLength || 0,
        row.textCap || report.textCap,
        row.emailsCount || 0,
        row.bestOutreachEmail || '',
        row.phonesCount || 0,
        row.socialLinks ? Object.keys(row.socialLinks).join('|') : '',
        row.signalsCount || 0,
        row.contentHash || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  fs.writeFileSync(csvPath, csvRows.join('\n'), 'utf8');

  const tableRowsHtml = report.attemptedDomains
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.rootDomain)}</td>
        <td><strong>${escapeHtml(r.status)}</strong></td>
        <td>${escapeHtml(r.reason || '-')}</td>
        <td>${escapeHtml(r.pageId || '-')}</td>
        <td>${escapeHtml(r.rawTextLength || 0)}</td>
        <td>${escapeHtml(r.storedTextLength || 0)}</td>
        <td>${escapeHtml(r.emailsCount || 0)}</td>
        <td>${escapeHtml(r.bestOutreachEmail || '-')}</td>
        <td>${escapeHtml(r.phonesCount || 0)}</td>
        <td>${escapeHtml(r.socialLinks ? Object.entries(r.socialLinks).map(([k, v]) => `${k}: ${v}`).join(' ; ') : '-')}</td>
        <td>${escapeHtml(r.signalsCount || 0)}</td>
        <td><code>${escapeHtml((r.contentHash || '').slice(0, 12))}</code></td>
      </tr>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>PostRichment Stage 3 Crawl Verification</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; color: #111827; }
    h1 { font-size: 20px; margin-bottom: 6px; }
    .meta { color: #4b5563; font-size: 13px; margin-bottom: 16px; }
    table { border-collapse: collapse; width: 100%; font-size: 12px; }
    th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f9fafb; font-weight: 600; }
    tr:nth-child(even) { background: #fcfcfd; }
  </style>
</head>
<body>
  <h1>PostRichment Stage 3 Crawl Verification</h1>
  <div class="meta">
    Generated: ${escapeHtml(report.generatedAt)} |
    Attempted: ${report.summary.attemptedCount} |
    Stored in crawler_pages: ${report.summary.storedCount} |
    Skipped/Failed: ${report.summary.skippedCount} |
    domainsWithOutreachSuitableEmail: ${report.summary.domainsWithOutreachSuitableEmail} |
    Text Cap: ${report.textCap}
  </div>
  <table>
    <thead>
      <tr>
        <th>Domain</th>
        <th>Status</th>
        <th>Reason</th>
        <th>Page ID</th>
        <th>Raw Text Len</th>
        <th>Stored Text Len</th>
        <th>Emails</th>
        <th>Best Outreach Email</th>
        <th>Phones</th>
        <th>Social Links</th>
        <th>Signals</th>
        <th>Hash</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml}
    </tbody>
  </table>
</body>
</html>`;
  fs.writeFileSync(htmlPath, html, 'utf8');
  return { jsonPath, csvPath, htmlPath };
}

async function runStage3Test() {
  const args = process.argv.slice(2);
  let domains = DEFAULT_TEST_DOMAINS;
  const fileIdx = args.indexOf('--file');
  if (fileIdx !== -1 && args[fileIdx + 1]) {
    const raw = fs.readFileSync(args[fileIdx + 1], 'utf8');
    domains = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
  } else if (args.length > 0 && !args.includes('--clean-reset')) {
    domains = args;
  }

  const cfg = getCrawlerConfig();
  const limit = pLimit(cfg.concurrency);

  if (args.includes('--clean-reset')) {
    await client`TRUNCATE TABLE crawler_pages RESTART IDENTITY`;
  }

  const beforeProspects = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects`;
  const beforeScraperProspects = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  const beforeAiRuns = await client`SELECT COUNT(*)::int AS cnt FROM ai_runs`;
  const beforeChunks = await client`SELECT COUNT(*)::int AS cnt FROM crawler_chunks`;

  console.log(`[Stage 3] POSTRICHMENT_CRAWLER_ENABLED=${cfg.enabled} | textCap=${cfg.textCap} | domains=${domains.length}`);

  const results = await Promise.all(
    domains.map((domain) => limit(() => crawlAndExtractDomain(domain)))
  );

  // Re-run first 2 stored domains to prove content_hash idempotency
  const sampleForRerun = results
    .filter((r) => r.status === 'inserted' || r.status === 'updated')
    .slice(0, 2)
    .map((r) => r.rootDomain);

  let rerunResults = [];
  if (sampleForRerun.length > 0) {
    console.log(`[Stage 3] Re-running ${sampleForRerun.join(', ')} to verify normalized content_hash idempotency...`);
    rerunResults = await Promise.all(sampleForRerun.map((d) => crawlAndExtractDomain(d)));
  }

  const dbRows = await db.select().from(crawlerPages).orderBy(desc(crawlerPages.id));
  const rowByDomain = new Map(dbRows.map((r) => [r.rootDomain, r]));

  const attemptedDomains = results.map((res) => {
    const dbRow = rowByDomain.get(res.rootDomain);
    const best = dbRow ? pickBestOutreachEmail(dbRow.emails) : null;
    return {
      rootDomain: res.rootDomain,
      status: res.status,
      reason: res.reason || null,
      pageId: dbRow ? dbRow.id : null,
      httpStatus: dbRow ? dbRow.httpStatus : null,
      language: dbRow ? dbRow.language : null,
      rawTextLength: dbRow ? dbRow.textLength : 0,
      storedTextLength: dbRow && dbRow.cleanText ? dbRow.cleanText.length : 0,
      textCap: cfg.textCap,
      emailsCount: dbRow && Array.isArray(dbRow.emails) ? dbRow.emails.length : 0,
      emails: dbRow ? dbRow.emails : [],
      bestOutreachEmail: best ? best.email : null,
      phonesCount: dbRow && Array.isArray(dbRow.phones) ? dbRow.phones.length : 0,
      phones: dbRow ? dbRow.phones : [],
      socialLinks: dbRow ? dbRow.socialLinks : {},
      signalsCount: dbRow && Array.isArray(dbRow.signals) ? dbRow.signals.length : 0,
      signals: dbRow ? dbRow.signals : [],
      contentHash: dbRow ? dbRow.contentHash : null,
    };
  });

  const afterProspects = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects`;
  const afterScraperProspects = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source = 'scraper'`;
  const afterAiRuns = await client`SELECT COUNT(*)::int AS cnt FROM ai_runs`;
  const afterChunks = await client`SELECT COUNT(*)::int AS cnt FROM crawler_chunks`;

  const report = {
    generatedAt: new Date().toISOString(),
    database: {
      host: process.env.DB_HOST || 'localhost',
      name: process.env.DB_NAME || 'postrichment',
    },
    textCap: cfg.textCap,
    summary: {
      attemptedCount: attemptedDomains.length,
      storedCount: attemptedDomains.filter((d) => d.pageId !== null).length,
      skippedCount: attemptedDomains.filter((d) => d.status === 'skipped' || d.status === 'error').length,
      domainsWithOutreachSuitableEmail: attemptedDomains.filter((d) => Boolean(d.bestOutreachEmail)).length,
      domainsWithSignals: attemptedDomains.filter((d) => d.signalsCount > 0).length,
      idempotencyRerun: rerunResults.map((r) => ({ rootDomain: r.rootDomain, status: r.status })),
    },
    guardrails: {
      crawlerEnabledFlag: cfg.enabled,
      crmProspectsBefore: beforeProspects[0].cnt,
      crmProspectsAfter: afterProspects[0].cnt,
      crmProspectsScraperCount: afterScraperProspects[0].cnt,
      aiRunsBefore: beforeAiRuns[0].cnt,
      aiRunsAfter: afterAiRuns[0].cnt,
      crawlerChunksBefore: beforeChunks[0].cnt,
      crawlerChunksAfter: afterChunks[0].cnt,
    },
    attemptedDomains,
  };

  const paths = writeVerificationArtifacts(report);

  console.log('\n=== Attempted Domains Summary (All 20) ===');
  console.table(
    attemptedDomains.map((d) => ({
      domain: d.rootDomain,
      status: d.status,
      reason: d.reason || '-',
      id: d.pageId,
      rawLen: d.rawTextLength,
      storedLen: d.storedTextLength,
      emails: d.emailsCount,
      outreachEmail: d.bestOutreachEmail || '-',
      phones: d.phonesCount,
      signals: d.signalsCount,
    }))
  );

  console.log('\n=== Guardrail Checks ===');
  console.log(report.guardrails);
  console.log('Artifacts written:', paths);

  await client.end();
}

runStage3Test().catch(async (err) => {
  console.error('[Stage 3 Test] Failed:', err);
  await client.end();
  process.exit(1);
});
