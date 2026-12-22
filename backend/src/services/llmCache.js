const { createHash } = require('node:crypto');
const { client } = require('../db');

const hashInput = (input) => createHash('sha256').update(JSON.stringify(input)).digest('hex');
function createCache(sql = client) {
  const pending = new Map();
  return async function cached(input, ttlMs, load) {
    const key = hashInput(input);
    const [hit] = await sql`SELECT value FROM llm_cache WHERE key = ${key} AND expires_at > now()`;
    if (hit) return { value: hit.value, cacheHit: true };
    if (pending.has(key)) return { value: await pending.get(key), cacheHit: true };
    const task = (async () => {
      const value = await load();
      await sql`INSERT INTO llm_cache (key, value, expires_at)
        VALUES (${key}, ${sql.json(value)}, now() + ${ttlMs} * interval '1 millisecond')
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at`;
      return value;
    })();
    pending.set(key, task);
    try {
      return { value: await task, cacheHit: false };
    } finally {
      pending.delete(key);
    }
  };
}
module.exports = { cached: createCache(), createCache, hashInput };
