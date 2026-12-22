require('dotenv').config({ quiet: true });
const { client } = require('../src/db');
const { guard } = require('../src/services/llmBudget');
const { discoverLeads } = require('../src/services/leadDiscovery');
const { buildDiscoveryRequest } = require('../src/services/researchSegments');

(async () => {
  const usage = await guard.usage();
  if (!usage.remaining) throw new Error('No daily requests remaining.');
  const { provider, model, data, sources } = await discoverLeads(buildDiscoveryRequest([
    { industry: 'Logistics', region: 'India', stack: [], triggers: [] },
  ], ['meraprofit.com']));
  console.log(JSON.stringify({ provider, model, candidates: data.length, sources: sources?.length || 0 }));
})().catch((error) => {
  console.error(error.code || error.message);
  process.exitCode = 1;
}).finally(() => client.end());
