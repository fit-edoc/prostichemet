const { and, eq, gte, sql } = require('drizzle-orm');
const { db } = require('../db');
const { aiRuns } = require('../db/schema');
const llmProvider = require('../services/llm');
const { getCrawlerConfig } = require('./config');
const { PROMPT_VERSION, icpScorerResponseSchema, buildIcpScorerPrompt } = require('./prompts/icpScorer');

const PRIMARY_LLM_MODEL = 'gemini-3.8-flash';
const FALLBACK_LLM_MODEL = 'gemini-2.5-flash';

let primaryModelUnavailable = false;

function parseRawJson(rawText) {
  let txt = (rawText || '').trim();
  if (txt.startsWith('```json')) {
    txt = txt.replace(/^```json\s*/, '').replace(/\s*```$/, '');
  } else if (txt.startsWith('```')) {
    txt = txt.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  const first = txt.search(/[{\[]/);
  const last = Math.max(txt.lastIndexOf('}'), txt.lastIndexOf(']'));
  if (first !== -1 && last !== -1 && last >= first) {
    txt = txt.slice(first, last + 1);
  }
  return JSON.parse(txt);
}

async function callGeminiScorerOnce({ prompt, system, maxOutputTokens = 512, attempt = 1 }) {
  if (!llmProvider.ai) {
    throw new Error('GEMINI_API_KEY is required for ICP scoring');
  }

  if (!primaryModelUnavailable) {
    let timer;
    try {
      const primaryRes = await Promise.race([
        llmProvider.generate({ prompt, system, useSearch: false }),
        new Promise((resolve) => {
          timer = setTimeout(() => resolve('__TIMEOUT__'), 15000);
        }),
      ]);
      if (primaryRes && primaryRes !== '__TIMEOUT__') {
        return { rawObj: primaryRes, modelUsed: PRIMARY_LLM_MODEL, tokensUsed: null };
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
    primaryModelUnavailable = true;
  }

  try {
    const response = await llmProvider.ai.models.generateContent({
      model: FALLBACK_LLM_MODEL,
      contents: prompt,
      config: {
        temperature: 0,
        systemInstruction: system,
        responseMimeType: 'application/json',
        maxOutputTokens,
      },
    });
    const parsed = parseRawJson(response.text || '');
    const tokensUsed = response.usageMetadata?.totalTokenCount ?? null;
    return {
      rawObj: parsed,
      modelUsed: FALLBACK_LLM_MODEL,
      tokensUsed,
      usageMetadata: response.usageMetadata || null,
    };
  } catch (err) {
    const msg = err?.message || '';
    if (attempt < 6 && (msg.includes('429') || msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('RESOURCE_EXHAUSTED'))) {
      const m = msg.match(/"retryDelay"\s*:\s*"(\d+)s"|retry in (\d+(?:\.\d+)?)s/i);
      const waitMs = m
        ? Math.min(65000, Math.ceil(parseFloat(m[1] || m[2]) * 1000) + 1500)
        : 1500 * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, waitMs));
      return callGeminiScorerOnce({ prompt, system, maxOutputTokens, attempt: attempt + 1 });
    }
    return { rawObj: null, modelUsed: FALLBACK_LLM_MODEL, tokensUsed: null, parseError: msg };
  }
}

async function checkDailyGeminiCap() {
  const cfg = getCrawlerConfig();
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [row] = await db
    .select({
      count: sql`COUNT(*)::int`,
      tokens: sql`COALESCE(SUM(${aiRuns.tokensUsed}), 0)::int`,
    })
    .from(aiRuns)
    .where(and(eq(aiRuns.agentName, 'IcpScorer'), gte(aiRuns.createdAt, startOfDay)));

  const usedToday = row?.count || 0;
  const tokensToday = row?.tokens || 0;
  if (usedToday >= cfg.geminiDailyCap) {
    throw new Error(`GEMINI_DAILY_CAP (${cfg.geminiDailyCap}) reached for today (${usedToday} calls)`);
  }
  if (tokensToday >= cfg.geminiDailyTokenCap) {
    throw new Error(`GEMINI_DAILY_TOKEN_CAP (${cfg.geminiDailyTokenCap}) reached for today (${tokensToday} tokens)`);
  }
  return { usedToday, cap: cfg.geminiDailyCap, tokensToday, tokenCap: cfg.geminiDailyTokenCap };
}

const GLOBAL_REGION_PATTERN = /^(?:global|worldwide|anywhere|international|undisclosed(?:\s*\/\s*global)?)$/i;

const REGION_SYNONYMS = {
  delhi: ['delhi', 'new delhi', 'ncr', 'gurugram', 'gurgaon', 'noida', 'faridabad', 'ghaziabad', 'okhla'],
  'delhi ncr': ['delhi', 'new delhi', 'ncr', 'gurugram', 'gurgaon', 'noida', 'faridabad', 'ghaziabad'],
  bangalore: ['bangalore', 'bengaluru', 'karnataka'],
  bengaluru: ['bengaluru', 'bangalore', 'karnataka'],
  india: ['india', 'bengaluru', 'bangalore', 'mumbai', 'delhi', 'new delhi', 'ncr', 'gurugram', 'gurgaon', 'noida', 'hyderabad', 'pune', 'chennai'],
  uk: ['uk', 'united kingdom', 'england', 'london', 'manchester', 'birmingham', 'leeds', 'edinburgh', 'bristol', 'glasgow', 'britain'],
  'united kingdom': ['uk', 'united kingdom', 'england', 'london', 'manchester', 'birmingham', 'leeds', 'edinburgh', 'britain'],
  'north america': ['united states', 'usa', 'u.s.', 'us', 'canada', 'san francisco', 'new york', 'nyc', 'austin', 'seattle', 'boston', 'chicago', 'los angeles', 'denver', 'atlanta', 'miami', 'toronto', 'vancouver', 'california', 'texas', 'massachusetts', 'washington'],
  usa: ['united states', 'usa', 'u.s.', 'san francisco', 'new york', 'nyc', 'austin', 'seattle', 'boston', 'chicago', 'los angeles', 'denver', 'atlanta', 'miami', 'california', 'texas'],
  'united states': ['united states', 'usa', 'u.s.', 'san francisco', 'new york', 'nyc', 'austin', 'seattle', 'boston', 'chicago', 'los angeles', 'california', 'texas'],
  europe: ['europe', 'germany', 'berlin', 'munich', 'france', 'paris', 'netherlands', 'amsterdam', 'sweden', 'stockholm', 'ireland', 'dublin', 'spain', 'madrid', 'uk', 'united kingdom', 'london'],
};

function isGlobalRegion(region) {
  if (!region || typeof region !== 'string') return true;
  const r = region.trim().toLowerCase();
  if (!r) return true;
  if (GLOBAL_REGION_PATTERN.test(r)) return true;
  // e.g. "North America & Global" has "global" as an explicit fallback option
  const parts = r.split(/[&/]+/).map((p) => p.trim());
  return parts.some((p) => GLOBAL_REGION_PATTERN.test(p));
}

function expandRegionTokens(icpRegion) {
  const raw = (icpRegion || '').toLowerCase();
  const segments = raw.split(/[,&/]+/).map((s) => s.trim()).filter((s) => s.length >= 2);
  const expanded = new Set();

  for (const seg of segments) {
    expanded.add(seg);
    if (REGION_SYNONYMS[seg]) {
      for (const syn of REGION_SYNONYMS[seg]) expanded.add(syn);
    }
    for (const word of seg.split(/\s+/)) {
      if (word.length >= 2) {
        expanded.add(word);
        if (REGION_SYNONYMS[word]) {
          for (const syn of REGION_SYNONYMS[word]) expanded.add(syn);
        }
      }
    }
  }
  return Array.from(expanded);
}

function doesLocationMatchIcp(locationDetected, icpRegion, hqLocation = null) {
  if (isGlobalRegion(icpRegion)) return true;

  const candidateLoc = `${hqLocation || ''} ${locationDetected || ''}`.trim();
  if (!candidateLoc) return false;
  if (/^(?:global|worldwide|remote|globally\s+remote|unknown|n\/a)$/i.test(candidateLoc)) {
    return false;
  }

  const hay = candidateLoc.toLowerCase();
  const tokens = expandRegionTokens(icpRegion);

  for (const tok of tokens) {
    if (tok.length <= 2) {
      const re = new RegExp(`(?:^|[\\s,])${tok}(?:$|[\\s,])`, 'i');
      if (re.test(hay)) return true;
    } else {
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(hay)) return true;
    }
  }

  return false;
}

const PERSON_OR_FOUNDER_ONLY_REGEX = /^(?:from\s+the\s+desk\s+of\s+)?[A-Z][a-z]+\s+[A-Z][a-z]+(?:\s+@?[a-zA-Z0-9_]+)?(?:\s+(?:co-?founder|founder|ceo|cto|coo|vp|president)\b[,\s\w.]*)?$/i;

function isWeakTaglineOrNameOnly(quote) {
  const q = (quote || '').trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (q.length < 20 || words.length < 4) return true;
  if (PERSON_OR_FOUNDER_ONLY_REGEX.test(q) && words.length <= 10) return true;
  return false;
}

/**
 * Verifies structured evidence [{ criterion, quote }]:
 * - quote must be an exact substring of storedCleanText
 * - criterion must be non-empty
 * - rejects bare founder names or tiny taglines (< 4 words / < 20 chars)
 */
function verifyStructuredEvidence(evidenceArray, storedCleanText) {
  if (!Array.isArray(evidenceArray) || !storedCleanText) {
    return { verified: [], dropped: [] };
  }

  const verified = [];
  const dropped = [];

  for (const item of evidenceArray) {
    const criterion = typeof item?.criterion === 'string' ? item.criterion.trim() : '';
    const quote = typeof item?.quote === 'string' ? item.quote.trim() : '';
    if (!criterion || !quote) {
      dropped.push({ item, reason: 'missing_criterion_or_quote' });
      continue;
    }
    if (!storedCleanText.includes(quote)) {
      dropped.push({ item, reason: 'not_exact_substring' });
      continue;
    }
    if (isWeakTaglineOrNameOnly(quote)) {
      dropped.push({ item, reason: 'founder_name_or_tagline_only' });
      continue;
    }
    verified.push({ criterion, quote });
  }

  return { verified, dropped };
}

const COMMON_SENTENCE_STARTERS = new Set([
  'the', 'this', 'that', 'these', 'those', 'they', 'their', 'there', 'it', 'its',
  'based', 'company', 'companies', 'while', 'although', 'however', 'therefore',
  'additionally', 'furthermore', 'moreover', 'overall', 'given', 'since', 'because',
  'while', 'no', 'not', 'neither', 'both', 'despite', 'for', 'with', 'without',
  'matching', 'matches', 'evaluated', 'target', 'strong', 'partial', 'none',
  'global', 'icp', 'b2b', 'saas', 'ai', 'sdr', 'api', 'text',
]);

/**
 * Flags any proper noun or number in `reason` that does not appear in storedCleanText + pageTitle.
 */
function auditReasonGrounding(reason, storedCleanText, pageTitle = '') {
  if (!reason || typeof reason !== 'string') {
    return { flaggedProperNouns: [], flaggedNumbers: [], hasUnverifiedClaims: false };
  }

  const corpusLower = `${storedCleanText || ''} ${pageTitle || ''}`.toLowerCase();
  const flaggedNumbers = [];
  const flaggedProperNouns = [];

  const numMatches = reason.match(/\b\d+(?:[.,]\d+)?%?\b/g) || [];
  for (const num of numMatches) {
    if (!corpusLower.includes(num.toLowerCase()) && !flaggedNumbers.includes(num)) {
      flaggedNumbers.push(num);
    }
  }

  // Extract capitalized words (proper nouns) and check if present in page text/title
  const propMatches = reason.match(/\b[A-Z][a-zA-Z0-9.-]{2,}\b/g) || [];
  for (const word of propMatches) {
    const lower = word.toLowerCase().replace(/[.,]+$/, '');
    if (COMMON_SENTENCE_STARTERS.has(lower)) continue;
    if (!corpusLower.includes(lower) && !flaggedProperNouns.includes(word)) {
      flaggedProperNouns.push(word);
    }
  }

  return {
    flaggedProperNouns,
    flaggedNumbers,
    hasUnverifiedClaims: flaggedProperNouns.length > 0 || flaggedNumbers.length > 0,
  };
}

/**
 * Evaluates a single crawled domain against an ICP using Gemini + zod + exact substring verification.
 * Does NOT insert into crm_prospects.
 */
async function scoreDomainAgainstIcp({ workspaceId, businessProfile, icpProfile, page, retrievedChunks }) {
  const cfg = getCrawlerConfig();
  await checkDailyGeminiCap();

  const { system, prompt } = buildIcpScorerPrompt({
    businessProfile,
    icpProfile,
    page,
    retrievedChunks,
  });

  let validated = null;
  let modelUsed = FALLBACK_LLM_MODEL;
  let totalTokensUsed = 0;

  for (let tryNum = 1; tryNum <= 2; tryNum++) {
    const res = await callGeminiScorerOnce({
      prompt,
      system,
      maxOutputTokens: cfg.scorerMaxOutputTokens,
    });
    modelUsed = res.modelUsed;
    if (typeof res.tokensUsed === 'number') {
      totalTokensUsed += res.tokensUsed;
    }
    if (res.rawObj) {
      const check = icpScorerResponseSchema.safeParse(res.rawObj);
      if (check.success) {
        validated = check.data;
        break;
      }
    }
  }

  if (!validated) {
    await db.insert(aiRuns).values({
      workspaceId,
      agentName: 'IcpScorer',
      promptVersion: PROMPT_VERSION,
      inputData: { rootDomain: page.rootDomain, icpProfileId: icpProfile.id, businessProfileId: businessProfile.id },
      outputData: { rejected: true, reason: 'invalid_model_output' },
      model: modelUsed,
      tokensUsed: totalTokensUsed || null,
    });

    return {
      rootDomain: page.rootDomain,
      modelUsed,
      tokensUsed: totalTokensUsed || null,
      fit: 'insufficient_data',
      score: 0,
      wouldPublish: false,
      rejectionReason: 'invalid_model_output',
      verifiedEvidence: [],
      droppedEvidence: [],
      matchedCriteria: [],
      reasonAudit: { flaggedProperNouns: [], flaggedNumbers: [], hasUnverifiedClaims: false },
      locationDetected: null,
      reason: 'Model output failed JSON/zod validation after retry',
    };
  }

  const { verified: verifiedEvidence, dropped: droppedEvidence } = verifyStructuredEvidence(
    validated.evidence,
    page.cleanText
  );
  const supportedCriteria = Array.from(new Set(verifiedEvidence.map((e) => e.criterion)));
  const reasonAudit = auditReasonGrounding(validated.reason, page.cleanText, page.title);

  let wouldPublish = true;
  let rejectionReason = null;

  if (validated.fit === 'insufficient_data') {
    wouldPublish = false;
    rejectionReason = 'insufficient_data';
  } else if (validated.exclusion_triggered) {
    wouldPublish = false;
    rejectionReason = `exclusion_triggered:${validated.exclusion_triggered}`;
  } else if (validated.fit === 'none') {
    wouldPublish = false;
    rejectionReason = 'fit_none';
  } else if (validated.fit !== 'strong' || validated.score < cfg.icpThreshold) {
    wouldPublish = false;
    rejectionReason = 'below_icp_threshold';
  } else if (verifiedEvidence.length === 0 || supportedCriteria.length === 0) {
    wouldPublish = false;
    rejectionReason = 'no_verifiable_evidence';
  } else if (!page.httpStatus || page.httpStatus >= 400) {
    wouldPublish = false;
    rejectionReason = 'site_not_alive';
  } else if (!doesLocationMatchIcp(validated.location_detected, businessProfile.region, page.hqLocation)) {
    wouldPublish = false;
    rejectionReason = `location_mismatch:${page.hqLocation || validated.location_detected || 'unknown'}_vs_${businessProfile.region}`;
  }

  await db.insert(aiRuns).values({
    workspaceId,
    agentName: 'IcpScorer',
    promptVersion: PROMPT_VERSION,
    inputData: {
      rootDomain: page.rootDomain,
      icpProfileId: icpProfile.id,
      businessProfileId: businessProfile.id,
    },
    outputData: {
      fit: validated.fit,
      score: validated.score,
      wouldPublish,
      rejectionReason,
      verifiedEvidenceCount: verifiedEvidence.length,
      supportedCriteria,
      reasonHasUnverifiedClaims: reasonAudit.hasUnverifiedClaims,
    },
    model: modelUsed,
    tokensUsed: totalTokensUsed || null,
  });

  return {
    rootDomain: page.rootDomain,
    modelUsed,
    tokensUsed: totalTokensUsed || null,
    fit: validated.fit,
    score: validated.score,
    companySummary: validated.company_summary,
    matchedCriteria: supportedCriteria,
    missingCriteria: validated.missing_criteria,
    exclusionTriggered: validated.exclusion_triggered,
    locationDetected: page.hqLocation || validated.location_detected,
    industryDetected: validated.industry_detected || null,
    companySizeDetected: validated.company_size_detected || null,
    verifiedEvidence,
    droppedEvidence,
    wouldPublish,
    rejectionReason,
    reason: validated.reason,
    reasonAudit,
  };
}

module.exports = {
  scoreDomainAgainstIcp,
  verifyStructuredEvidence,
  auditReasonGrounding,
  doesLocationMatchIcp,
};
