require('dotenv').config();
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { client } = require('../src/db');

async function testCrawlerMigration() {
  const host = process.env.DB_HOST || 'localhost';
  const dbName = process.env.DB_NAME || 'postrichment';
  assert.strictEqual(host, 'localhost', `Expected localhost DB for tests, got ${host}`);

  const upSql = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'db', 'migrations', '0001_crawler_additive.sql'),
    'utf8'
  );
  const rollbackSql = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'db', 'migrations', '0001_crawler_rollback.sql'),
    'utf8'
  );

  // 1. Verify committed schema has all 4 crawler_* tables and 9 crm_prospects columns
  const tables = await client`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE 'crawler_%'
    ORDER BY table_name
  `;
  assert.deepStrictEqual(
    tables.map((t) => t.table_name),
    ['crawler_chunks', 'crawler_pages', 'crawler_rejections', 'crawler_runs'],
    'All 4 crawler_* tables must exist'
  );

  const expectedCols = [
    'content_hash',
    'crawled_at',
    'domain',
    'email_verified',
    'freshness_status',
    'icp_score',
    'last_verified_at',
    'signal_details',
    'source',
  ];
  const cols = await client`
    SELECT column_name, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_name = 'crm_prospects'
      AND column_name = ANY(${expectedCols})
    ORDER BY column_name
  `;
  assert.deepStrictEqual(
    cols.map((c) => c.column_name),
    expectedCols,
    'All 9 additive columns must exist on crm_prospects'
  );
  for (const c of cols) {
    assert.strictEqual(c.is_nullable, 'YES', `Column ${c.column_name} must be nullable`);
  }

  // Verify partial unique index exists
  const uidx = await client`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'crm_prospects'
      AND indexname = 'crm_prospects_workspace_domain_uidx'
  `;
  assert.strictEqual(uidx.length, 1, 'crm_prospects_workspace_domain_uidx must exist');

  // Verify crawler_chunks.embedding is jsonb (no pgvector dependency)
  const embCol = await client`
    SELECT data_type
    FROM information_schema.columns
    WHERE table_name = 'crawler_chunks' AND column_name = 'embedding'
  `;
  assert.strictEqual(embCol.length, 1);
  assert.strictEqual(embCol[0].data_type, 'jsonb', 'crawler_chunks.embedding must be jsonb');

  // 2. Test idempotent re-run + rollback + re-apply inside a rolled-back transaction
  // so existing crawled data in crawler_pages is preserved
  const SENTINEL = 'MIGRATION_TEST_ROLLBACK_SENTINEL';
  const beforeCount = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source IS DISTINCT FROM 'scraper'`;

  try {
    await client.begin(async (tx) => {
      // Idempotent up
      await tx.unsafe(upSql);

      // Rollback drops crawler_* and new columns
      await tx.unsafe(rollbackSql);
      const afterDrop = await tx`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name LIKE 'crawler_%'
      `;
      assert.strictEqual(afterDrop.length, 0, 'Rollback must drop all crawler_* tables');

      const afterDropCols = await tx`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'crm_prospects' AND column_name = ANY(${expectedCols})
      `;
      assert.strictEqual(afterDropCols.length, 0, 'Rollback must drop additive crm_prospects columns');

      // Re-apply brings everything back cleanly
      await tx.unsafe(upSql);
      const afterReapply = await tx`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name LIKE 'crawler_%'
        ORDER BY table_name
      `;
      assert.strictEqual(afterReapply.length, 4, 'Re-apply must recreate all 4 crawler_* tables');

      // Roll back transaction so existing local crawler_pages test rows stay intact
      throw new Error(SENTINEL);
    });
  } catch (err) {
    if (err.message !== SENTINEL) throw err;
  }

  const afterCount = await client`SELECT COUNT(*)::int AS cnt FROM crm_prospects WHERE source IS DISTINCT FROM 'scraper'`;
  assert.strictEqual(afterCount[0].cnt, beforeCount[0].cnt, 'Existing crm_prospects rows must remain untouched');

  console.log(`✔ Migration test passed on ${host}/${dbName} (additive, idempotent, rollback + re-apply verified)`);
}

testCrawlerMigration()
  .then(async () => {
    await client.end();
  })
  .catch(async (err) => {
    console.error('❌ Migration test failed:', err);
    await client.end();
    process.exit(1);
  });
