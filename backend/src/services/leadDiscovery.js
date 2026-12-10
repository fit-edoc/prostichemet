const gemini = require('./llm');

function discoveryError(message, code = 'RESEARCH_UNAVAILABLE', statusCode = 503) {
  return Object.assign(new Error(message), { code, statusCode });
}

async function searchWithOpenAI({ prompt, system }, { apiKey, model, fetchResponse }) {
  let response;
  try {
    response = await fetchResponse('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        model,
        instructions: `${system} Return a JSON object with one key, candidates, containing the requested array. Put the JSON in a fenced code block and put any citations outside that block.`,
        input: prompt,
        tools: [{ type: 'web_search' }],
        tool_choice: { type: 'web_search' },
        store: false,
      }),
    });
  } catch {
    throw discoveryError('OpenAI discovery could not reach the API.');
  }

  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429) {
      throw discoveryError('OpenAI discovery quota or rate limit was exceeded.', 'RESEARCH_QUOTA_EXCEEDED', 429);
    }
    throw discoveryError(`OpenAI discovery failed (HTTP ${response.status}). Check the API project and model settings.`);
  }

  try {
    const result = await response.json();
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
} = {}) {
  return async (request) => {
    const providers = {
      gemini: env.GEMINI_API_KEY?.trim() && searchWithGemini,
      openai: env.OPENAI_API_KEY?.trim() && ((input) => searchWithOpenAI(input, {
        apiKey: env.OPENAI_API_KEY.trim(), model: env.OPENAI_MODEL?.trim() || 'gpt-5.4-mini', fetchResponse,
      })),
    };
    const order = env.LEAD_DISCOVERY_PROVIDER?.trim().toLowerCase() === 'openai'
      ? ['openai', 'gemini']
      : ['gemini', 'openai'];
    let failure;
    for (const provider of order) {
      if (!providers[provider]) continue;
      try {
        const result = await providers[provider](request);
        if (!Array.isArray(result?.data)) {
          throw discoveryError('The provider returned an invalid lead discovery response.', 'RESEARCH_RESPONSE_INVALID', 502);
        }
        return { ...result, provider };
      } catch (error) {
        if (!['RESEARCH_UNAVAILABLE', 'RESEARCH_QUOTA_EXCEEDED', 'RESEARCH_RESPONSE_INVALID'].includes(error.code)) {
          throw error;
        }
        failure = error;
        console.warn(`Lead discovery failed with ${provider}: ${error.code}`);
      }
    }
    throw failure || discoveryError('Set GEMINI_API_KEY or OPENAI_API_KEY to enable lead discovery.');
  };
}

module.exports = { createLeadDiscovery, discoverLeads: createLeadDiscovery() };
