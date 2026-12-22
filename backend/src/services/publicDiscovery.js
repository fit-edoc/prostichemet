const prospects = require('./publicProspects.json');
const { extractRootDomain } = require('../crawler/domainUtils');

const industryTerms = {
  Logistics: ['logistics', 'freight', 'warehousing', '3PL'],
  Manufacturing: ['manufacturing', 'contract manufacturing'],
  Software: ['software', 'SaaS', 'software as a service'],
  Fintech: ['fintech', 'financial technology', 'payment gateway', 'payment processing'],
  Ecommerce: ['ecommerce', 'e-commerce', 'online retail', 'online marketplace'],
  Healthcare: ['healthcare', 'health care', 'healthtech', 'digital health'],
};

function publicIndustryPattern(industry) {
  const terms = industryTerms[industry] || [industry];
  const alternatives = terms.map((term) => term.replace(/[^a-z0-9 ]/gi, '\\$&').replace(/ +/g, '\\s+'));
  return new RegExp('\\b(?:' + alternatives.join('|') + ')\\b', 'i');
}

function usesPublicDiscovery(env = process.env) {
  return !['gemini', 'openai'].includes(env.LEAD_DISCOVERY_PROVIDER?.trim().toLowerCase());
}

function discoverPublicProspects(segments, excludedDomains) {
  const excluded = new Set(excludedDomains);
  const data = [];
  for (const prospect of prospects) {
    const pattern = publicIndustryPattern(prospect.industry);
    const segment = segments.findIndex(({ industry: label, legacyIndustries }) =>
      (legacyIndustries?.length ? legacyIndustries : [label]).some((target) => pattern.test(target)));
    const domain = extractRootDomain(prospect.websiteLink);
    if (segment === -1 || !domain || excluded.has(domain)) continue;
    excluded.add(domain);
    data.push({ ...prospect, segment });
  }
  return { data, provider: 'public', sources: data.map(({ sourceUrl }) => ({ url: sourceUrl })) };
}

module.exports = { discoverPublicProspects, usesPublicDiscovery, publicIndustryPattern };
