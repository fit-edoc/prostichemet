const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { assess, rank } = require('../src/services/opportunities');

test('local ranking changes with the business and supports service aliases', () => {
  const rows = ['Seeking a Shopify developer', 'Looking for GST help'].map((text, id) => ({ id, payload: { text } }));
  const first = productDescription => rank(rows, { profile: { productDescription }, icp: {} })[0].id;
  assert.equal(first('Website development'), 0);
  assert.equal(first('Taxation'), 1);
  const [regional] = rank([{ payload: { text: 'Construction in India' } }],
    { profile: { region: 'India', productDescription: 'Bookkeeping' }, icp: {} });
  assert.equal(regional.similarity, 0);
});

test('batch checks reject missing IDs, duplicate IDs and swapped evidence', async () => {
  const rows = [{ text: 'Request one' }, { text: 'Request two' }];
  const wrong = { id: 0, need: { service: 'Example', evidence: rows[1].text } };
  await assert.rejects(assess(rows, () => ({ items: [wrong] })), /Incomplete/);
  await assert.rejects(assess(rows, () => ({ items: [wrong, wrong] })), /IDs/);
  assert.deepEqual(await assess(rows, () => ({ items: [{ id: 1, need: null }, wrong] })), [null, null]);
});

test('isolated PostgreSQL inbox, workspace boundaries, cached preview and explicit save', async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const sql = async (parts, ...args) => {
    if (!args.length) return pg.exec(parts[0]);
    const query = parts.reduce((q, part, i) => q + '$' + i + part);
    return (await pg.query(query, args)).rows;
  };
  sql.json = JSON.stringify;
  sql.unsafe = text => pg.exec(text);
  sql.begin = fn => fn(sql);
  const database = require('../src/db');
  await database.initDatabase(sql);
  await database.initDatabase(sql);
  await pg.exec("INSERT INTO workspaces(name) VALUES ('a'), ('b'); INSERT INTO business_profiles(workspace_id,company_name,product_description) VALUES (1,'a','Web design'),(2,'b','Taxation'); INSERT INTO icp_profiles(workspace_id,business_profile_id,title) VALUES (1,1,'a'),(2,2,'b');");
  // Node isolates each test file. Replace dependencies before loading the controller.
  database.db = drizzle(pg);
  database.client = sql;
  let calls = 0;
  const generate = ({ prompt }) => {
    calls++;
    if (calls > 1) throw Object.assign(Error('429 quota'), { status: 429 });
    const { items } = JSON.parse(prompt);
    assert.equal(items.length, 2);
    return { items: [{ id: 1, need: null }, { id: 0, need: { service: 'Web design', evidence: items[0].text } }] };
  };
  require.cache[require.resolve('../src/services/llm')] = { exports: { generate }, loaded: true };
  const { intake, intakeSchema } = require('../src/controllers/manualIntakeController');
  async function run(body, workspaceId = 1) {
    return intake({ workspaceId, body: intakeSchema.parse({ icpId: workspaceId, ...body }) },
      { status: () => ({ json: result => result.data || result.error }) }, error => { throw error; });
  }
  const csv = 'text,url\nWe need a website,https://example.com/post\nWe sell accounting,\nWe need a website,';
  const browse = { action: 'browse' };
  assert.throws(() => intakeSchema.parse({ icpId: 1, ...browse, save: true }));
  const statuses = result => result.items.map(item => item.status);
  assert.deepEqual(statuses(await run({ csv, action: 'stage' })), ['staged', 'staged', 'duplicate']);
  assert.equal((await run(browse)).items[0].payload.url, 'https://example.com/post');
  assert.equal((await run(browse, 2)).items.length, 0);
  assert.equal((await run({ ...browse, icpId: 1 }, 2)).code, 'NOT_FOUND');
  assert.equal(calls, 0);
  assert.deepEqual(statuses(await run({ csv })), ['preview', 'no_evidence', 'duplicate']);
  const saved = async () => (await pg.query('SELECT evidence FROM crm_prospects')).rows;
  assert.equal((await saved()).length, 0);
  assert.deepEqual(statuses(await run({ csv, save: true })), ['saved', 'no_evidence', 'duplicate']);
  assert.equal(calls, 1);
  assert.equal((await saved())[0].evidence.manual.sourceUrl, 'https://example.com/post');
  assert.equal((await run(browse)).items.length, 1);
  assert.deepEqual(statuses(await run({ text: 'Another enquiry', save: true })), ['quota_exhausted']);
  assert.equal(calls, 2);
  assert.equal((await saved()).length, 1);
});
