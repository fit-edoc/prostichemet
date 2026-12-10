require('dotenv').config();
const fs = require('fs');
const path = require('path');
const postgres = require('postgres');

function resolveMigrationConnection() {
  const connectionString = process.env.CRAWLER_DATABASE_URL || process.env.DATABASE_URL;

  if (connectionString) {
    const parsed = new URL(connectionString);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return {
      meta: {
        source: process.env.CRAWLER_DATABASE_URL ? 'CRAWLER_DATABASE_URL' : 'DATABASE_URL',
        host: parsed.hostname,
        port: parsed.port || '5432',
        database: parsed.pathname.replace(/^\//, ''),
      },
      client: postgres(connectionString, {
        ssl: isLocal || process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
        max: 1,
        connect_timeout: 15,
      }),
    };
  }

  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT || '5432', 10);
  const database = process.env.DB_NAME || 'postrichment';

  return {
    meta: {
      source: 'DB_*',
      host,
      port: String(port),
      database,
    },
    client: postgres({
      host,
      port,
      database,
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
      max: 1,
      connect_timeout: 15,
    }),
  };
}

async function runMigration() {
  const direction = process.argv.includes('--rollback') ? 'rollback' : 'up';
  const fileName =
    direction === 'rollback' ? '0001_crawler_rollback.sql' : '0001_crawler_additive.sql';
  const sqlPath = path.join(__dirname, '..', 'db', 'migrations', fileName);
  const sqlText = fs.readFileSync(sqlPath, 'utf8');

  const { meta, client } = resolveMigrationConnection();
  try {
    console.log(
      `[crawler:migrate] Target (${meta.source}): host=${meta.host} port=${meta.port} database=${meta.database}`
    );
    console.log(`[crawler:migrate] Applying ${fileName}...`);
    await client.begin(async (tx) => {
      await tx.unsafe(sqlText);
    });
    console.log(`[crawler:migrate] Successfully applied ${fileName}.`);
  } finally {
    await client.end();
  }
}

runMigration().catch((err) => {
  console.error('[crawler:migrate] Migration failed:', err.message);
  process.exit(1);
});
