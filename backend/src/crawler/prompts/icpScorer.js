const { z } = require('zod');

const PROMPT_VERSION = 'icp-scorer-v1.5';

const evidenceItemSchema = z.object({
  criterion: z.string().min(1),
  quote: z.string().min(1),
});

const icpScorerResponseSchema = z.object({
  company_summary: z.string(),
  fit: z.enum(['strong', 'partial', 'none', 'insufficient_data']),
  score: z.number().min(0).max(1),
  matched_criteria: z.array(z.string()),
  missing_criteria: z.array(z.string()),
  exclusion_triggered: z.string().nullable(),
  location_detected: z.string().nullable(),
  industry_detected: z.string().nullable().optional().default(null),
  company_size_detected: z.string().nullable().optional().default(null),
  evidence: z.array(evidenceItemSchema),
  reason: z.string(),
});

function buildIcpScorerPrompt({ businessProfile, icpProfile, page, retrievedChunks }) {
  const system =
    'You are a B2B lead qualification analyst. Decide whether a company is a qualified BUYER/CUSTOMER matching the ICP using ONLY the website text provided (do not confuse whether the prospect sells the same product as the seller—evaluate whether they are a target customer in the ICP industries/geography who would buy the seller solution). Do not use outside knowledge. Never invent or infer emails, phone numbers, names, or facts not present in the text. If the text is too thin, return insufficient_data.';

  const targetIndustries = Array.isArray(icpProfile?.targetIndustries)
    ? icpProfile.targetIndustries.join(', ')
    : businessProfile?.industry || '';
  const targetRoles = Array.isArray(icpProfile?.targetRoles)
    ? icpProfile.targetRoles.join(', ')
    : businessProfile?.targetAudience || '';
  const companySize = Array.isArray(icpProfile?.companySize)
    ? icpProfile.companySize.join(', ')
    : businessProfile?.typicalCustomer || '';
  const painPoints = Array.isArray(icpProfile?.painPoints)
    ? icpProfile.painPoints.join('; ')
    : '';
  const geo = businessProfile?.region || 'Global';
  const icpSignalText = `${targetIndustries} ${businessProfile?.industry || ''} ${businessProfile?.targetAudience || ''} ${businessProfile?.typicalCustomer || ''}`.toLowerCase();
  const defaultExclusions = [];
  if (!/\bagenc(y|ies)\b/.test(icpSignalText)) defaultExclusions.push('agencies');
  if (!/\b(director(y|ies)|listing)\b/.test(icpSignalText)) defaultExclusions.push('directories');
  if (!/\b(job\s*portal|job\s*board|recruiting\s*portal)\b/.test(icpSignalText)) defaultExclusions.push('job portals');
  if (!/\b(d2c|b2c|retail|e-?commerce|storefront|consumer|shop)\b/.test(icpSignalText)) defaultExclusions.push('B2C shops');

  const explicitExclusions =
    icpProfile?.criteria && typeof icpProfile.criteria.exclusions === 'string'
      ? icpProfile.criteria.exclusions.trim()
      : '';
  const exclusions = explicitExclusions || defaultExclusions.join(', ') || 'none specified';

  const chunkText = (retrievedChunks || [])
    .map((c) => c.chunkText.replace(/^\[[A-Z]+\]\s*/, ''))
    .join('\n\n---\n\n');

  const prompt = `Evaluate whether COMPANY is a strong target BUYER matching the ICP below.
ICP:
- target_industries: ${targetIndustries}
- target_roles: ${targetRoles}
- company_size: ${companySize}
- pain_points: ${painPoints}
- geography: ${geo}
- exclusions: ${exclusions}
Seller context: ${businessProfile?.companyName || ''}, ${businessProfile?.valueProposition || ''}.
COMPANY: domain ${page.rootDomain}, name ${page.companyName || page.title || ''}, detected_hq ${page.hqLocation || 'Not listed'}, crawled_at ${page.crawledAt ? new Date(page.crawledAt).toISOString() : ''}.
TEXT: """${chunkText}"""
Return ONLY valid JSON:
{"company_summary":"","fit":"strong|partial|none|insufficient_data","score":0.0,"matched_criteria":[],"missing_criteria":[],"exclusion_triggered":null,"location_detected":null,"industry_detected":null,"company_size_detected":null,"evidence":[{"criterion":"target_industries|target_roles|company_size|pain_points|geography","quote":"exact verbatim substring copied from TEXT"}],"reason":""}
Rules:
- score 0-1 (strong >= 0.75, partial 0.4-0.74, none < 0.4); be calibrated across 0.0-1.0 (only score >= 0.85 when multiple ICP criteria are clearly supported by concrete evidence in TEXT).
${exclusions !== 'none specified' ? `- If COMPANY is an excluded business type (${exclusions}) => fit "none" with exclusion_triggered set.\n` : ''}- If COMPANY industry does not match target_industries OR geography is non-Global and COMPANY location (detected_hq / TEXT) does not clearly match that geography => fit "none" with score < 0.4. If geography is non-Global and COMPANY location is unknown => do NOT mark "strong".
- Set location_detected, industry_detected, and company_size_detected ONLY if directly evidenced in detected_hq or TEXT (otherwise null).
- Every item in evidence MUST be {"criterion": "<named ICP criterion>", "quote": "<exact verbatim substring from TEXT>"} where the quote actually proves that criterion. A marketing slogan/tagline or a founder/customer name alone does NOT count unless it demonstrates the criterion.
- In "reason", state ONLY facts that appear directly in TEXT or in your returned evidence quotes. Do NOT mention outside numbers, outside company sizes, or proper nouns not present in TEXT.
- No exact supporting snippet => "insufficient_data" with score 0. Output no contact details.`;

  return { system, prompt, chunkText };
}

module.exports = {
  PROMPT_VERSION,
  icpScorerResponseSchema,
  buildIcpScorerPrompt,
};
