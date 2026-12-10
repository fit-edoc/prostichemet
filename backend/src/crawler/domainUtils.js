const { parse } = require('tldts');

const BLOCKED_ROOT_DOMAINS = new Set([
  'linkedin.com',
  'google.com',
  'bing.com',
  'duckduckgo.com',
  'yahoo.com',
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'tiktok.com',
  'reddit.com',
  'pinterest.com',
  'indeed.com',
  'glassdoor.com',
  'yelp.com',
  'crunchbase.com',
  'g2.com',
  'capterra.com',
  'clutch.co',
  'yellowpages.com',
  'wikipedia.org',
  'github.com',
]);

const PARKED_TEXT_PATTERNS = [
  /this domain (?:is )?(?:for sale|may be for sale|has expired)/i,
  /buy this domain/i,
  /domain is parked/i,
  /parked free,?\s*courtesy of/i,
  /sedoparking/i,
  /hugedomains\.com/i,
  /godaddy\.com\/domainsearch/i,
  /make an offer on this domain/i,
  /related searches\s+sponsored listings/i,
];

const PARKED_HOST_PATTERNS = [
  /sedoparking\./i,
  /parkingcrew\./i,
  /bodis\./i,
  /hugedomains\.com/i,
  /dan\.com/i,
  /afternic\.com/i,
];

/**
 * Extracts eTLD+1 root domain using tldts (e.g. "app.sub.acme.co.uk" -> "acme.co.uk").
 */
function extractRootDomain(input) {
  if (!input || typeof input !== 'string') return null;
  let candidate = input.trim();
  if (!candidate) return null;

  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const urlObj = new URL(candidate);
    const parsed = parse(urlObj.hostname);
    if (!parsed.domain || !parsed.isIcann) {
      return null;
    }
    return parsed.domain.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Normalizes a domain or URL into an HTTPS origin URL.
 */
function normalizeStartUrl(input) {
  const rootDomain = extractRootDomain(input);
  if (!rootDomain) return null;

  let raw = input.trim();
  if (!/^https?:\/\//i.test(raw)) {
    raw = `https://${raw}`;
  }
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return `https://${rootDomain}`;
  }
}

function isBlockedDomain(rootDomain) {
  if (!rootDomain) return true;
  return BLOCKED_ROOT_DOMAINS.has(rootDomain.toLowerCase());
}

/**
 * Checks whether a crawled page looks parked or redirected to a different root domain.
 */
function detectParkedOrRedirect({ requestedRootDomain, finalUrl, title, cleanText }) {
  const finalRoot = extractRootDomain(finalUrl);
  if (finalRoot && requestedRootDomain && finalRoot !== requestedRootDomain) {
    return { skip: true, reason: `redirected_to_external_domain:${finalRoot}` };
  }

  if (finalUrl && PARKED_HOST_PATTERNS.some((re) => re.test(finalUrl))) {
    return { skip: true, reason: 'parked_domain_host' };
  }

  const combined = `${title || ''}\n${(cleanText || '').slice(0, 2000)}`;
  if (PARKED_TEXT_PATTERNS.some((re) => re.test(combined))) {
    return { skip: true, reason: 'parked_domain_content' };
  }

  return { skip: false, reason: null };
}

const DOMAIN_ALIASES = {
  'clerk.com': ['clerk.dev'],
  'dub.co': ['dub.sh'],
  'cal.com': ['cal.ai'],
  'linear.app': ['linear.dev'],
};

const FREEMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'zoho.com',
]);

function getEmailDomainRelation(emailDomainPart, targetRootDomain) {
  const host = (emailDomainPart || '').toLowerCase().trim();
  const emailRoot = extractRootDomain(host) || host;

  if (FREEMAIL_DOMAINS.has(emailRoot) || FREEMAIL_DOMAINS.has(host)) {
    return { accepted: true, relatedDomain: false, isFreemail: true, emailRoot };
  }

  if (emailRoot === targetRootDomain) {
    return { accepted: true, relatedDomain: false, isFreemail: false, emailRoot };
  }

  const aliases = DOMAIN_ALIASES[targetRootDomain] || [];
  if (aliases.includes(emailRoot) || aliases.includes(host)) {
    return { accepted: true, relatedDomain: true, isFreemail: false, emailRoot };
  }

  return { accepted: false, relatedDomain: false, isFreemail: false, emailRoot };
}

module.exports = {
  extractRootDomain,
  normalizeStartUrl,
  isBlockedDomain,
  detectParkedOrRedirect,
  DOMAIN_ALIASES,
  FREEMAIL_DOMAINS,
  getEmailDomainRelation,
};
