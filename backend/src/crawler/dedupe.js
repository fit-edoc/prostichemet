const { eq } = require('drizzle-orm');
const { db } = require('../db');
const { crmProspects } = require('../db/schema');
const { extractRootDomain, DOMAIN_ALIASES } = require('./domainUtils');

const ALIAS_TO_CANONICAL = new Map();
for (const [canonical, aliases] of Object.entries(DOMAIN_ALIASES)) {
  ALIAS_TO_CANONICAL.set(canonical.toLowerCase(), canonical.toLowerCase());
  for (const a of aliases) {
    ALIAS_TO_CANONICAL.set(a.toLowerCase(), canonical.toLowerCase());
  }
}

function canonicalizeDomain(input) {
  const root = extractRootDomain(input);
  if (!root) return null;
  return ALIAS_TO_CANONICAL.get(root) || root;
}

function normalizeCompanySlug(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|limited|corp|corporation|pvt|private|co|gmbh|technologies|technology|labs|solutions|systems|studio|studios|ai|io)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

/**
 * Loads all existing domains (both crm_prospects.domain and extracted root domains from websiteLink)
 * and normalized company slugs for a workspace to prevent cross-source (gemini vs scraper) duplicates.
 */
async function getWorkspaceExistingKeys(workspaceId) {
  const rows = await db
    .select({
      id: crmProspects.id,
      domain: crmProspects.domain,
      websiteLink: crmProspects.websiteLink,
      companyName: crmProspects.companyName,
      source: crmProspects.source,
    })
    .from(crmProspects)
    .where(eq(crmProspects.workspaceId, workspaceId));

  const existingDomains = new Set();
  const scraperDomains = new Set();
  const existingCompanySlugs = new Set();

  for (const row of rows) {
    const canonDomain = canonicalizeDomain(row.domain || row.websiteLink);
    if (canonDomain) {
      existingDomains.add(canonDomain);
      if (row.source === 'scraper') {
        scraperDomains.add(canonDomain);
      }
    }
    const slug = normalizeCompanySlug(row.companyName);
    if (slug && slug.length >= 3) {
      existingCompanySlugs.add(slug);
    }
  }

  return { existingDomains, scraperDomains, existingCompanySlugs, totalExisting: rows.length };
}

/**
 * Dedupes a list of candidate domains/URLs against each other (including alias mapping)
 * and against existing workspace leads in crm_prospects.
 */
async function dedupeCandidateDomains(
  rawInputs,
  workspaceId,
  { allowRefreshScraper = false, excludeDomains = [] } = {}
) {
  const { existingDomains, scraperDomains } = await getWorkspaceExistingKeys(workspaceId);
  const excludedSet = new Set(
    (excludeDomains || []).map((d) => canonicalizeDomain(d)).filter(Boolean)
  );
  const seenBatch = new Set();
  const accepted = [];
  const skipped = [];

  for (const raw of rawInputs) {
    const canon = canonicalizeDomain(raw);
    if (!canon) {
      skipped.push({ input: raw, rootDomain: null, reason: 'invalid_domain' });
      continue;
    }
    if (excludedSet.has(canon)) {
      skipped.push({ input: raw, rootDomain: canon, reason: 'self_or_excluded_domain' });
      continue;
    }
    if (seenBatch.has(canon)) {
      skipped.push({ input: raw, rootDomain: canon, reason: 'duplicate_in_seed_batch' });
      continue;
    }
    seenBatch.add(canon);

    if (existingDomains.has(canon)) {
      if (allowRefreshScraper && scraperDomains.has(canon)) {
        accepted.push(canon);
      } else {
        skipped.push({ input: raw, rootDomain: canon, reason: 'duplicate_in_workspace' });
      }
      continue;
    }
    accepted.push(canon);
  }

  return { accepted, skipped };
}

function isDuplicateLeadCandidate({ domain, companyName }, existingKeys, { allowRefreshScraper = false } = {}) {
  const canon = canonicalizeDomain(domain);
  if (canon && existingKeys.existingDomains.has(canon)) {
    if (!(allowRefreshScraper && existingKeys.scraperDomains.has(canon))) {
      return { duplicate: true, reason: `duplicate_domain_in_workspace:${canon}` };
    }
  }
  const slug = normalizeCompanySlug(companyName);
  if (slug && slug.length >= 4 && existingKeys.existingCompanySlugs.has(slug)) {
    if (!(allowRefreshScraper && canon && existingKeys.scraperDomains.has(canon))) {
      return { duplicate: true, reason: `duplicate_company_name_in_workspace:${slug}` };
    }
  }
  return { duplicate: false, reason: null };
}

module.exports = {
  canonicalizeDomain,
  normalizeCompanySlug,
  getWorkspaceExistingKeys,
  dedupeCandidateDomains,
  isDuplicateLeadCandidate,
};
