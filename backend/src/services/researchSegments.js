const { client } = require('../db');
const { extractRootDomain } = require('../crawler/domainUtils');
const { hashInput } = require('./llmCache');

const PROMPT_B = 'Use live web search. Return only a JSON array of up to 12 real companies across the supplied segments. Do not include reasoning. Each item: companyName, websiteLink (official homepage), segment (zero-based index), industry (exact segment label), industryQuote (short verbatim official-site text containing the industry). Include optional contactName, contactTitle, roleQuote, contactEmail, contactQuote only if publicly evidenced. Omit unknowns, skip the excluded domains, and never invent evidence.';

function segmentKey(segment) {
  return hashInput([segment.name, segment.industry, segment.region].map((value) => value.trim().toLowerCase()));
}

async function discoveryContext(workspaceId, icp, profile) {
  const stored = icp.criteria?.analysis?.segments;
  const segments = Array.isArray(stored) && stored.length ? stored : [{
    name: icp.title, industry: (icp.targetIndustries || []).slice(0, 3).join(' / ') || profile.industry || 'B2B',
    region: profile.region || 'Global', stack: [], triggers: [],
    legacyIndustries: icp.targetIndustries || [],
  }];
  if (!workspaceId) return { segments, exclusions: [] };
  const [domains, feedback] = await Promise.all([
    client`SELECT domain, website_link FROM crm_prospects WHERE workspace_id = ${workspaceId}
      ORDER BY updated_at DESC, id DESC LIMIT 60`,
    client`SELECT p.segment_key, count(*)::int AS leads,
      count(*) FILTER (WHERE f.contacted)::int AS contacts,
      count(*) FILTER (WHERE f.won)::int AS wins
      FROM crm_prospects p
      JOIN LATERAL (
        SELECT bool_or(action IN ('contacted','won')) AS contacted, bool_or(action = 'won') AS won
        FROM lead_feedback WHERE lead_id = p.id HAVING count(*) > 0
      ) f ON true
      WHERE p.workspace_id = ${workspaceId} AND p.segment_key IS NOT NULL GROUP BY p.segment_key`,
  ]);
  const rates = new Map(feedback.map(({ segment_key, leads, contacts, wins }) =>
    [segment_key, [contacts ? wins / contacts : 0, contacts / leads]]));
  const ordered = [...segments].sort((a, b) => {
    const [aWin, aContact] = rates.get(segmentKey(a)) || [0, 0];
    const [bWin, bContact] = rates.get(segmentKey(b)) || [0, 0];
    return bWin - aWin || bContact - aContact;
  });
  return {
    segments: ordered,
    exclusions: [...new Set(domains.map(({ domain, website_link }) =>
      extractRootDomain(domain || website_link)).filter(Boolean))].slice(0, 30),
  };
}

function buildDiscoveryRequest(segments, exclusions) {
  const compact = segments.map(({ industry, region, stack, triggers, legacyIndustries }) => ({
    industry: (legacyIndustries?.length ? legacyIndustries.map((label) => label.slice(0, 64)) : industry.slice(0, 64)),
    region: region.slice(0, 64),
    stack: (stack || []).slice(0, 4).map((word) => word.slice(0, 32)),
    triggers: (triggers || []).slice(0, 4).map((word) => word.slice(0, 32)),
  }));
  const exclude = [...exclusions];
  let prompt = JSON.stringify({ segments: compact, exclude });
  while (PROMPT_B.length + prompt.length > 3400 && exclude.length > 1) {
    exclude.pop();
    prompt = JSON.stringify({ segments: compact, exclude });
  }
  return { system: PROMPT_B, prompt, maxOutputTokens: 1500 };
}

module.exports = { discoveryContext, buildDiscoveryRequest, segmentKey };
