const test = require('node:test');
const assert = require('node:assert/strict');
const { createResearchAgent } = require('../src/services/researchAgent');
const { fetchPublicPage } = require('../src/crawler/publicFetch');

const input = {
  workspaceId: 3,
  icpProfile: { id: 7, title: 'Operations', targetIndustries: ['Logistics'], targetRoles: ['Founder'] },
  businessProfile: { region: 'Dallas, TX' },
  leadCount: 5,
};
const websiteLink = 'https://samplecompany.com/';
const candidate = {
  companyName: 'Sample Company',
  websiteLink,
  industry: 'Logistics',
  industryQuote: 'Logistics services for regional carriers',
  contactName: 'Jane Doe',
  contactTitle: 'Founder',
  roleQuote: 'Jane Doe, Founder',
  contactEmail: 'jane@samplecompany.com',
  contactQuote: 'Jane Doe can be reached at jane@samplecompany.com',
};
const page = {
  rootDomain: 'samplecompany.com',
  companyName: 'Sample Company LLC',
  url: websiteLink,
  hqLocation: 'Dallas, TX 75201',
  sections: [{ url: websiteLink, cleanText: [
    candidate.industryQuote, candidate.roleQuote, candidate.contactQuote,
  ].join('\n') }],
  emails: [{ email: candidate.contactEmail, page_url: websiteLink, classification: 'personal', domain_has_mx: true }],
  signals: [],
  crawledAt: new Date(),
};

function setup({ data = [], pages = {}, discover } = {}) {
  const writes = [];
  const crawls = [];
  const logs = [];
  const agent = createResearchAgent({
    discover: discover || (async () => ({ data, model: 'fixture-model', sources: [{ url: websiteLink }] })),
    retrieve: async () => [],
    crawl: async (url, { signal }) => {
      assert.ok(signal instanceof AbortSignal);
      crawls.push(url);
      return { page: pages[url] };
    },
    save: async (workspaceId, icpId, leads) => {
      assert.equal(workspaceId, input.workspaceId);
      assert.equal(icpId, input.icpProfile.id);
      writes.push(...leads);
      return leads;
    },
    log: async (run) => { logs.push(run); },
  });
  return { agent, writes, crawls, logs };
}

test('grounded candidates use first-party evidence and never convert MX to mailbox verification', async () => {
  const { agent, writes, logs, crawls } = setup({
    data: [candidate, candidate, { ...candidate, websiteLink: 'https://linkedin.com/company/acme' }, null],
    pages: { [websiteLink]: page },
  });
  const { leads, research } = await agent.conductResearch(input);
  assert.equal(leads.length, 1);
  assert.equal(writes[0].contactEmail, candidate.contactEmail);
  assert.equal(writes[0].emailVerified, null);
  assert.equal(writes[0].evidence.contact.domainHasMx, true);
  assert.equal(writes[0].evidence.verification.mailbox, 'pending');
  assert.equal(research.status, 'partial');
  assert.equal(research.mailboxVerified, 0);
  assert.deepEqual(research.counts, { proposed: 4, crawlAttempted: 1, crawled: 1, passed: 1, selectedForSave: 1, saved: 1 });
  assert.deepEqual(logs[0].outputData.counts, research.counts);
  assert.deepEqual(research.rejected, { duplicate_domain: 1, invalid_domain: 1, invalid_candidate: 1 });
  assert.deepEqual(crawls, [websiteLink]);
  assert.equal(logs[0].model, 'fixture-model');
  assert.deepEqual(logs[0].outputData.groundingSources, [{ url: websiteLink }]);
});

test('wrong territory and unsupported ICP industry produce no leads', async () => {
  for (const [changes, reason] of [
    [{ hqLocation: 'Austin, TX' }, 'territory_unconfirmed'],
    [{ sections: [] }, 'industry_unconfirmed'],
  ]) {
    const { agent, writes } = setup({ data: [candidate], pages: { [websiteLink]: { ...page, ...changes } } });
    const { research } = await agent.conductResearch(input);
    assert.equal(research.status, 'empty');
    assert.equal(research.rejected[reason], 1);
    assert.equal(writes.length, 0);
  }
});

test('generic inboxes and guessed addresses never become a named contact email', async () => {
  for (const emails of [[], [{ ...page.emails[0], classification: 'role' }]]) {
    const { agent } = setup({ data: [candidate], pages: { [websiteLink]: { ...page, emails } } });
    const { leads } = await agent.conductResearch(input);
    assert.equal(leads[0].contactName, 'Jane Doe');
    assert.equal(leads[0].contactEmail, null);
  }
});

test('empty discovery, malformed output, and provider failure never synthesize records', async () => {
  const empty = setup();
  assert.equal((await empty.agent.conductResearch(input)).research.status, 'empty');
  const malformed = setup({ data: { bogus: [] } });
  await assert.rejects(malformed.agent.conductResearch(input), { code: 'RESEARCH_RESPONSE_INVALID' });
  const failed = setup({ discover: async () => { throw new Error('Provider offline'); } });
  await assert.rejects(failed.agent.conductResearch(input), /Provider offline/);
  assert.equal(failed.logs.length, 1);
  assert.equal(failed.logs[0].outputData.status, 'failed');
  assert.equal(failed.logs[0].outputData.failedStage, 'discovery');
  assert.deepEqual(failed.logs[0].outputData.counts, {
    proposed: 0, crawlAttempted: 0, crawled: 0, passed: 0, selectedForSave: 0, saved: 0,
  });
  assert.deepEqual([...empty.writes, ...malformed.writes, ...failed.writes], []);
});

test('public crawler rejects literal private addresses and cross-domain URLs', async () => {
  for (const url of ['http://127.0.0.1/', 'http://[::1]/', 'https://othercompany.com/', 'https://samplecompany.com:8080/']) {
    await assert.rejects(fetchPublicPage(url, { rootDomain: page.rootDomain }), /Invalid public crawl URL/);
  }
});

test('research runs the public crawler and extracts evidence before publishing', async (t) => {
  const https = require('node:https');
  const { EventEmitter } = require('node:events');
  const { Readable } = require('node:stream');
  const { crawlAndExtractDomain } = require('../src/crawler/crawler');
  t.mock.method(https, 'get', (url, _options, callback) => {
    const request = new EventEmitter();
    const isRobots = url.pathname === '/robots.txt';
    const isHomepage = url.pathname === '/';
    const html = `<html><head><title>Sample Company</title>
      <script type="application/ld+json">{"@type":"Organization","name":"Sample Company",
      "address":{"addressLocality":"Dallas","addressRegion":"TX","postalCode":"75201"}}</script>
      </head><body><h1>Sample Company</h1><p>Logistics services for regional carriers</p>
      <p>Jane Doe, Founder</p><p>We operate freight and warehouse services from our Dallas office.</p></body></html>`;
    const response = Readable.from([Buffer.from(isHomepage ? html : '')]);
    response.statusCode = isHomepage ? 200 : 404;
    response.headers = { 'content-type': isRobots ? 'text/plain' : 'text/html' };
    queueMicrotask(() => callback(response));
    return request;
  });
  const agent = createResearchAgent({
    discover: async () => ({ data: [candidate], model: 'fixture' }),
    retrieve: async () => [],
    crawl: crawlAndExtractDomain,
    save: async (_workspace, _icp, leads) => leads,
    log: async () => {},
  });
  const { leads, research } = await agent.conductResearch(input);
  assert.equal(leads.length, 1, JSON.stringify(research.rejected));
  assert.equal(leads[0].evidence.territory.url, websiteLink);
  assert.equal(leads[0].evidence.role.quote, candidate.roleQuote);
  assert.equal(leads[0].contactEmail, null);
});

test('OpenAI preference uses web search and the same crawler gate', async () => {
  const { createLeadDiscovery } = require('../src/services/leadDiscovery');
  const discover = createLeadDiscovery({
    env: { GEMINI_API_KEY: 'fixture-gemini', OPENAI_API_KEY: 'fixture-openai', LEAD_DISCOVERY_PROVIDER: 'openai' },
    budget: { run: (fn) => fn() },
    searchWithGemini: async () => assert.fail('Only the chosen provider should run'),
    fetchResponse: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      assert.equal(options.headers.Authorization, 'Bearer fixture-openai');
      const body = JSON.parse(options.body);
      assert.equal(body.tool_choice.type, 'web_search');
      assert.equal(body.store, false);
      assert.equal(body.text, undefined);
      return Response.json({
        status: 'completed', model: 'fixture-openai-model',
        output: [
          { type: 'web_search_call', status: 'completed' },
          { type: 'message', content: [{
            type: 'output_text', text: '```json\n' + JSON.stringify({ candidates: [candidate] }) + '\n```\nSource: company website',
            annotations: [{ type: 'url_citation', url: websiteLink, title: 'Company website' }],
          }] },
        ],
      });
    },
  });
  const { agent, logs, crawls } = setup({ discover, pages: { [websiteLink]: page } });
  const { leads, research } = await agent.conductResearch(input);
  assert.equal(research.provider, 'openai');
  assert.equal(leads[0].source, 'openai');
  assert.equal(leads[0].emailVerified, null);
  assert.deepEqual(crawls, [websiteLink]);
  assert.deepEqual(logs[0].outputData.groundingSources, [{ url: websiteLink, title: 'Company website' }]);
});

test('discovery skips missing keys, respects provider order and stops on a valid empty result', async () => {
  const { createLeadDiscovery } = require('../src/services/leadDiscovery');
  const request = { prompt: 'Find candidates', system: 'Return JSON' };
  const geminiOnly = createLeadDiscovery({
    env: { GEMINI_API_KEY: 'fixture', LEAD_DISCOVERY_PROVIDER: 'openai' },
    searchWithGemini: async () => ({ data: [] }),
    fetchResponse: async () => assert.fail('OpenAI key is absent'),
  });
  assert.deepEqual(await geminiOnly(request), { data: [], provider: 'gemini' });

  const order = [];
  const both = createLeadDiscovery({
    env: { GEMINI_API_KEY: 'fixture', OPENAI_API_KEY: 'fixture', LEAD_DISCOVERY_PROVIDER: 'openai' },
    budget: { run: (fn) => fn() },
    searchWithGemini: async () => { order.push('gemini'); return { data: [] }; },
    fetchResponse: async () => { order.push('openai'); return new Response(null, { status: 503 }); },
  });
  await assert.rejects(both(request), { code: 'RESEARCH_UNAVAILABLE' });
  assert.deepEqual(order, ['openai']);

  const geminiFirst = createLeadDiscovery({
    env: { GEMINI_API_KEY: 'fixture', OPENAI_API_KEY: 'fixture' },
    searchWithGemini: async () => ({ data: [] }),
    fetchResponse: async () => assert.fail('A successful empty result should stop discovery'),
  });
  assert.equal((await geminiFirst(request)).provider, 'gemini');
});

test('OpenAI-only setup surfaces quota errors and requires a completed web search', async () => {
  const { createLeadDiscovery } = require('../src/services/leadDiscovery');
  const env = { OPENAI_API_KEY: 'fixture' };
  const budget = { run: (fn) => fn() };
  const request = { prompt: 'Find candidates', system: 'Return JSON' };
  await assert.rejects(createLeadDiscovery({ env, budget, fetchResponse: async () => new Response(null, { status: 429 }) })(request), {
    code: 'RESEARCH_QUOTA_EXCEEDED', statusCode: 429,
  });
  await assert.rejects(createLeadDiscovery({
    env, budget, fetchResponse: async () => Response.json({ status: 'completed', output: [] }),
  })(request), { code: 'RESEARCH_RESPONSE_INVALID' });
  await assert.rejects(createLeadDiscovery({ env: {} })(request), { code: 'RESEARCH_UNAVAILABLE' });
});

test('normalized evidence ranks a genuine company while excluding the workspace domain before crawling', async () => {
  const self = { ...candidate, websiteLink: 'https://sales.workspace-example.com/' };
  const actual = { ...candidate, companyName: 'SampleCompany Pvt Ltd', industryQuote: '“LOGISTICS   services for regional carriers”' };
  const crawled = [];
  let calls = 0;
  let cachedResult;
  const agent = createResearchAgent({
    discover: async () => { calls++; return { data: [self, actual], provider: 'gemini' }; },
    cache: async (_key, _ttl, load) => {
      if (cachedResult) return { value: cachedResult, cacheHit: true };
      cachedResult = await load();
      return { value: cachedResult, cacheHit: false };
    },
    crawl: async (url) => {
      crawled.push(url);
      return { page: { ...page, hqLocation: 'Mumbai, Maharashtra, IN' } };
    },
    save: async (_workspace, _icp, rows) => rows,
    log: async () => {},
  });
  const spec = { ...input, businessProfile: { region: 'India', websiteUrl: 'https://www.workspace-example.com/', industry: 'Logistics' } };
  const first = await agent.conductResearch(spec);
  const second = await agent.conductResearch(spec);
  assert.equal(calls, 1);
  assert.deepEqual(crawled, [actual.websiteLink, actual.websiteLink]);
  assert.equal(first.research.rejected.self_domain, 1);
  assert.equal(second.research.cache_hit, true);
  assert.equal(second.research.requests_used, 0);
  assert.ok(first.leads[0].fitScore >= 50 && first.leads[0].fitScore <= 100);
  assert.ok(first.leads[0].fitReasons.length > 0);
});

test('public discovery verifies imported domains without using the AI provider', async () => {
  const { createResearchAgent } = require('../src/services/researchAgent');
  const visited = [];
  const agent = createResearchAgent({
    publicDiscovery: true,
    discover: async () => assert.fail('Public discovery must not call the AI provider'),
    loadSegments: async () => ({
      segments: [{ name: 'India logistics', industry: 'Transport & Logistics', region: 'India' }],
      exclusions: ['wareiq.com', 'golorry.com', 'shipyaari.com', 'shiprocket.in'],
    }),
    crawl: async (url) => {
      visited.push(url);
      return { page: { ...page, companyName: 'iThink Logistics', url, rootDomain: 'ithinklogistics.com',
        hqLocation: 'Mumbai, Maharashtra, India',
        sections: [{ url, cleanText: 'We provide logistics and shipping services across India.' }] } };
    },
    save: async (_workspace, _icp, leads) => leads,
    log: async () => {},
  });
  const { leads, research } = await agent.conductResearch({
    ...input, businessProfile: { region: 'India' },
  });
  assert.deepEqual(visited, ['https://www.ithinklogistics.com/']);
  assert.equal(research.requests_used, 0);
  assert.equal(leads[0].evidence.discovery.url, 'https://www.ithinklogistics.com/about');
  assert.equal(leads[0].evidence.industry.url, visited[0]);
});

test('public catalog discovers SaaS and financial technology companies without mixing in unrelated sectors', () => {
  const { discoverPublicProspects } = require('../src/services/publicDiscovery');
  const result = discoverPublicProspects([
    { industry: 'B2B SaaS' },
    { industry: 'Financial Technology' },
  ], ['zoho.com']);
  assert.deepEqual(result.data.map(({ companyName, segment }) => [companyName, segment]), [
    ['SuprSend', 0],
    ['Razorpay', 1],
    ['Cashfree Payments', 1],
  ]);
  assert.ok(result.data.every(({ sourceUrl }) => sourceUrl.startsWith('https://')));
});
