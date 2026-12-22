require('dotenv').config({ quiet: true });
const { client } = require('./src/db');
const llm = require('./src/services/llm');

(async () => {
  if (!llm.ai) throw new Error('GEMINI_API_KEY is required.');
  const result = await llm.ai.models.embedContent({
    model: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
    contents: 'Test sales',
  });
  console.log('Embedding dimensions:', result.embeddings?.[0]?.values?.length);
})().catch((error) => {
  console.error(error.code || error.message);
  process.exitCode = 1;
}).finally(() => client.end());
