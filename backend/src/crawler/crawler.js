process.env.CRAWLEE_PERSIST_STORAGE = 'false';
const { CheerioCrawler, Configuration, LogLevel, log } = require('crawlee');
const { eq } = require('drizzle-orm');
const { db } = require('../db');
const { crawlerPages } = require('../db/schema');
const { getCrawlerConfig } = require('./config');
const {
  extractRootDomain,
  normalizeStartUrl,
  isBlockedDomain,
  detectParkedOrRedirect,
} = require('./domainUtils');
const { fetchPublicPage } = require('./publicFetch');
const { checkRobots } = require('./robots');
const {
  extractPageData,
  discoverSubpageLinks,
  extractSignalsFromPage,
  checkEmailDomainsMx,
  pickBestOutreachEmail,
  computeContentHash,
} = require('./extractor');

log.setLevel(LogLevel.ERROR);

const domainLastFetch = new Map();

async function enforceDomainDelay(rootDomain, delayMs) {
  const prev = domainLastFetch.get(rootDomain) || 0;
  const elapsed = Date.now() - prev;
  if (elapsed < delayMs) {
    await new Promise((r) => setTimeout(r, delayMs - elapsed));
  }
  domainLastFetch.set(rootDomain, Date.now());
}

function getHeaderValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    return headers.get(name) || headers.get(name.toLowerCase()) || null;
  }
  return headers[name] || headers[name.toLowerCase()] || null;
}

async function tryPlaywrightFallback(url, userAgent, timeoutMs) {
  try {
    const { PlaywrightCrawler } = require('crawlee');
    let result = null;
    const config = new Configuration({ persistStorage: false });
    const pwCrawler = new PlaywrightCrawler(
      {
        maxRequestRetries: 0,
        requestHandlerTimeoutSecs: Math.ceil(timeoutMs / 1000),
        headless: true,
        launchContext: {
          launchOptions: { headless: true },
        },
        preNavigationHooks: [
          async ({ page }) => {
            await page.setExtraHTTPHeaders({ 'User-Agent': userAgent });
          },
        ],
        async requestHandler({ request, page, response }) {
          await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
          const html = await page.content();
          const cheerio = require('cheerio');
          const $ = cheerio.load(html);
          result = {
            finalUrl: page.url() || request.url,
            statusCode: response ? response.status() : 200,
            $,
            html,
          };
        },
      },
      config
    );
    await pwCrawler.run([url]);
    return result;
  } catch {
    return null;
  }
}

async function fetchPageWithCrawlee({ url, rootDomain, userAgent, timeoutMs, maxRetries, delayMs }) {
  const robots = await checkRobots(url, userAgent);
  if (!robots.allowed) {
    return { ok: false, skipReason: robots.reason || 'robots_disallowed' };
  }

  await enforceDomainDelay(rootDomain, Math.max(delayMs, robots.crawlDelayMs));

  let captured = null;
  let failureReason = null;

  const crawleeConfig = new Configuration({ persistStorage: false });
  const crawler = new CheerioCrawler(
    {
      maxRequestRetries: maxRetries,
      requestHandlerTimeoutSecs: Math.ceil(timeoutMs / 1000),
      navigationTimeoutSecs: Math.ceil(timeoutMs / 1000),
      additionalMimeTypes: ['application/xhtml+xml'],
      preNavigationHooks: [
        async ({ request }) => {
          request.headers = {
            ...(request.headers || {}),
            'User-Agent': userAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.8',
          };
        },
      ],
      async requestHandler({ request, $, response, body }) {
        const statusCode = response ? (response.status ?? response.statusCode ?? 200) : 200;
        const finalUrl = request.loadedUrl || request.url;
        const headers = response && response.headers;

        if (!statusCode || statusCode >= 400) {
          failureReason = `http_${statusCode || 'error'}`;
          return;
        }

        const contentType = String(getHeaderValue(headers, 'content-type') || '');
        if (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml')) {
          failureReason = `non_html:${contentType.split(';')[0]}`;
          return;
        }

        const html = typeof body === 'string' ? body : body ? body.toString('utf8') : $.html();
        const etag = getHeaderValue(headers, 'etag');
        const lastModified = getHeaderValue(headers, 'last-modified');

        captured = {
          finalUrl,
          statusCode,
          etag: etag ? String(etag) : null,
          lastModified: lastModified ? String(lastModified) : null,
          $,
          html,
        };
      },
      failedRequestHandler({ request, error }) {
        failureReason = error?.message || `request_failed:${request.url}`;
      },
    },
    crawleeConfig
  );

  await crawler.run([url]);

  if (!captured) {
    return { ok: false, skipReason: failureReason || 'fetch_failed' };
  }

  const quickText = captured.$('body').text().replace(/\s+/g, ' ').trim();
  const looksLikeJsShell =
    quickText.length < 150 &&
    (captured.$('#root').length > 0 || captured.$('#__next').length > 0 || captured.$('#app').length > 0);

  if (looksLikeJsShell) {
    const pw = await tryPlaywrightFallback(url, userAgent, timeoutMs);
    if (pw && pw.$) {
      captured = { ...captured, ...pw };
    }
  }

  return { ok: true, ...captured };
}

/**
 * Crawls a single root domain: homepage, /about, /contact, /careers, and linked /services or /blog.
 */
async function fetchPublicHtml({ url, rootDomain, userAgent, timeoutMs }, signal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  try {
    url = new URL(url).href;
    for (let redirects = 0; redirects <= 3; redirects++) {
      const robots = await checkRobots(url, userAgent, fetchPublicPage, deadline);
      if (!robots.allowed) return { ok: false, skipReason: robots.reason };
      await enforceDomainDelay(rootDomain, robots.crawlDelayMs);
      const response = await fetchPublicPage(url, { rootDomain, userAgent, signal: deadline });
      if (response.status >= 300 && response.status < 400 && response.headers.location) {
        const next = new URL(response.headers.location, url);
        if (extractRootDomain(next.href) !== rootDomain) break;
        url = next.href;
        continue;
      }
      if (response.status !== 200 || !/html/i.test(response.headers['content-type'] || '')) break;
      return {
        ok: true, finalUrl: url, statusCode: response.status, html: response.text,
        $: require('cheerio').load(response.text),
      };
    }
  } catch {
    return { ok: false, skipReason: 'public_fetch_failed' };
  }
  return { ok: false, skipReason: 'unsupported_response' };
}

async function crawlAndExtractDomain(rawInput, options = {}) {
  try {
    return await _crawlAndExtractDomainInner(rawInput, options);
  } catch (err) {
    return {
      rootDomain: extractRootDomain(rawInput) || rawInput,
      status: 'error',
      reason: err.message ? err.message.slice(0, 120) : 'unexpected_error',
    };
  }
}

async function _crawlAndExtractDomainInner(rawInput, { signal } = {}) {
  const fetchPage = signal ? (options) => fetchPublicHtml(options, signal) : fetchPageWithCrawlee;
  const cfg = getCrawlerConfig();
  const rootDomain = extractRootDomain(rawInput);
  const startUrl = normalizeStartUrl(rawInput);

  if (!rootDomain || !startUrl || isBlockedDomain(rootDomain)) {
    return {
      rootDomain: rootDomain || rawInput,
      status: 'skipped',
      reason: 'invalid_or_blocked_domain',
    };
  }

  // 1. Fetch homepage
  const homeRes = await fetchPage({
    url: startUrl,
    rootDomain,
    userAgent: cfg.userAgent,
    timeoutMs: cfg.requestTimeoutMs,
    maxRetries: cfg.maxRetries,
    delayMs: cfg.perDomainDelayMs,
  });

  if (!homeRes.ok) {
    return {
      rootDomain,
      status: 'skipped',
      reason: homeRes.skipReason || 'homepage_unreachable',
    };
  }

  const homeExtracted = extractPageData({
    html: homeRes.html,
    pageUrl: homeRes.finalUrl,
    rootDomain,
    pageType: 'homepage',
    requireAddressEvidence: Boolean(signal),
    defaultPhoneRegion: cfg.defaultPhoneRegion,
  });

  const parkedCheck = detectParkedOrRedirect({
    requestedRootDomain: rootDomain,
    finalUrl: homeRes.finalUrl,
    title: homeExtracted.title,
    cleanText: homeExtracted.cleanText,
  });

  if (parkedCheck.skip) {
    return {
      rootDomain,
      status: 'skipped',
      reason: parkedCheck.reason,
    };
  }

  if (!homeExtracted.cleanText || homeExtracted.cleanText.length < 80) {
    return {
      rootDomain,
      status: 'skipped',
      reason: 'empty_or_thin_homepage',
    };
  }

  // 2. Crawl subpages (/about, /contact, /careers, plus linked /services or /blog)
  const origin = new URL(homeRes.finalUrl).origin;
  const linked = discoverSubpageLinks(homeRes.$, homeRes.finalUrl, rootDomain);

  const subpageTargets = [
    { type: 'about', url: linked.about || `${origin}/about` },
    { type: 'contact', url: linked.contact || `${origin}/contact` },
    { type: 'careers', url: linked.careers || `${origin}/careers` },
  ];
  if (linked.services) subpageTargets.push({ type: 'services', url: linked.services });
  if (linked.blog) subpageTargets.push({ type: 'blog', url: linked.blog });

  const seenUrls = new Set([homeRes.finalUrl.replace(/\/$/, '')]);
  const pageSections = [
    {
      type: 'homepage',
      url: homeRes.finalUrl,
      title: homeExtracted.title,
      cleanText: homeExtracted.cleanText,
    },
  ];

  const allEmailCandidates = [...homeExtracted.emails];
  const allPhonesMap = new Map(homeExtracted.phones.map((p) => [p.phone, p]));
  const mergedSocial = { ...homeExtracted.socialLinks };
  let resolvedHqLocation = homeExtracted.hqLocation || null;
  let locationSourceUrl = resolvedHqLocation ? homeRes.finalUrl : null;
  const resolvedCompanyName = homeExtracted.companyName || rootDomain;
  const allSignals = [
    ...extractSignalsFromPage({
      pageType: 'homepage',
      pageUrl: homeRes.finalUrl,
      html: homeRes.html,
      cleanText: homeExtracted.cleanText,
      publishedDate: homeExtracted.publishedDate,
    }),
  ];

  for (const target of subpageTargets) {
    if (signal?.aborted) break;
    const norm = target.url.replace(/\/$/, '');
    if (seenUrls.has(norm)) continue;
    seenUrls.add(norm);

    const subRes = await fetchPage({
      url: target.url,
      rootDomain,
      userAgent: cfg.userAgent,
      timeoutMs: cfg.requestTimeoutMs,
      maxRetries: 1,
      delayMs: cfg.perDomainDelayMs,
    });

    if (!subRes.ok) continue;
    if (extractRootDomain(subRes.finalUrl) !== rootDomain) continue;

    const subExtracted = extractPageData({
      html: subRes.html,
      pageUrl: subRes.finalUrl,
      rootDomain,
      pageType: target.type,
      requireAddressEvidence: Boolean(signal),
      defaultPhoneRegion: cfg.defaultPhoneRegion,
    });

    if (subExtracted.cleanText && subExtracted.cleanText.length > 50) {
      pageSections.push({
        type: target.type,
        url: subRes.finalUrl,
        title: subExtracted.title,
        cleanText: subExtracted.cleanText,
      });
    }

    allEmailCandidates.push(...subExtracted.emails);
    if (!resolvedHqLocation && subExtracted.hqLocation) {
      resolvedHqLocation = subExtracted.hqLocation;
      locationSourceUrl = subRes.finalUrl;
    }
    for (const phone of subExtracted.phones) {
      if (!allPhonesMap.has(phone.phone)) {
        allPhonesMap.set(phone.phone, phone);
      }
    }
    for (const [k, v] of Object.entries(subExtracted.socialLinks)) {
      if (!mergedSocial[k]) mergedSocial[k] = v;
    }

    allSignals.push(
      ...extractSignalsFromPage({
        pageType: target.type,
        pageUrl: subRes.finalUrl,
        html: subRes.html,
        cleanText: subExtracted.cleanText,
        publishedDate: subExtracted.publishedDate,
      })
    );
  }

  // 3. Deduplicate signals, check MX records, and normalize text with cap tracking
  const dedupedSignals = [];
  const signalSeen = new Set();
  for (const sig of allSignals) {
    const key = `${sig.type}:${sig.text.toLowerCase().slice(0, 80)}`;
    if (!signalSeen.has(key)) {
      signalSeen.add(key);
      dedupedSignals.push(sig);
    }
  }

  const emailsWithMx = await checkEmailDomainsMx(allEmailCandidates, signal);
  const bestOutreachEmail = pickBestOutreachEmail(emailsWithMx);

  const rawCombinedText = pageSections
    .map((sec) => `[${sec.type.toUpperCase()} | ${sec.url}]\n${sec.cleanText}`)
    .join('\n\n');
  const rawTextLength = rawCombinedText.length;
  const cappedText = rawCombinedText.slice(0, cfg.textCap);
  const contentHash = computeContentHash(cappedText);

  if (signal) {
    return {
      status: 'fetched',
      page: {
        rootDomain, url: homeRes.finalUrl, companyName: resolvedCompanyName,
        hqLocation: resolvedHqLocation, locationSourceUrl, cleanText: cappedText, sections: pageSections,
        emails: emailsWithMx, signals: dedupedSignals, contentHash, crawledAt: new Date(),
      },
    };
  }

  // 4. Upsert crawler_pages (skip write if contentHash unchanged)
  const existing = await db
    .select({
      id: crawlerPages.id,
      contentHash: crawlerPages.contentHash,
    })
    .from(crawlerPages)
    .where(eq(crawlerPages.rootDomain, rootDomain))
    .limit(1);

  if (existing.length > 0 && existing[0].contentHash === contentHash) {
    // Page was actually re-fetched and compared; update crawledAt and metadata extractors
    const verifiedAt = new Date();
    await db
      .update(crawlerPages)
      .set({
        crawledAt: verifiedAt,
        companyName: resolvedCompanyName,
        hqLocation: resolvedHqLocation,
      })
      .where(eq(crawlerPages.id, existing[0].id));

    return {
      rootDomain,
      status: 'unchanged',
      pageId: existing[0].id,
      pagesCrawled: pageSections.length,
      rawTextLength,
      storedTextLength: cappedText.length,
      textCap: cfg.textCap,
      emailsCount: emailsWithMx.length,
      hasOutreachSuitableEmail: Boolean(bestOutreachEmail),
      bestOutreachEmail: bestOutreachEmail ? bestOutreachEmail.email : null,
      phonesCount: allPhonesMap.size,
      socialCount: Object.keys(mergedSocial).length,
      signalsCount: dedupedSignals.length,
      contentHash,
      crawledAt: verifiedAt,
    };
  }

  const now = new Date();
  const [savedPage] = await db
    .insert(crawlerPages)
    .values({
      rootDomain,
      url: homeRes.finalUrl,
      companyName: resolvedCompanyName,
      title: homeExtracted.title || rootDomain,
      hqLocation: resolvedHqLocation,
      cleanText: cappedText,
      textLength: rawTextLength,
      language: homeExtracted.language || 'en',
      httpStatus: homeRes.statusCode,
      emails: emailsWithMx,
      phones: Array.from(allPhonesMap.values()),
      socialLinks: mergedSocial,
      signals: dedupedSignals,
      contentHash,
      etag: homeRes.etag,
      lastModified: homeRes.lastModified,
      crawledAt: now,
    })
    .onConflictDoUpdate({
      target: crawlerPages.rootDomain,
      set: {
        url: homeRes.finalUrl,
        companyName: resolvedCompanyName,
        title: homeExtracted.title || rootDomain,
        hqLocation: resolvedHqLocation,
        cleanText: cappedText,
        textLength: rawTextLength,
        language: homeExtracted.language || 'en',
        httpStatus: homeRes.statusCode,
        emails: emailsWithMx,
        phones: Array.from(allPhonesMap.values()),
        socialLinks: mergedSocial,
        signals: dedupedSignals,
        contentHash,
        etag: homeRes.etag,
        lastModified: homeRes.lastModified,
        crawledAt: now,
      },
    })
    .returning();

  return {
    rootDomain,
    status: existing.length > 0 ? 'updated' : 'inserted',
    pageId: savedPage.id,
    pagesCrawled: pageSections.length,
    rawTextLength,
    storedTextLength: cappedText.length,
    textCap: cfg.textCap,
    emailsCount: emailsWithMx.length,
    hasOutreachSuitableEmail: Boolean(bestOutreachEmail),
    bestOutreachEmail: bestOutreachEmail ? bestOutreachEmail.email : null,
    phonesCount: allPhonesMap.size,
    socialCount: Object.keys(mergedSocial).length,
    signalsCount: dedupedSignals.length,
    contentHash,
  };
}

module.exports = {
  crawlAndExtractDomain,
};
