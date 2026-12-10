const robotsParser = require('robots-parser');
const { getCrawlerConfig } = require('./config');
const { extractRootDomain, isBlockedDomain } = require('./domainUtils');

const robotsCache = new Map();
const publicRobotsCache = new Map();

/**
 * Fetches and caches robots.txt for a given origin (protocol + host).
 */
async function fetchRobotsForOrigin(origin, userAgent, publicFetch, signal) {
  const cache = publicFetch ? publicRobotsCache : robotsCache;
  const cacheKey = origin + ' ' + userAgent;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  const robotsUrl = `${origin}/robots.txt`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = publicFetch
      ? await publicFetch(robotsUrl, {
        rootDomain: extractRootDomain(origin), userAgent, maxBytes: 512_000,
        signal: AbortSignal.any([signal, controller.signal]),
      })
      : await fetch(robotsUrl, {
      method: 'GET',
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/plain,*/*;q=0.8',
      },
      signal: controller.signal,
    });

    if ((publicFetch && res.status !== 200 && res.status !== 404 && res.status !== 410) || res.status === 401 || res.status === 403 || res.status === 429) {
      const deniedEntry = { parser: null, disallowAll: true, crawlDelayMs: 0 };
      cache.set(cacheKey, deniedEntry);
      return deniedEntry;
    }

    if (publicFetch ? res.status !== 200 : !res.ok) {
      // 404 / 5xx on robots.txt -> no restrictions published
      const openEntry = { parser: null, disallowAll: false, crawlDelayMs: 0 };
      cache.set(cacheKey, openEntry);
      return openEntry;
    }

    const body = publicFetch ? res.text : await res.text();
    const parser = robotsParser(robotsUrl, body);
    const rawDelay = parser.getCrawlDelay(userAgent) ?? parser.getCrawlDelay('*') ?? 0;
    const crawlDelayMs = Math.min(10000, Math.max(0, Number(rawDelay) * 1000 || 0));

    const entry = { parser, disallowAll: false, crawlDelayMs };
    cache.set(cacheKey, entry);
    return entry;
  } catch {
    if (publicFetch) return { parser: null, disallowAll: true, crawlDelayMs: 0 };
    const openEntry = { parser: null, disallowAll: false, crawlDelayMs: 0 };
    cache.set(cacheKey, openEntry);
    return openEntry;
  } finally {
    clearTimeout(timer);
  }
}

async function checkRobots(targetUrl, customUserAgent, publicFetch, signal) {
  const rootDomain = extractRootDomain(targetUrl);
  if (!rootDomain || isBlockedDomain(rootDomain)) {
    return { allowed: false, crawlDelayMs: 0, reason: 'blocked_domain' };
  }

  const { userAgent, perDomainDelayMs } = getCrawlerConfig();
  const ua = customUserAgent || userAgent;

  let origin;
  try {
    origin = new URL(targetUrl).origin;
  } catch {
    return { allowed: false, crawlDelayMs: 0, reason: 'invalid_url' };
  }

  const entry = await fetchRobotsForOrigin(origin, ua, publicFetch, signal);
  if (entry.disallowAll) {
    return { allowed: false, crawlDelayMs: perDomainDelayMs, reason: 'robots_forbidden' };
  }

  if (entry.parser && entry.parser.isAllowed(targetUrl, ua) === false) {
    return {
      allowed: false,
      crawlDelayMs: Math.max(perDomainDelayMs, entry.crawlDelayMs),
      reason: 'robots_disallowed',
    };
  }

  return {
    allowed: true,
    crawlDelayMs: Math.max(perDomainDelayMs, entry.crawlDelayMs),
    reason: null,
  };
}

module.exports = {
  checkRobots,
};
