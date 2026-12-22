const { eq, and, sql } = require('drizzle-orm');
const pLimit = require('p-limit');
const { z } = require('zod');
const { discoverLeads } = require('./leadDiscovery');
const { discoverPublicProspects, usesPublicDiscovery, publicIndustryPattern } = require('./publicDiscovery');
const rag = require('./ragService');
const llm = require('./llm');
const { cached } = require('./llmCache');
const { runUsage, isQuotaError } = require('./llmBudget');
const { discoveryContext, buildDiscoveryRequest, segmentKey } = require('./researchSegments');
const { db } = require('../db');
const { crmProspects, aiRuns } = require('../db/schema');
const { crawlAndExtractDomain } = require('../crawler/crawler');
const { extractRootDomain, isBlockedDomain } = require('../crawler/domainUtils');

const candidateSchema = z.object({
  companyName: z.string().trim().min(2).max(200),
  websiteLink: z.url().max(2048),
  segment: z.number().int().min(0).max(1).optional(),
  industry: z.string().trim().min(2).max(100),
  industryQuote: z.string().trim().min(12).max(500).optional(),
  sourceUrl: z.url().optional(),
  contactName: z.string().trim().min(3).max(120).nullish(),
  contactTitle: z.string().trim().min(2).max(120).nullish(),
  roleQuote: z.string().trim().min(12).max(500).nullish(),
  contactEmail: z.email().max(254).nullish(),
  contactQuote: z.string().trim().min(12).max(500).nullish(),
});

function words(value = '') {
  return value.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function containsWords(text, phrase) {
  return Boolean(phrase && (' ' + words(text) + ' ').includes(' ' + words(phrase) + ' '));
}

function sameCompany(left, right) {
  const normalize = (name) => words(name)
    .replace(/(?: (?:inc|incorporated|llc|ltd|limited|corp|corporation|pvt|private))+$/, '')
    .replace(/ /g, '');
  return normalize(left) === normalize(right);
}

function normalizeQuote(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\u201c\u201d\u2018\u2019"'`]/g, '').replace(/\s+/g, ' ').trim();
}

function territoryMatches(location, region) {
  return region.split(/[;/]|\s+&\s+/).some((value) => {
    const target = words(value);
    const address = words(location || '');
    if (['global', 'worldwide'].includes(target)) return true;
    if (['india', 'in'].includes(target)) return /(?:^| )india(?: |$)|(?:^| )in$/.test(address);
    if (['us', 'usa', 'united states', 'united states of america', 'u s', 'u s a'].includes(target)) {
      return /(?:^| )(?:us|usa|united states(?: of america)?|u s|u s a)$/.test(address);
    }
    return containsWords(location || '', value.trim());
  });
}

async function scoreLead(page, segment, profileVector) {
  const text = page.sections.map((section) => section.cleanText).join(' ');
  const keywords = [...new Set([...(segment.stack || []), ...(segment.triggers || [])])];
  const hits = keywords.filter((keyword) => containsWords(text, keyword));
  const homepage = page.sections.find(({ url }) => url === page.url) ?? page.sections[0];
  const vector = await llm.embed(homepage?.cleanText || '');
  const similarity = Math.max(0, Math.min(1, rag.cosineSimilarity(vector, profileVector)));
  const keywordPoints = keywords.length ? Math.round(25 * hits.length / keywords.length) : 0;
  const similarityPoints = Math.round(25 * similarity);
  const regionPoints = page.hqLocation && territoryMatches(page.hqLocation, segment.region) ? 20 : 0;
  return {
    fitScore: 30 + regionPoints + keywordPoints + similarityPoints,
    fitReasons: [
      'Industry matched (+30)',
      ...(regionPoints ? ['Region matched (+20)'] : []),
      ...(hits.length ? [`Keywords: ${hits.join(', ')} (+${keywordPoints})`] : []),
      `Homepage similarity: ${Math.round(similarity * 100)}% (+${similarityPoints})`,
    ],
    segmentKey: segmentKey(segment),
  };
}

function qualify(candidate, page, region, icp, publicSource) {
  if (!page || !page.companyName || page.companyName === page.rootDomain ||
      !sameCompany(page.companyName, candidate.companyName)) return 'company_unconfirmed';

  if (!territoryMatches(page.hqLocation, region)) return 'territory_unconfirmed';

  const findQuote = (quote) => {
    const normalized = quote && normalizeQuote(quote);
    return normalized && page.sections.find((section) => normalizeQuote(section.cleanText).includes(normalized));
  };
  let industryQuote = candidate.industryQuote;
  const publicPattern = publicSource && publicIndustryPattern(candidate.industry);
  if (publicPattern) {
    industryQuote = page.sections.flatMap(({ cleanText }) => cleanText.split(/\n+|(?<=[.!?])\s+/))
      .flatMap((line) => {
        const match = publicPattern.exec(line);
        if (!match) return [];
        return [line.slice(Math.max(0, match.index - 50), match.index + match[0].length + 70).trim()];
      }).find((quote) => quote.length >= 12);
  }
  const industrySource = findQuote(industryQuote);
  const industries = icp.targetIndustries || [];
  const industryMatches = industries.some((item) => publicSource
    ? publicPattern.test(item)
    : words(item) === words(candidate.industry));
  if (!industrySource || !(publicPattern ? publicPattern.test(industryQuote) : containsWords(industryQuote, candidate.industry)) ||
      (industries.length && !industryMatches)) return 'industry_unconfirmed';

  const roleSource = findQuote(candidate.roleQuote);
  const roles = icp.targetRoles || [];
  const roleConfirmed = Boolean(roleSource && containsWords(candidate.roleQuote, candidate.contactName) &&
    containsWords(candidate.roleQuote, candidate.contactTitle) &&
    (!roles.length || roles.some((role) => words(role) === words(candidate.contactTitle))));
  const contactSource = findQuote(candidate.contactQuote);
  const address = roleConfirmed && contactSource &&
    containsWords(candidate.contactQuote, candidate.contactName) &&
    candidate.contactQuote.toLowerCase().includes(candidate.contactEmail?.toLowerCase() || '\0') &&
    page.emails.find(({ email, page_url, classification }) =>
      email.toLowerCase() === candidate.contactEmail.toLowerCase() && page_url === contactSource.url &&
      classification === 'personal');
  const signals = page.signals.filter((signal) => signal.source_url && signal.text);

  return {
    companyName: page.companyName,
    websiteLink: page.url,
    domain: page.rootDomain,
    location: page.hqLocation,
    industry: candidate.industry,
    contactName: roleConfirmed ? candidate.contactName : null,
    contactTitle: roleConfirmed ? candidate.contactTitle : null,
    contactEmail: address ? address.email : null,
    emailVerified: null,
    crawledAt: page.crawledAt,
    contentHash: page.contentHash,
    signals: signals.map(({ text }) => text),
    signalDetails: signals,
    evidence: {
      ...(publicSource ? { discovery: { url: candidate.sourceUrl } } : {}),
      company: { url: page.url, name: page.companyName },
      territory: page.hqLocation ? { url: page.locationSourceUrl, location: page.hqLocation } : null,
      industry: { url: industrySource.url, quote: industryQuote },
      role: roleConfirmed ? { url: roleSource.url, quote: candidate.roleQuote } : null,
      contact: address ? {
        url: contactSource.url, quote: candidate.contactQuote, domainHasMx: address.domain_has_mx,
      } : null,
      verification: { mailbox: address ? 'pending' : 'unavailable' },
    },
  };
}

async function publish(workspaceId, icpProfileId, candidates) {
  if (!candidates.length) return [];
  return db.transaction(async (tx) => {
    // Serialize publishing within a workspace, including installs without the optional crawler index.
    await tx.execute(sql`select pg_advisory_xact_lock(738241, ${workspaceId}::int)`);
    const leads = [];
    for (const values of candidates) {
      const [existing] = await tx.select().from(crmProspects)
        .where(and(eq(crmProspects.workspaceId, workspaceId), eq(crmProspects.domain, values.domain)))
        .limit(1);
      if (existing && existing.icpProfileId !== icpProfileId) continue;
      const [lead] = existing
        ? await tx.update(crmProspects).set({ ...values, updatedAt: new Date() })
          .where(eq(crmProspects.id, existing.id)).returning()
        : await tx.insert(crmProspects).values({ ...values, workspaceId, icpProfileId }).returning();
      leads.push(lead);
    }
    return leads;
  });
}

function createResearchAgent({
  discover = discoverLeads,
  publicDiscovery = discover === discoverLeads && usesPublicDiscovery(),
  loadSegments = discover === discoverLeads ? discoveryContext : (_workspaceId, icp, profile) => discoveryContext(null, icp, profile),
  cache = discover === discoverLeads ? cached : async (_input, _ttl, load) => ({ value: await load(), cacheHit: false }),
  crawl = crawlAndExtractDomain,
  save = publish,
  log = (values) => db.insert(aiRuns).values(values),
} = {}) {
  return {
    async conductResearch({ workspaceId, icpProfile, businessProfile, leadCount = 5 }) {
      const region = businessProfile.region?.trim() || 'Global';
      const metrics = { requests_used: 0, input_tokens: 0, output_tokens: 0 };
      return runUsage.run(metrics, async () => {
        const counts = { proposed: 0, crawlAttempted: 0, crawled: 0, passed: 0, selectedForSave: 0, saved: 0 };
        const research = {
          status: 'failed', provider: null, candidates: 0, qualifiedCompanies: 0,
          mailboxVerified: 0, counts, rejected: {}, cache_hit: false, segments: [],
        };
        let stage = 'segments';
        let result;
        try {
          const { segments: rankedSegments, exclusions } = await loadSegments(workspaceId, icpProfile, businessProfile);
          const segments = rankedSegments.slice(0, 2);
          const self = extractRootDomain(businessProfile.websiteUrl);
          const known = new Set(exclusions);
          const skip = [...new Set([...(self ? [self] : []), ...exclusions.slice(0, 30).sort()])];
          const budget = 12;
          research.segments = segments.map((segment) => ({
            key: segmentKey(segment), name: segment.name, proposed: 0, crawled: 0, passed: 0, saved: 0, rejected: {},
          }));
          stage = 'discovery';
          if (publicDiscovery) {
            result = discoverPublicProspects(segments, skip);
          } else {
            const request = buildDiscoveryRequest(segments, skip);
            const cachedResult = await cache(['discovery-v1', workspaceId, skip, request], 86400000, () => discover(request));
            result = cachedResult.value;
            research.cache_hit = cachedResult.cacheHit;
          }
          research.provider = result?.provider || (result ? 'gemini' : null);
          if (!Array.isArray(result?.data)) {
            throw Object.assign(new Error('The provider returned an invalid lead discovery response'), {
              code: 'RESEARCH_RESPONSE_INVALID', statusCode: 502,
            });
          }

          counts.proposed = result.data.length;
          research.candidates = counts.proposed;
          const rejected = research.rejected;
          if (counts.proposed > budget) rejected.discovery_budget_exceeded = counts.proposed - budget;
          stage = 'candidate_screening';
          const unique = new Map();
          const reject = (reason, index) => {
            rejected[reason] = (rejected[reason] || 0) + 1;
            const segment = research.segments[index];
            if (segment) segment.rejected[reason] = (segment.rejected[reason] || 0) + 1;
          };
          for (const entry of result.data.slice(0, budget)) {
            const index = entry?.segment ?? 0;
            const segmentCounts = research.segments[index];
            if (segmentCounts) segmentCounts.proposed++;
            const parsed = candidateSchema.safeParse(entry);
            if (!parsed.success || !segmentCounts || (publicDiscovery ? !parsed.data.sourceUrl : !parsed.data.industryQuote)) {
              reject('invalid_candidate', index);
              continue;
            }
            const url = new URL(parsed.data.websiteLink);
            const domain = extractRootDomain(url.href);
            if (isBlockedDomain(domain) || !['http:', 'https:'].includes(url.protocol) ||
                url.username || url.password || url.port) {
              reject('invalid_domain', index);
              continue;
            }
            if (domain === self || known.has(domain)) {
              reject(domain === self ? 'self_domain' : 'known_domain', index);
              continue;
            }
            if (unique.has(domain)) {
              reject('duplicate_domain', index);
              continue;
            }
            unique.set(domain, { ...parsed.data, segment: index });
          }

          stage = 'crawl_and_qualify';
          const limit = pLimit(4);
          const profileVector = await llm.embed([businessProfile.industry, businessProfile.valueProposition,
            businessProfile.productDescription, businessProfile.targetAudience].filter(Boolean).join(' '));
          const deadline = AbortSignal.timeout(25_000);
          const vetted = await Promise.allSettled([...unique.entries()].map(([domain, candidate]) => limit(async () => {
            const index = candidate.segment;
            const segment = segments[index];
            const segmentCounts = research.segments[index];
            if (deadline.aborted) return reject('crawl_budget_exceeded', index);
            counts.crawlAttempted++;
            const crawled = await crawl(candidate.websiteLink, { signal: deadline });
            if (!crawled.page || crawled.page.rootDomain !== domain) return reject('crawl_unavailable', index);
            counts.crawled++;
            segmentCounts.crawled++;
            if (!territoryMatches(crawled.page.hqLocation, region)) return reject('territory_unconfirmed', index);
            const qualification = qualify(candidate, crawled.page, segment.region, {
              ...icpProfile, targetIndustries: segment.legacyIndustries?.length ? segment.legacyIndustries : [segment.industry],
            }, publicDiscovery);
            if (typeof qualification === 'string') return reject(qualification, index);
            const fit = await scoreLead(crawled.page, segment, profileVector);
            counts.passed++;
            segmentCounts.passed++;
            research.qualifiedCompanies = counts.passed;
            return { ...qualification, ...fit, score: fit.fitScore, source: result.provider || 'gemini' };
          })));
          const qualified = [];
          for (const outcome of vetted) {
            if (outcome.status === 'rejected') throw outcome.reason;
            if (outcome.value) qualified.push(outcome.value);
          }

          qualified.sort((a, b) => b.fitScore - a.fitScore);
          counts.selectedForSave = Math.min(counts.passed, leadCount);
          stage = 'crm_save';
          const leads = await save(workspaceId, icpProfile.id, qualified.slice(0, leadCount));
          counts.saved = leads.length;
          const savedDomains = new Set(leads.map(({ domain }) => domain));
          for (const lead of qualified.slice(0, leadCount)) {
            const index = segments.findIndex((segment) => segmentKey(segment) === lead.segmentKey);
            if (savedDomains.has(lead.domain)) research.segments[index].saved++;
            else reject('already_assigned', index);
          }
          research.status = counts.saved === leadCount ? 'complete' : counts.saved ? 'partial' : 'empty';
          return { leads, research };
        } catch (error) {
          if (isQuotaError(error)) research.status = 'quota_exhausted';
          research.failedStage = stage;
          research.code = error.code || 'RESEARCH_FAILED';
          error.research = research;
          throw error;
        } finally {
          Object.assign(research, metrics);
          try {
            await log({
              workspaceId, agentName: 'Research Agent', promptVersion: 'v4-budget-segments',
              inputData: { icpId: icpProfile.id, region, leadCount },
              outputData: { ...research, groundingSources: result?.sources, saved: counts.saved },
              model: result?.model ?? null,
            });
          } catch (error) {
            console.warn('Research run logging failed:', error.message);
          }
        }
      });
    },
  };
}

module.exports = createResearchAgent();
module.exports.createResearchAgent = createResearchAgent;
