const test = require('node:test');
const assert = require('node:assert/strict');
const { createBudget, call, runUsage, estimate } = require('../src/services/llmBudget');
const { buildDiscoveryRequest } = require('../src/services/researchSegments');
const { createLeadDiscovery } = require('../src/services/leadDiscovery');

function memorySql() {
  const rows = new Map();
  let queue = Promise.resolve();
  const sql = async (chunks, ...args) => {
    const query = chunks.join('?');
    if (query.includes('advisory')) return [];
    if (query.includes('sum(requests)')) {
      const all = [...rows.values()].filter((r) => r.day === args[0]);
      return [{ used: all.reduce((n, r) => n + r.requests, 0),
        tokens: all.reduce((n, r) => n + r.tokens, 0), exhausted: all.some((r) => r.exhausted) }];
    }
    if (query.includes('INSERT INTO')) {
      const [day, provider] = args;
      const key = JSON.stringify([day, provider]);
      const row = rows.get(key) || { day, requests: 0, tokens: 0, exhausted: false };
      row.requests++;
      rows.set(key, row);
      return [];
    }
    if (query.includes('UPDATE llm_usage')) {
      const [input, output, exhausted, day, provider] = args;
      const row = rows.get(JSON.stringify([day, provider]));
      row.tokens += input + output;
      row.exhausted ||= exhausted;
      return [];
    }
    throw new Error('Unexpected SQL');
  };
  sql.begin = (fn) => {
    const result = queue.then(() => fn(sql));
    queue = result.catch(() => {});
    return result;
  };
  return sql;
}

test('global UTC limit holds under concurrent providers and preserves two reserved requests', async () => {
  const guard = createBudget({ sql: memorySql(), limit: 20, reserve: 2 });
  let calls = 0;
  const results = await Promise.all(Array.from({ length: 21 }, (_, i) => guard.run(async () => {
    calls++;
    return { usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 } };
  }, { provider: i % 2 ? 'gemini' : 'openai', input: 'mock' })));
  assert.equal(calls, 18);
  assert.equal(results.filter(({ blocked }) => blocked).length, 3);
  assert.deepEqual(await guard.usage(), { used: 18, limit: 20, remaining: 0, tokensToday: 90 });
});

test('the 21st request is blocked with zero reserve and quota errors stop calls until the UTC day changes', async () => {
  let day = '2026-12-15';
  const guard = createBudget({ sql: memorySql(), limit: 20, reserve: 0, today: () => day });
  const options = { provider: 'gemini', input: 'mock' };
  for (let i = 0; i < 20; i++) await guard.run(async () => 'OK', options);
  assert.deepEqual(await guard.run(() => assert.fail('21st call reached provider'), options), { blocked: true, remaining: 0 });
  day = '2026-12-16';
  const metrics = { requests_used: 0, input_tokens: 0, output_tokens: 0 };
  await runUsage.run(metrics, () => assert.rejects(call(async () => {
    throw Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 });
  }, options, guard), { code: 'RESEARCH_QUOTA_EXCEEDED' }));
  assert.deepEqual(metrics, { requests_used: 1, input_tokens: 1, output_tokens: 0 });
  assert.equal((await guard.usage()).remaining, 0);
  await assert.rejects(call(() => assert.fail('quota latch failed'), { ...options, provider: 'openai' }, guard), { statusCode: 429 });
});

test('discovery never calls a second provider and stays within the estimated prompt cap', async () => {
  const segment = { industry: 'Logistics', region: 'India', stack: ['shipping'], triggers: ['expansion'] };
  const domains = Array.from({ length: 31 }, (_, index) => `sample-company-number-${index}.example.com`);
  const request = buildDiscoveryRequest([segment, segment], domains);
  assert.ok(estimate(request.system) + estimate(request.prompt) <= 900);
  assert.equal(request.maxOutputTokens, 1500);
  const discover = createLeadDiscovery({
    env: { GEMINI_API_KEY: 'mock', OPENAI_API_KEY: 'mock' },
    searchWithGemini: async () => { throw Object.assign(new Error('Quota'), { code: 'RESEARCH_QUOTA_EXCEEDED' }); },
    fetchResponse: () => assert.fail('must not fall back after a provider request'),
  });
  await assert.rejects(discover(request), { code: 'RESEARCH_QUOTA_EXCEEDED' });
});

test('shared cache coalesces concurrent requests and refreshes expired entries', async () => {
  const { createCache } = require('../src/services/llmCache');
  const entries = new Map();
  let now = 0;
  const sql = async (query, key, value, ttl) => {
    if (query[0].includes('SELECT')) {
      const row = entries.get(key);
      return row && row.expires > now ? [row] : [];
    }
    entries.set(key, { value, expires: now + ttl });
    return [];
  };
  sql.json = (value) => value;
  const cache = createCache(sql);
  let calls = 0;
  const loader = async () => ++calls;
  const first = await Promise.all([cache(['workspace', 1], 10, loader), cache(['workspace', 1], 10, loader)]);
  assert.deepEqual(first.map(({ value }) => value), [1, 1]);
  assert.equal(first.filter(({ cacheHit }) => cacheHit).length, 1);
  assert.deepEqual(await cache(['workspace', 1], 10, loader), { value: 1, cacheHit: true });
  now = 11;
  assert.deepEqual(await cache(['workspace', 1], 10, loader), { value: 2, cacheHit: false });
});
