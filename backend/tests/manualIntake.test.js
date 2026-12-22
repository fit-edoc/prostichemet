const assert = require('node:assert/strict');
const { test } = require('node:test');
const { intakeSchema, parseRows, verifyNeed, scoreNeed, contentKey } = require('../src/services/manualIntake');

test('CSV handles quoted commas, line breaks, escaped quotes and optional contact fields', () => {
  const [row] = parseRows({ csv: '\uFEFFtext,company,email,url\r\n"Need a redesign,\r\ncalled ""Atlas""","Atlas, Inc.",ops@example.com,https://example.com/post' });
  assert.equal(row.text, 'Need a redesign, called "Atlas"');
  assert.equal(row.company, 'Atlas, Inc.');
  assert.equal(row.email, 'ops@example.com');
  assert.equal(row.url, 'https://example.com/post');
  assert.throws(() => parseRows({ csv: 'text\n"unclosed' }), /unclosed/);
  assert.throws(() => parseRows({ csv: 'text\n' + Array(6).fill('Need').join('\n') }), /1 to 5/);
  assert.equal(intakeSchema.safeParse({ icpId: 2, text: 'Post', csv: 'text\nPost' }).success, false);
  assert.equal(intakeSchema.safeParse({ icpId: 2, text: 'Post', url: 'javascript:alert(1)' }).success, false);
});

test('requires a source quote and removes metadata absent from the input', () => {
  const text = 'We need a website redesign. Based in Noida.';
  const raw = { need: { service: 'Website redesign', evidence: 'We need a website redesign.', location: 'Noida', budget: '50000 INR', date: '2026-12-10' } };
  assert.deepEqual(verifyNeed(raw, text), {
    service: 'Website redesign', evidence: 'We need a website redesign.', location: 'Noida', budget: null, date: null,
  });
  assert.equal(verifyNeed(raw, 'We sell website redesign.'), null);
  assert.equal(verifyNeed({ need: null }, text), null);
  assert.throws(() => verifyNeed({}, text), /invalid need assessment/);
});

test('known recent Delhi NCR need ranks above stale or missing metadata', () => {
  const icp = { targetIndustries: ['Retail'], painPoints: [] };
  const profile = { region: 'Delhi NCR', productDescription: 'Website design development' };
  const now = Date.parse('2026-12-22');
  const need = { service: 'Website design development', evidence: 'Retail shop needs a website', location: 'Noida', date: '2026-12-15', budget: 'INR 50000' };
  assert.deepEqual(scoreNeed(need, icp, profile, now).parts, { need: 50, recency: 20, fit: 30 });
  assert.equal(scoreNeed(need, icp, profile, now).score, 100);
  assert.equal(scoreNeed({ ...need, date: '2026-11-01', location: 'Unknown' }, icp, profile, now).score, 70);
  assert.equal(scoreNeed({ ...need, date: '2026-12-24' }, icp, profile, now).parts.recency, 0);
});

test('deduplication ignores differences in post case and whitespace', () => {
  assert.equal(contentKey('  WE need\na website '), contentKey('we need a website'));
  assert.notEqual(contentKey('we need a website'), contentKey('we need a new website'));
});
