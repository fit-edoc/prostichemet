require('dotenv').config();
const assert = require('assert');
const http = require('node:http');
const {
  extractPageData,
  extractSignalsFromPage,
  checkEmailDomainsMx,
  pickBestOutreachEmail,
  computeContentHash,
} = require('../src/crawler/extractor');
const { detectParkedOrRedirect } = require('../src/crawler/domainUtils');
const { checkRobots } = require('../src/crawler/robots');

async function testExtractorFixtures() {
  const now = new Date('2026-12-04T12:00:00Z');

  // 1. HTML fixture covering:
  // - JSON-LD script email + Organization.sameAs social links
  // - Inline <script> email & JS code
  // - Hidden element email
  // - <pre>/<code> & .mockup emails (the resend.com demo-data case)
  // - Placeholders (yourcompany.com, you@, demo@, example.co.uk)
  // - Third-party vendor/scanner address (scanner@securityvendor.io)
  // - Third-party tweets (/status/) & LinkedIn /in/ profile links vs company links
  // - "backed by our experiments" & SOC 2 compliance (must NOT emit funding/expansion)
  // - Escaped JSON fragment (must NOT emit signal or appear in cleanText)
  // - Real recent funding & expansion with dates + phone noise vs valid contextual phone
  const trapHtml = `
  <!doctype html>
  <html lang="en">
  <head>
    <title>Acme Corp - B2B Platform</title>
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Acme Corp",
      "email": "jsonld-secret@acmecorp.com",
      "sameAs": [
        "https://www.linkedin.com/company/acmecorp",
        "https://twitter.com/acmecorp",
        "https://github.com/acmecorp"
      ]
    }
    </script>
    <style>:root { --bg: #fff; } .hidden-css { color: red; }</style>
  </head>
  <body>
    <script>
      window.__INIT__ = { email: "scriptleak@acmecorp.com", text: "\\"securityCompliance\\":{\\"title\\":\\"SOC 2\\"}", fn: () => {} };
    </script>
    <div hidden>Hidden contact hidden@acmecorp.com</div>
    <div style="display: none">Hidden inline style secret@acmecorp.com</div>
    <div aria-hidden="true">Aria hidden ghost@acmecorp.com</div>

    <main>
      <h1>Acme Corp Revenue Intelligence</h1>
      <p>Order reference #13102002 is ready for dispatch.</p>
      <p>Call our office at +1 (415) 555-0199 for enterprise quotes.</p>
      <p>Backed by our experiments, teams ship faster with SOC 2 Type II, ISO 27001, and HIPAA compliance.</p>
      <p>On November 15, 2026, Acme Corp raised $18M Series A to scale B2B workflows.</p>
      <p>On October 20, 2026, Acme Corp opened a new office in Austin to serve North American buyers.</p>
      <p>Check out \\"securityCompliance\\":{\\"title\\":\\"SOC 2 Type II certified\\"} in docs.</p>

      <pre><code>
        const demo = { to: "liam@figma.com", from: "onboarding@resend.dev", cc: "you@yourcompany.com" };
      </code></pre>

      <div class="product-mockup">
        <span>Inbox Demo: emma@gmail.com | demo@acmecorp.com | alerts@linear.app</span>
      </div>

      <p>
        Reach <a href="mailto:sales@acmecorp.com">sales@acmecorp.com</a> or
        write alice.smith@acmecorp.com or scanner@securityvendor.io or m.thornton@example.co.uk.
      </p>

      <p>
        <a href="https://twitter.com/kentcdodds/status/1749916873201008863">Random tweet</a>
        <a href="https://x.com/randomauthor">Author profile</a>
        <a href="https://www.linkedin.com/in/john-doe-123">Founder personal profile</a>
        <a href="https://www.youtube.com/watch?v=SD7B2teuLXk">Product video</a>
        <a href="https://github.com/acmecorp/sdk/issues">SDK issues</a>
      </p>
    </main>

    <footer>
      <a href="mailto:jobs@acmecorp.com">Careers</a>
      <a href="mailto:support@acmecorp.com">Support</a>
      <a href="https://www.youtube.com/@acmecorp">YouTube</a>
    </footer>
  </body>
  </html>`;

  const extracted = extractPageData({
    html: trapHtml,
    pageUrl: 'https://acmecorp.com/',
    rootDomain: 'acmecorp.com',
    pageType: 'homepage',
    defaultPhoneRegion: 'US',
  });

  // Check cleanText stripped scripts, styles, JSON-LD, hidden elements
  assert.ok(!extracted.cleanText.includes('jsonld-secret'), 'JSON-LD must be stripped from cleanText');
  assert.ok(!extracted.cleanText.includes('scriptleak'), 'Inline script must be stripped from cleanText');
  assert.ok(!extracted.cleanText.includes('hidden@acmecorp.com'), 'Hidden attribute text must be stripped');
  assert.ok(!extracted.cleanText.includes('secret@acmecorp.com'), 'display:none text must be stripped');
  assert.ok(!extracted.cleanText.includes('ghost@acmecorp.com'), 'aria-hidden text must be stripped');
  assert.ok(!extracted.cleanText.includes('--bg: #fff'), 'CSS style text must be stripped');
  assert.ok(extracted.cleanText.includes('Acme Corp Revenue Intelligence'), 'Visible heading must remain');

  // Check emails
  const emailList = extracted.emails.map((e) => e.email);
  assert.ok(emailList.includes('sales@acmecorp.com'), 'sales@acmecorp.com must be extracted');
  assert.ok(emailList.includes('alice.smith@acmecorp.com'), 'Personal company email must be stored');
  assert.ok(emailList.includes('jobs@acmecorp.com'), 'jobs@acmecorp.com must be stored');
  assert.ok(emailList.includes('support@acmecorp.com'), 'support@acmecorp.com must be stored');

  for (const forbidden of [
    'jsonld-secret@acmecorp.com',
    'scriptleak@acmecorp.com',
    'hidden@acmecorp.com',
    'secret@acmecorp.com',
    'ghost@acmecorp.com',
    'liam@figma.com',
    'onboarding@resend.dev',
    'you@yourcompany.com',
    'emma@gmail.com',
    'demo@acmecorp.com',
    'alerts@linear.app',
    'scanner@securityvendor.io',
    'm.thornton@example.co.uk',
  ]) {
    assert.ok(!emailList.includes(forbidden), `Forbidden email leaked: ${forbidden}`);
  }

  const salesObj = extracted.emails.find((e) => e.email === 'sales@acmecorp.com');
  assert.strictEqual(salesObj.found_in, 'mailto');
  assert.strictEqual(salesObj.classification, 'role');
  assert.strictEqual(salesObj.outreach_suitability, 'good');
  assert.strictEqual(salesObj.default_contact_eligible, true);
  assert.strictEqual(salesObj.related_domain, false);
  assert.ok(salesObj.snippet.length > 0 && salesObj.snippet.length <= 120);

  const personalObj = extracted.emails.find((e) => e.email === 'alice.smith@acmecorp.com');
  assert.strictEqual(personalObj.classification, 'personal');
  assert.strictEqual(personalObj.is_personal, true);
  assert.strictEqual(personalObj.default_contact_eligible, false);

  const jobsObj = extracted.emails.find((e) => e.email === 'jobs@acmecorp.com');
  assert.strictEqual(jobsObj.outreach_suitability, 'never');
  assert.strictEqual(jobsObj.default_contact_eligible, false);

  // Check alias domain (clerk.dev for clerk.com) + freemail MX rule
  const aliasExtracted = extractPageData({
    html: '<p>Contact <a href="mailto:sales@clerk.dev">sales@clerk.dev</a> or <a href="mailto:bob@gmail.com">bob@gmail.com</a></p>',
    pageUrl: 'https://clerk.com/contact',
    rootDomain: 'clerk.com',
    pageType: 'contact',
  });
  const aliasEmail = aliasExtracted.emails.find((e) => e.email === 'sales@clerk.dev');
  assert.ok(aliasEmail, 'Alias domain clerk.dev must be accepted for clerk.com');
  assert.strictEqual(aliasEmail.related_domain, true);

  const freemailWithMx = await checkEmailDomainsMx(
    aliasExtracted.emails.filter((e) => e.email === 'bob@gmail.com')
  );
  assert.strictEqual(freemailWithMx[0].classification, 'freemail');
  assert.strictEqual(freemailWithMx[0].domain_has_mx, false, 'Freemail must never count as domain-verified');
  assert.strictEqual(freemailWithMx[0].verified, undefined, 'Must not expose verified field');

  // Default contact selection must never choose personal or never
  const mockMxVerified = [
    { email: 'alice@acmecorp.com', classification: 'personal', outreach_suitability: 'low', default_contact_eligible: false, domain_has_mx: true, related_domain: false },
    { email: 'jobs@acmecorp.com', classification: 'role', outreach_suitability: 'never', default_contact_eligible: false, domain_has_mx: true, related_domain: false },
    { email: 'sales@acmecorp.com', classification: 'role', outreach_suitability: 'good', default_contact_eligible: true, domain_has_mx: true, related_domain: false },
  ];
  assert.strictEqual(pickBestOutreachEmail(mockMxVerified).email, 'sales@acmecorp.com');

  // Check social links
  assert.strictEqual(extracted.socialLinks.linkedin, 'https://www.linkedin.com/company/acmecorp');
  assert.strictEqual(extracted.socialLinks.twitter, 'https://x.com/acmecorp');
  assert.strictEqual(extracted.socialLinks.github, 'https://github.com/acmecorp');
  assert.strictEqual(extracted.socialLinks.youtube, 'https://www.youtube.com/@acmecorp');

  // Check phones (noise rejected, valid contextual phone kept)
  assert.strictEqual(extracted.phones.length, 1);
  assert.strictEqual(extracted.phones[0].phone, '+14155550199');
  assert.strictEqual(extracted.phones[0].found_in, 'visible_text');
  assert.ok(extracted.phones[0].snippet.includes('415'));

  // Check signals
  const signals = extractSignalsFromPage({
    pageType: 'homepage',
    pageUrl: 'https://acmecorp.com/',
    html: trapHtml,
    cleanText: extracted.cleanText,
    now,
  });
  assert.strictEqual(signals.length, 2, `Expected 2 valid signals (funding + expansion), got ${JSON.stringify(signals)}`);
  assert.ok(signals.some((s) => s.type === 'funding' && s.text.includes('raised $18M Series A')));
  assert.ok(signals.some((s) => s.type === 'expansion' && s.text.includes('opened a new office in Austin')));
  assert.ok(!signals.some((s) => /experiments|SOC 2|securityCompliance/i.test(s.text)));
  for (const s of signals) {
    assert.ok(s.text.length <= 200);
    assert.ok(s.event_date, 'Funding/expansion signal must carry parsed event_date');
  }

  // Careers signal: drop when 0 roles, emit when N > 0 roles
  const emptyCareers = extractSignalsFromPage({
    pageType: 'careers',
    pageUrl: 'https://acmecorp.com/careers',
    html: '<html><body><h1>Join our team! Open positions coming soon.</h1></body></html>',
    cleanText: 'Join our team! Open positions coming soon.',
    now,
  });
  assert.strictEqual(emptyCareers.length, 0, 'Must drop generic careers signal when 0 roles');

  const activeCareers = extractSignalsFromPage({
    pageType: 'careers',
    pageUrl: 'https://acmecorp.com/careers',
    html: '<html><body><ul><li>Senior Software Engineer</li><li>Account Executive</li></ul></body></html>',
    cleanText: 'Senior Software Engineer Account Executive',
    now,
  });
  assert.strictEqual(activeCareers.length, 1);
  assert.ok(activeCareers[0].text.startsWith('Actively hiring 2 roles including'));

  // Content hash normalization ignores live timestamps & copyright year
  const h1 = computeContentHash('Updated 2026-12-04 04:15 UTC © 2026 41.5 million visitors Acme Corp platform');
  const h2 = computeContentHash('Updated 2026-12-05 11:30 UTC © 2027 42.1 million visitors Acme Corp platform');
  assert.strictEqual(h1, h2, 'Normalized content_hash must ignore live timestamps & counters');

  // Parked & external redirect detection
  const parked = detectParkedOrRedirect({
    requestedRootDomain: 'parked-example.com',
    finalUrl: 'https://parked-example.com/',
    title: 'Buy this domain',
    cleanText: 'This domain is for sale via SedoParking.',
  });
  assert.strictEqual(parked.skip, true);

  const redirected = detectParkedOrRedirect({
    requestedRootDomain: 'notion.so',
    finalUrl: 'https://www.notion.com/',
    title: 'Notion',
    cleanText: 'Notion workspace',
  });
  assert.strictEqual(redirected.skip, true);
  assert.strictEqual(redirected.reason, 'redirected_to_external_domain:notion.com');

  // Mock HTTP server for robots.txt Disallow: /
  const server = http.createServer((req, res) => {
    if (req.url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('User-agent: *\nDisallow: /\n');
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const robotsResult = await checkRobots(`http://127.0.0.1:${port}/about`, 'PostRichmentBot/1.0');
    // Note: 127.0.0.1 has no ICANN suffix so extractRootDomain marks it invalid_or_blocked; test robots parser directly too:
    const robotsParser = require('robots-parser');
    const rp = robotsParser(`http://localhost:${port}/robots.txt`, 'User-agent: *\nDisallow: /\n');
    assert.strictEqual(rp.isAllowed(`http://localhost:${port}/about`, 'PostRichmentBot/1.0'), false);
    assert.strictEqual(robotsResult.allowed, false);
  } finally {
    server.close();
  }

  console.log('✔ All Stage 3 mock-server & extractor fixture tests passed');
}

testExtractorFixtures().catch((err) => {
  console.error('❌ Stage 3 fixture tests failed:', err);
  process.exit(1);
});
