const { call, isQuotaError } = require('./llmBudget');
const gemini = require('./llm');

function discoveryError(message, code = 'RESEARCH_UNAVAILABLE', statusCode = 503) {
  return Object.assign(new Error(message), { code, statusCode });
}

async function searchWithOpenAI({ prompt, system }, { apiKey, model, fetchResponse, budget }) {
  const instructions = system.replace('only a JSON array of', 'only a JSON object with a candidates array of') +
    ' Use one key, candidates. Put the JSON in a fenced code block and citations outside it.';
  let response;
  try {
    response = await call(async () => {
      const response = await fetchResponse('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25_000),
        body: JSON.stringify({
          model,
          instructions,
          input: prompt,
          tools: [{ type: 'web_search' }],
          tool_choice: { type: 'web_search' },
          max_output_tokens: 1500,
          temperature: 0.2,
          reasoning: { effort: 'none' },
          store: false,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const quota = response.status === 429 || isQuotaError(body?.error);
        throw discoveryError(`OpenAI discovery failed (HTTP ${response.status}).`,
          quota ? 'RESEARCH_QUOTA_EXCEEDED' : 'RESEARCH_UNAVAILABLE', quota ? 429 : 503);
      }
      return response.json();
    }, { provider: 'openai', input: [instructions, prompt] }, budget);
  } catch (error) {
    if (isQuotaError(error) || error.code === 'RESEARCH_UNAVAILABLE') throw error;
    throw discoveryError('OpenAI discovery could not reach the API.');
  }

  try {
    const result = response;
    const output = result.output || [];
    if (result.status !== 'completed' || !output.some((item) => item.type === 'web_search_call' && item.status === 'completed')) {
      throw new Error('Search did not complete');
    }
    const content = output.filter((item) => item.type === 'message')
      .flatMap((item) => item.content).filter((item) => item.type === 'output_text');
    const text = content.map((item) => item.text).join('').trim();
    const fencedJson = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const { candidates } = JSON.parse(fencedJson?.[1] || text);
    if (!Array.isArray(candidates)) throw new Error('Invalid candidate list');
    const sources = content.flatMap(({ annotations }) => annotations || [])
      .filter(({ type, url }) => type === 'url_citation' && url)
      .map(({ url, title }) => ({ url, title }));
    return { data: candidates, model: result.model || model, sources };
  } catch {
    throw discoveryError('OpenAI returned an invalid lead discovery response.', 'RESEARCH_RESPONSE_INVALID', 502);
  }
}

function createLeadDiscovery({
  env = process.env,
  searchWithGemini = (request) => gemini.generateGrounded(request),
  fetchResponse = (...args) => fetch(...args),
  budget,
} = {}) {
  return async (request) => {
    const providers = {
      gemini: env.GEMINI_API_KEY?.trim() && searchWithGemini,
      openai: env.OPENAI_API_KEY?.trim() && ((input) => searchWithOpenAI(input, {
        apiKey: env.OPENAI_API_KEY.trim(), model: env.OPENAI_MODEL?.trim() || 'gpt-5.4-mini', fetchResponse, budget,
      })),
    };
    const order = env.LEAD_DISCOVERY_PROVIDER?.trim().toLowerCase() === 'openai'
      ? ['openai', 'gemini']
      : ['gemini', 'openai'];
    const provider = order.find((name) => providers[name]);
    if (!provider) throw discoveryError('Set GEMINI_API_KEY or OPENAI_API_KEY to enable lead discovery.');
    const result = await providers[provider](request);
    if (!Array.isArray(result?.data)) {
      throw discoveryError('The provider returned an invalid lead discovery response.', 'RESEARCH_RESPONSE_INVALID', 502);
    }
    return { ...result, provider };
  };
}

module.exports = { createLeadDiscovery, discoverLeads: createLeadDiscovery() };
