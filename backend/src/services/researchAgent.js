const { eq, and, sql } = require('drizzle-orm');
const pLimit = require('p-limit');
const { z } = require('zod');
const { discoverLeads } = require('./leadDiscovery');
const rag = require('./ragService');
const { db } = require('../db');
const { crmProspects, aiRuns } = require('../db/schema');
const { crawlAndExtractDomain } = require('../crawler/crawler');
const { extractRootDomain, isBlockedDomain } = require('../crawler/domainUtils');

const candidateSchema = z.object({
  companyName: z.string().trim().min(2).max(200),
  websiteLink: z.url().max(2048),
  industry: z.string().trim().min(2).max(100),
  industryQuote: z.string().trim().min(12).max(500),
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
  return words(left).replace(/ (inc|llc|ltd|limited|corp|pvt ltd)$/, '') ===
    words(right).replace(/ (inc|llc|ltd|limited|corp|pvt ltd)$/, '');
}

function qualify(candidate, page, region, icp) {
  if (!page || !page.companyName || page.companyName === page.rootDomain ||
      !sameCompany(page.companyName, candidate.companyName)) return 'company_unconfirmed';

  const territories = region.split(/[;/]|\s+&\s+/).map((part) => part.trim()).filter(Boolean);
  if (!territories.some((territory) => /^(global|worldwide)$/i.test(territory)) &&
      (!page.hqLocation || !territories.some((territory) => containsWords(page.hqLocation, territory)))) {
    return 'territory_unconfirmed';
  }

  const findQuote = (quote) => quote && page.sections.find((section) =>
    section.cleanText.replace(/\s+/g, ' ').includes(quote.replace(/\s+/g, ' ')));
  const industrySource = findQuote(candidate.industryQuote);
  const industries = icp.targetIndustries || [];
  if (!industrySource || !containsWords(candidate.industryQuote, candidate.industry) ||
      (industries.length && !industries.some((item) => words(item) === words(candidate.industry)))) {
    return 'industry_unconfirmed';
  }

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
      company: { url: page.url, name: page.companyName },
      territory: page.hqLocation ? { url: page.locationSourceUrl, location: page.hqLocation } : null,
      industry: { url: industrySource.url, quote: candidate.industryQuote },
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
  retrieve = (...args) => rag.retrieveContext(...args),
  crawl = crawlAndExtractDomain,
  save = publish,
  log = (values) => db.insert(aiRuns).values(values),
} = {}) {
  return {
    async conductResearch({ workspaceId, icpProfile, businessProfile, leadCount = 5 }) {
      const region = businessProfile.region?.trim() || 'Global';
      const counts = { proposed: 0, crawlAttempted: 0, crawled: 0, passed: 0, selectedForSave: 0, saved: 0 };
      const research = {
        status: 'failed', provider: null, candidates: 0, qualifiedCompanies: 0,
        mailboxVerified: 0, counts, rejected: {},
      };
      let stage = 'rag_context';
      let result;
      try {
        const context = await retrieve(
          [icpProfile.title, region, businessProfile.industry].join(' '), workspaceId, 4);
        const budget = Math.min(40, leadCount * 2);
        stage = 'discovery';
        result = await discover({
          system: 'Discover companies using live web search. Return a JSON array. Never invent a company, URL, quote, person, or email. Skip unsupported companies. Use null for unknown contact fields.',
          prompt: `Find up to ${budget} companies in ${region} matching this ICP:
${JSON.stringify({ industries: icpProfile.targetIndustries, roles: icpProfile.targetRoles, sizes: icpProfile.companySize, offer: businessProfile.valueProposition })}
Context: ${context.map(({ content }) => content.slice(0, 1200)).join('\n')}
Return companyName, websiteLink (official homepage), industry (use an exact ICP industry label),
industryQuote (verbatim text from the official website containing that industry), contactName,
contactTitle, roleQuote (verbatim first-party text containing both name and title), contactEmail,
and contactQuote (verbatim first-party text that ties the exact email to the named person).
Use [] if there are no supported candidates.`,
        });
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
        const reject = (reason) => { rejected[reason] = (rejected[reason] || 0) + 1; };
        for (const entry of result.data.slice(0, budget)) {
          const parsed = candidateSchema.safeParse(entry);
          if (!parsed.success) {
            reject('invalid_candidate');
            continue;
          }
          const url = new URL(parsed.data.websiteLink);
          const domain = extractRootDomain(url.href);
          if (isBlockedDomain(domain) || !['http:', 'https:'].includes(url.protocol) ||
              url.username || url.password || url.port) {
            reject('invalid_domain');
            continue;
          }
          if (unique.has(domain)) {
            reject('duplicate_domain');
            continue;
          }
          unique.set(domain, parsed.data);
        }

        stage = 'crawl_and_qualify';
        const limit = pLimit(4);
        const deadline = AbortSignal.timeout(25_000);
        const vetted = await Promise.allSettled([...unique.entries()].map(([domain, candidate]) => limit(async () => {
          if (deadline.aborted) return 'crawl_budget_exceeded';
          counts.crawlAttempted++;
          const crawled = await crawl(candidate.websiteLink, { signal: deadline });
          if (!crawled.page || crawled.page.rootDomain !== domain) return 'crawl_unavailable';
          counts.crawled++;
          const qualification = qualify(candidate, crawled.page, region, icpProfile);
          if (typeof qualification !== 'string') {
            counts.passed++;
            research.qualifiedCompanies = counts.passed;
          }
          return qualification;
        })));
        const qualified = [];
        for (const outcome of vetted) {
          if (outcome.status === 'rejected') throw outcome.reason;
          const item = outcome.value;
          if (typeof item === 'string') reject(item);
          else qualified.push({ ...item, source: result.provider || 'gemini' });
        }

        counts.selectedForSave = Math.min(counts.passed, leadCount);
        stage = 'crm_save';
        const leads = await save(workspaceId, icpProfile.id, qualified.slice(0, leadCount));
        counts.saved = leads.length;
        if (counts.saved < counts.selectedForSave) {
          rejected.already_assigned = counts.selectedForSave - counts.saved;
        }
        research.status = counts.saved === leadCount ? 'complete' : counts.saved ? 'partial' : 'empty';
        return { leads, research };
      } catch (error) {
        research.failedStage = stage;
        research.code = error.code || 'RESEARCH_FAILED';
        error.research = research;
        throw error;
      } finally {
        try {
          await log({
            workspaceId, agentName: 'Research Agent', promptVersion: 'v3-crawl-evidence',
            inputData: { icpId: icpProfile.id, region, leadCount },
            outputData: { ...research, groundingSources: result?.sources, saved: counts.saved },
            model: result?.model ?? null,
          });
        } catch (error) {
          console.warn('Research run logging failed:', error.message);
        }
      }
    },
  };
}

module.exports = createResearchAgent();
module.exports.createResearchAgent = createResearchAgent;
