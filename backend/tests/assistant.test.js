const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');

test('chat scopes data, limits context, carries history and stops on quota', async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const sql = parts => pg.exec(parts[0]);
  sql.unsafe = text => pg.exec(text);
  sql.begin = fn => fn(sql);
  const database = require('../src/db');
  await database.initDatabase(sql);
  database.db = drizzle(pg);
  await pg.exec(`
    INSERT INTO workspaces(name) VALUES ('a'), ('b');
    INSERT INTO business_profiles(workspace_id, company_name) VALUES (1,'agency'),(2,'private');
    INSERT INTO icp_profiles(workspace_id,business_profile_id,title) VALUES (1,1,'local'),(2,2,'private'),(1,1,'other');
    INSERT INTO crm_prospects(workspace_id,icp_profile_id,company_name,contact_email)
      VALUES (1,1,'Named Lead','private@example.com'), (2,2,'private',null), (1,3,'unrelated',null);
    INSERT INTO crm_prospects(workspace_id,icp_profile_id,company_name,score)
      SELECT 1,1,'Lead ' || i,i FROM generate_series(1,6) i;
  `);
  const llm = require('../src/services/llm');
  const prompts = [];
  t.mock.method(llm, 'generate', async options => {
    prompts.push(JSON.parse(options.prompt));
    if (prompts.length > 1) throw Object.assign(Error('quota'), { status: 429 });
    return { answer: 'Draft response' };
  });
  const { chat, chatSchema } = require('../src/controllers/assistantController');
  const history = [{ question: 'What next?', answer: 'Follow up' }];
  const ask = icpId => chat({ workspaceId: 1, body: chatSchema.parse({ question: 'Draft for Named Lead', history, icpId }) },
    { status: status => ({ json: body => ({ status, ...body }) }) }, error => { throw error; });
  assert.throws(() => chatSchema.parse({ question: '  ' }));
  assert.throws(() => chatSchema.parse({ question: 'a'.repeat(601) }));
  assert.equal((await ask(2)).status, 404);
  assert.equal(prompts.length, 0);
  assert.equal((await ask(1)).data.answer, 'Draft response');
  assert.deepEqual(prompts[0].history, history);
  assert.equal(prompts[0].examples.length, 5);
  assert.equal(prompts[0].examples[0].company, 'Named Lead');
  assert.equal(prompts[0].totals[0].count, 7);
  assert.doesNotMatch(JSON.stringify(prompts[0]), /private|unrelated/);
  assert.equal((await ask()).status, 429);
  assert.equal(prompts.length, 2);
  assert.equal(prompts[1].totals[0].count, 8);
  assert.doesNotMatch(JSON.stringify(prompts[1]), /private/);
});
