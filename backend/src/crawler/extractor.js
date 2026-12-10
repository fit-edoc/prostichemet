const crypto = require('node:crypto');
const dns = require('node:dns/promises');
const cheerio = require('cheerio');
const { findPhoneNumbersInText, parsePhoneNumberFromString } = require('libphonenumber-js');
const { extractRootDomain, getEmailDomainRelation } = require('./domainUtils');

const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}\b/g;

const JUNK_EMAIL_EXTENSIONS = /\.(png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|eot|pdf|mp4|webm|avif)$/i;
const BLOCKED_PLACEHOLDER_LOCAL_PARTS = /^(you|your|name|your\.name|email|test|demo|example|sample|placeholder|onboarding|delivered|noreply|no-reply|donotreply|do-not-reply|mailer-daemon|postmaster|bounce|scanner|security-scanner|user|firstname|lastname)(?:[._+-]|$)/i;
const BLOCKED_PLACEHOLDER_DOMAINS = [
  /^example\./i,
  /^yourcompany\./i,
  /^yourdomain\./i,
  /^domain\./i,
  /^company\./i,
  /^test\./i,
  /^sentry\./i,
  /\.sentry\.io$/i,
  /\.wixpress\.com$/i,
];
const BLOCKED_EXACT_EMAIL_DOMAINS = new Set([
  'email.com',
  'mailinator.com',
  'wixpress.com',
  'sentry.io',
  'localhost',
]);

const ROLE_GOOD = new Set([
  'sales',
  'hello',
  'contact',
  'info',
  'enquiries',
  'inquiries',
  'partnerships',
]);
const ROLE_LOW = new Set([
  'support',
  'help',
  'team',
  'enterprise',
  'business',
  'office',
]);
const ROLE_NEVER = new Set([
  'press',
  'media',
  'jobs',
  'careers',
  'recruiting',
  'talent',
  'security',
  'privacy',
  'abuse',
  'legal',
  'compliance',
  'dpo',
  'dmca',
  'billing',
]);

const NON_VISIBLE_TAGS = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe']);
const MOCKUP_CODE_SELECTOR =
  'pre, code, [class*="mockup"], [class*="demo"], [class*="preview"], [data-demo], [data-example]';

const mxCache = new Map();

function stripNullBytes(str) {
  return typeof str === 'string' ? str.replace(/\u0000/g, '') : '';
}

function isHiddenElement($el) {
  if (!$el || $el.length === 0) return false;
  if ($el.attr('hidden') !== undefined) return true;
  if (($el.attr('aria-hidden') || '').toLowerCase() === 'true') return true;
  const style = ($el.attr('style') || '').toLowerCase();
  if (
    /display\s*:\s*none/.test(style) ||
    /visibility\s*:\s*hidden/.test(style) ||
    /opacity\s*:\s*0(?:\s*;|$)/.test(style)
  ) {
    return true;
  }
  return false;
}

function removeNonVisibleNodes($doc, { stripNavFooter = false, stripMockupsAndCode = false } = {}) {
  $doc('script, style, noscript, svg, template, iframe, [hidden], [aria-hidden="true"]').remove();
  $doc('[style]').each((_, el) => {
    const $el = $doc(el);
    if (isHiddenElement($el)) {
      $el.remove();
    }
  });
  if (stripNavFooter) {
    $doc('nav, footer').remove();
  }
  if (stripMockupsAndCode) {
    $doc(MOCKUP_CODE_SELECTOR).remove();
  }
}

function getSpacedText($doc, rootNodes, excludedTags = NON_VISIBLE_TAGS) {
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === 'comment' || node.type === 'script' || node.type === 'style') {
      return;
    }
    if (node.type === 'text') {
      const t = stripNullBytes(node.data || '').trim();
      if (t) parts.push(t);
      return;
    }
    if (node.type === 'tag') {
      const tagName = (node.name || '').toLowerCase();
      if (excludedTags.has(tagName)) return;
      if (isHiddenElement($doc(node))) return;
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };
  const list = rootNodes && typeof rootNodes.toArray === 'function' ? rootNodes.toArray() : [rootNodes];
  for (const node of list) walk(node);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function formatPostalAddress(addr) {
  if (!addr) return null;
  if (typeof addr === 'string') return stripNullBytes(addr).trim() || null;
  if (typeof addr !== 'object') return null;
  const parts = [
    addr.addressLocality,
    addr.addressRegion,
    addr.addressCountry && typeof addr.addressCountry === 'object' ? addr.addressCountry.name : addr.addressCountry,
  ]
    .map((p) => (typeof p === 'string' ? stripNullBytes(p).trim() : ''))
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)).join(', ') : null;
}

function extractJsonLdMetadata($) {
  const sameAsUrls = [];
  let publishedDate = null;
  let orgName = null;
  let hqAddress = null;

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed['@graph'])
          ? parsed['@graph']
          : [parsed];

      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const typeStr = Array.isArray(item['@type']) ? item['@type'].join(',') : String(item['@type'] || '');
        if (/Organization|Corporation|LocalBusiness|Company|WebSite/i.test(typeStr)) {
          if (!orgName && typeof item.name === 'string' && item.name.trim().length >= 2 && item.name.trim().length <= 60) {
            orgName = stripNullBytes(item.name).trim();
          }
          if (!hqAddress) {
            const addr = formatPostalAddress(item.address || item.location?.address || item.location);
            if (addr) hqAddress = addr;
          }
          if (Array.isArray(item.sameAs)) {
            for (const u of item.sameAs) {
              if (typeof u === 'string') sameAsUrls.push(u.trim());
            }
          } else if (typeof item.sameAs === 'string') {
            sameAsUrls.push(item.sameAs.trim());
          }
        }
        if (!publishedDate && (item.datePublished || item.dateModified)) {
          const d = new Date(item.datePublished || item.dateModified);
          if (!Number.isNaN(d.getTime())) {
            publishedDate = d;
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  });

  if (!publishedDate) {
    const metaDate =
      $('meta[property="article:published_time"]').attr('content') ||
      $('meta[name="publish-date"]').attr('content') ||
      $('meta[name="date"]').attr('content') ||
      $('time[datetime]').first().attr('datetime');
    if (metaDate) {
      const d = new Date(metaDate);
      if (!Number.isNaN(d.getTime())) {
        publishedDate = d;
      }
    }
  }

  return { sameAsUrls, publishedDate, orgName, hqAddress };
}

function extractCompanyName($, jsonLdOrgName, rootDomain) {
  if (jsonLdOrgName && jsonLdOrgName.length >= 2 && jsonLdOrgName.length <= 50) {
    return jsonLdOrgName;
  }

  const ogSiteName = stripNullBytes($('meta[property="og:site_name"]').attr('content') || '').trim();
  if (ogSiteName && ogSiteName.length >= 2 && ogSiteName.length <= 50) {
    return ogSiteName;
  }

  const rawTitle = stripNullBytes($('title').first().text().replace(/\s+/g, ' ').trim());
  if (rawTitle) {
    const firstPart = rawTitle.split(/[|\-–—·•:]/)[0].trim();
    const wordCount = firstPart.split(/\s+/).filter(Boolean).length;
    const looksLikeTagline = /\b(?:platform|infrastructure|software|solution|solutions|free|build|modern|intelligent|better|for\s+developers|screen\s+recorder)\b/i.test(firstPart);
    if (firstPart.length >= 2 && firstPart.length <= 32 && wordCount <= 3 && !looksLikeTagline) {
      return firstPart;
    }
  }

  const slug = (rootDomain || '').split('.')[0].replace(/[-_]+/g, ' ').trim();
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : rootDomain;
}

const HQ_PHRASE_REGEX = /\b(?:headquartered\s+in|headquarters\s*(?:in|:)?|based\s+in|located\s+in|office\s+in|offices\s+in)\s+([A-Z][A-Za-z.\s]{2,35}(?:,\s*[A-Z]{2,}|,\s*[A-Z][a-zA-Z\s]{2,25})?)/;
const CITY_STATE_COUNTRY_REGEX = /\b((?:San Francisco|New York|Austin|Seattle|Boston|Chicago|Los Angeles|Denver|Atlanta|Miami|London|Manchester|Berlin|Munich|Paris|Amsterdam|Toronto|Vancouver|Singapore|Sydney|Melbourne|New Delhi|Delhi|Gurugram|Gurgaon|Noida|Greater Noida|Faridabad|Ghaziabad|Bengaluru|Bangalore|Mumbai|Hyderabad|Pune|Chennai),\s*(?:[A-Z]{2}|USA|United States|UK|United Kingdom|Canada|Germany|France|Netherlands|Australia|Singapore|India|Haryana|Delhi|Uttar Pradesh|Maharashtra|Karnataka|Telangana|Tamil Nadu|Gujarat|West Bengal))\b/;
const INDIAN_CITY_PIN_REGEX = /\b((?:New Delhi|Delhi|Gurugram|Gurgaon|Noida|Greater Noida|Faridabad|Ghaziabad|Bengaluru|Bangalore|Mumbai|Hyderabad|Pune|Chennai|Kolkata)\s*(?:,\s*(?:India|Haryana|Delhi|Uttar Pradesh|Maharashtra|Karnataka))?\s*[-–—,]?\s*(?:Pin(?:\s*Code)?\s*[:\-]?\s*)?(?:11|12|20|40|56|50|41|60|70)\d{4})\b/i;

function extractHqLocation($, jsonLdAddress, pageType, requireAddressEvidence) {
  if (jsonLdAddress && jsonLdAddress.length >= 3) {
    return jsonLdAddress.slice(0, 120);
  }

  const addressElText = stripNullBytes($('address').first().text().replace(/\s+/g, ' ').trim());
  if (addressElText && addressElText.length >= 5 && addressElText.length <= 140) {
    return addressElText;
  }

  const $loc = cheerio.load($.html());
  removeNonVisibleNodes($loc, { stripNavFooter: false, stripMockupsAndCode: true });
  const footerText = getSpacedText($loc, $loc('footer'));
  const bodyText = getSpacedText($loc, $loc('body'));

  const allowCasualCityMatch = !requireAddressEvidence && pageType !== 'careers';

  for (const sourceText of [footerText, bodyText.slice(0, 8000)]) {
    if (!sourceText) continue;
    const hqMatch = sourceText.match(HQ_PHRASE_REGEX);
    if (hqMatch && hqMatch[1]) {
      return hqMatch[1].replace(/[.,;]+$/, '').trim().slice(0, 100);
    }
    if (allowCasualCityMatch) {
      const cityMatch = sourceText.match(CITY_STATE_COUNTRY_REGEX);
      if (cityMatch && cityMatch[1]) {
        return cityMatch[1].trim().slice(0, 100);
      }
      const pinMatch = sourceText.match(INDIAN_CITY_PIN_REGEX);
      if (pinMatch && pinMatch[1]) {
        return pinMatch[1].replace(/\s+/g, ' ').trim().slice(0, 100);
      }
    }
  }

  return null;
}

function isBlockedPlaceholderOrVendorEmail(email) {
  if (!email || typeof email !== 'string' || email.length > 100) return true;
  const lower = email.toLowerCase().trim();
  if (JUNK_EMAIL_EXTENSIONS.test(lower)) return true;

  const parts = lower.split('@');
  if (parts.length !== 2) return true;
  const [localPart, domainPart] = parts;

  if (!localPart || !domainPart || !domainPart.includes('.')) return true;
  if (/^[a-f0-9]{24,}$/i.test(localPart) || /^u003[ce]/i.test(localPart)) return true;
  if (BLOCKED_PLACEHOLDER_LOCAL_PARTS.test(localPart)) return true;
  if (BLOCKED_EXACT_EMAIL_DOMAINS.has(domainPart)) return true;
  if (BLOCKED_PLACEHOLDER_DOMAINS.some((re) => re.test(domainPart))) return true;

  return false;
}

function classifyEmail(email, isFreemail) {
  if (isFreemail) {
    return {
      classification: 'freemail',
      is_personal: false,
      outreach_suitability: 'low',
      default_contact_eligible: false,
    };
  }

  const local = (email.split('@')[0] || '').toLowerCase();
  if (ROLE_GOOD.has(local)) {
    return {
      classification: 'role',
      is_personal: false,
      outreach_suitability: 'good',
      default_contact_eligible: true,
    };
  }
  if (ROLE_LOW.has(local)) {
    return {
      classification: 'role',
      is_personal: false,
      outreach_suitability: 'low',
      default_contact_eligible: true,
    };
  }
  if (ROLE_NEVER.has(local)) {
    return {
      classification: 'role',
      is_personal: false,
      outreach_suitability: 'never',
      default_contact_eligible: false,
    };
  }

  // Personal-looking address (e.g. jane@company.com or john.doe@company.com)
  return {
    classification: 'personal',
    is_personal: true,
    outreach_suitability: 'low',
    default_contact_eligible: false,
  };
}

function makeSnippetAroundIndex(text, index, matchLen, maxLen = 120) {
  if (!text) return '';
  const half = Math.floor((maxLen - matchLen) / 2);
  let start = Math.max(0, index - half);
  let end = Math.min(text.length, index + matchLen + half);
  if (end - start > maxLen) {
    end = start + maxLen;
  }
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

function evaluateEmailCandidate({ rawEmail, foundIn, pageUrl, snippet, targetRootDomain, pageType }) {
  const email = (rawEmail || '').toLowerCase().trim();
  if (!email || isBlockedPlaceholderOrVendorEmail(email)) return null;

  const domainPart = email.split('@')[1];
  const rel = getEmailDomainRelation(domainPart, targetRootDomain);
  if (!rel.accepted) return null;

  // Freemail only accepted from mailto links or contact pages (never random blog text)
  if (rel.isFreemail && foundIn !== 'mailto' && pageType !== 'contact') {
    return null;
  }

  const cls = classifyEmail(email, rel.isFreemail);
  return {
    email,
    found_in: foundIn,
    page_url: pageUrl,
    snippet: stripNullBytes(snippet).slice(0, 120),
    related_domain: rel.relatedDomain,
    is_freemail: rel.isFreemail,
    ...cls,
  };
}

function extractEmailsFromPage({ html, pageUrl, targetRootDomain, pageType }) {
  const $contact = cheerio.load(html);
  removeNonVisibleNodes($contact, { stripNavFooter: false, stripMockupsAndCode: true });

  const candidates = [];

  $contact('a[href^="mailto:"]').each((_, el) => {
    const $el = $contact(el);
    const href = $el.attr('href') || '';
    const raw = href.replace(/^mailto:/i, '').split('?')[0].trim();
    const anchorContext = $el.parent().text().replace(/\s+/g, ' ').trim() || $el.text().replace(/\s+/g, ' ').trim();
    const item = evaluateEmailCandidate({
      rawEmail: raw,
      foundIn: 'mailto',
      pageUrl,
      snippet: anchorContext || raw,
      targetRootDomain,
      pageType,
    });
    if (item) candidates.push(item);
  });

  const body = $contact('body').length ? $contact('body') : $contact.root();
  const visibleContactText = getSpacedText($contact, body, new Set([...NON_VISIBLE_TAGS, 'pre', 'code']));

  let m;
  EMAIL_REGEX.lastIndex = 0;
  while ((m = EMAIL_REGEX.exec(visibleContactText)) !== null) {
    const snippet = makeSnippetAroundIndex(visibleContactText, m.index, m[0].length, 120);
    const item = evaluateEmailCandidate({
      rawEmail: m[0],
      foundIn: 'visible_text',
      pageUrl,
      snippet,
      targetRootDomain,
      pageType,
    });
    if (item) candidates.push(item);
  }

  return candidates;
}

async function hasDomainMx(domain, signal) {
  const cleanDomain = (domain || '').toLowerCase().trim();
  if (!cleanDomain) return false;
  if (signal?.aborted) return null;
  const cached = mxCache.get(cleanDomain);
  if (cached && cached.expires > Date.now()) return cached.value;

  let timeoutId;
  try {
    const records = await Promise.race([
      dns.resolveMx(cleanDomain),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('mx_timeout')), 4000);
      }),
    ]);
    const hasMx = Array.isArray(records) && records.some((r) => r && r.exchange && r.exchange !== '.');
    mxCache.set(cleanDomain, { value: hasMx, expires: Date.now() + 300_000 });
    return hasMx;
  } catch (error) {
    if (error.code === 'ENODATA' || error.code === 'ENOTFOUND') {
      mxCache.set(cleanDomain, { value: false, expires: Date.now() + 300_000 });
      return false;
    }
    return null;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

const SUITABILITY_RANK = { good: 0, low: 1, never: 2 };

async function checkEmailDomainsMx(emailEntries, signal) {
  const dedupedMap = new Map();
  for (const entry of emailEntries) {
    const key = entry.email.toLowerCase();
    const prev = dedupedMap.get(key);
    // Prefer mailto over visible_text for same email
    if (!prev || (prev.found_in !== 'mailto' && entry.found_in === 'mailto')) {
      dedupedMap.set(key, entry);
    }
  }

  const results = [];
  for (const entry of dedupedMap.values()) {
    const domain = entry.email.split('@')[1];
    // Freemail domains never count as domain-verified
    const domainHasMx = entry.is_freemail ? false : await hasDomainMx(domain, signal);
    const { is_freemail, ...rest } = entry;
    results.push({
      ...rest,
      domain_has_mx: domainHasMx,
    });
  }

  results.sort((a, b) => {
    if (a.default_contact_eligible !== b.default_contact_eligible) {
      return a.default_contact_eligible ? -1 : 1;
    }
    if ((a.domain_has_mx === true) !== (b.domain_has_mx === true)) {
      return a.domain_has_mx === true ? -1 : 1;
    }
    const rA = SUITABILITY_RANK[a.outreach_suitability] ?? 9;
    const rB = SUITABILITY_RANK[b.outreach_suitability] ?? 9;
    if (rA !== rB) return rA - rB;
    if (a.related_domain !== b.related_domain) return a.related_domain ? 1 : -1;
    return 0;
  });

  return results;
}

function pickBestOutreachEmail(emails) {
  if (!Array.isArray(emails)) return null;
  const eligible = emails.filter(
    (e) =>
      e &&
      e.domain_has_mx === true &&
      e.default_contact_eligible === true &&
      e.classification === 'role' &&
      e.outreach_suitability !== 'never'
  );
  if (eligible.length === 0) return null;
  const good = eligible.find((e) => e.outreach_suitability === 'good' && !e.related_domain);
  if (good) return good;
  const anyGood = eligible.find((e) => e.outreach_suitability === 'good');
  if (anyGood) return anyGood;
  return eligible[0];
}

const PHONE_CONTEXT_REGEX = /\b(?:call|phone|tel|telephone|contact|reach\s+us)\b/i;

function extractPhonesFromPage({ html, pageUrl, defaultPhoneRegion = 'US' }) {
  const $contact = cheerio.load(html);
  removeNonVisibleNodes($contact, { stripNavFooter: false, stripMockupsAndCode: true });

  const found = new Map();

  $contact('a[href^="tel:"]').each((_, el) => {
    const $el = $contact(el);
    const href = $el.attr('href') || '';
    const raw = href.replace(/^tel:/i, '').trim();
    if (!raw) return;
    const parsed = parsePhoneNumberFromString(raw, defaultPhoneRegion) || parsePhoneNumberFromString(raw);
    if (parsed && parsed.isValid()) {
      const formatted = parsed.format('E.164');
      if (!found.has(formatted)) {
        const snippet = stripNullBytes(
          $el.parent().text().replace(/\s+/g, ' ').trim() || $el.text().replace(/\s+/g, ' ').trim() || raw
        ).slice(0, 120);
        found.set(formatted, {
          phone: formatted,
          national: parsed.formatInternational(),
          found_in: 'tel',
          page_url: pageUrl,
          snippet,
        });
      }
    }
  });

  const body = $contact('body').length ? $contact('body') : $contact.root();
  const visibleContactText = getSpacedText($contact, body, new Set([...NON_VISIBLE_TAGS, 'pre', 'code']));

  try {
    const matches = findPhoneNumbersInText(visibleContactText.slice(0, 25000), defaultPhoneRegion);
    for (const m of matches) {
      if (!m.number || !m.number.isValid()) continue;
      const rawSlice = visibleContactText.slice(m.startsAt, m.endsAt);
      const prevChar = m.startsAt > 0 ? visibleContactText[m.startsAt - 1] : '';
      if (prevChar === '#') continue;
      // Reject short unformatted bare integers (e.g. 8-digit IDs like 13102002)
      const nationalLen = (m.number.nationalNumber || '').length;
      if (nationalLen < 9 && !/[+\-()\s.]/.test(rawSlice)) continue;

      const beforeRaw = visibleContactText.slice(Math.max(0, m.startsAt - 40), m.startsAt);
      const afterRaw = visibleContactText.slice(m.endsAt, Math.min(visibleContactText.length, m.endsAt + 40));
      const before = beforeRaw.split(/[.!?]\s+/).pop() || '';
      const after = afterRaw.split(/[.!?]\s+/)[0] || '';
      if (!PHONE_CONTEXT_REGEX.test(before) && !PHONE_CONTEXT_REGEX.test(after)) {
        continue;
      }
      const formatted = m.number.format('E.164');
      if (!found.has(formatted)) {
        const snippet = makeSnippetAroundIndex(visibleContactText, m.startsAt, m.endsAt - m.startsAt, 120);
        found.set(formatted, {
          phone: formatted,
          national: m.number.formatInternational(),
          found_in: 'visible_text',
          page_url: pageUrl,
          snippet,
        });
      }
    }
  } catch {
    // ignore libphonenumber edge cases
  }

  return Array.from(found.values()).slice(0, 10);
}

const TWITTER_RESERVED = new Set(['share', 'intent', 'home', 'explore', 'search', 'i', 'tos', 'privacy', 'login', 'signup']);
const FACEBOOK_RESERVED = new Set(['sharer.php', 'share.php', 'groups', 'events', 'watch', 'marketplace', 'gaming', 'pages', 'login']);
const INSTAGRAM_RESERVED = new Set(['p', 'reel', 'reels', 'explore', 'accounts', 'stories']);

function normalizeCompanySocialUrl(rawUrl, baseUrl) {
  let u;
  try {
    u = new URL(rawUrl, baseUrl);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const pathParts = u.pathname.split('/').filter(Boolean);

  if (host === 'linkedin.com') {
    if (pathParts.length === 2 && pathParts[0].toLowerCase() === 'company') {
      return { platform: 'linkedin', url: `https://www.linkedin.com/company/${pathParts[1]}`, slug: pathParts[1].toLowerCase() };
    }
    return null;
  }

  if (host === 'twitter.com' || host === 'x.com') {
    if (pathParts.length === 1 && /^[a-zA-Z0-9_]{1,30}$/.test(pathParts[0])) {
      const handle = pathParts[0].toLowerCase();
      if (!TWITTER_RESERVED.has(handle)) {
        return { platform: 'twitter', url: `https://x.com/${pathParts[0]}`, slug: handle };
      }
    }
    return null;
  }

  if (host === 'github.com') {
    if (pathParts.length === 1 && /^[a-zA-Z0-9-]+$/.test(pathParts[0])) {
      const org = pathParts[0].toLowerCase();
      if (!['features', 'enterprise', 'pricing', 'login', 'signup', 'topics', 'explore', 'orgs'].includes(org)) {
        return { platform: 'github', url: `https://github.com/${pathParts[0]}`, slug: org };
      }
    }
    return null;
  }

  if (host === 'youtube.com') {
    if (u.pathname === '/watch' || u.searchParams.has('v')) return null;
    if (pathParts.length === 1 && pathParts[0].startsWith('@')) {
      return { platform: 'youtube', url: `https://www.youtube.com/${pathParts[0]}`, slug: pathParts[0].slice(1).toLowerCase() };
    }
    if (pathParts.length === 2 && (pathParts[0] === 'channel' || pathParts[0] === 'c')) {
      return { platform: 'youtube', url: `https://www.youtube.com/${pathParts[0]}/${pathParts[1]}`, slug: pathParts[1].toLowerCase() };
    }
    return null;
  }

  if (host === 'facebook.com') {
    if (pathParts.length === 1 && !FACEBOOK_RESERVED.has(pathParts[0].toLowerCase())) {
      return { platform: 'facebook', url: `https://www.facebook.com/${pathParts[0]}`, slug: pathParts[0].toLowerCase() };
    }
    return null;
  }

  if (host === 'instagram.com') {
    if (pathParts.length === 1 && !INSTAGRAM_RESERVED.has(pathParts[0].toLowerCase())) {
      return { platform: 'instagram', url: `https://www.instagram.com/${pathParts[0]}`, slug: pathParts[0].toLowerCase() };
    }
    return null;
  }

  return null;
}

function extractSocialLinksWithProvenance($, baseUrl, rootDomain, jsonLdSameAs = []) {
  const brandSlug = (rootDomain || '').split('.')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const bestByPlatform = new Map();

  const consider = (rawHref, sourceWeight, isTrustedContainer, foundIn, snippetText) => {
    const parsed = normalizeCompanySocialUrl(rawHref, baseUrl);
    if (!parsed) return;

    const cleanSlug = parsed.slug.replace(/[^a-z0-9]/g, '');
    const matchesBrand = Boolean(brandSlug && cleanSlug.includes(brandSlug));

    if (parsed.platform === 'twitter' && !isTrustedContainer && !matchesBrand) {
      return;
    }

    const score = sourceWeight + (matchesBrand ? 40 : 0);
    const existing = bestByPlatform.get(parsed.platform);
    if (!existing || score > existing.score) {
      bestByPlatform.set(parsed.platform, {
        url: parsed.url,
        score,
        found_in: foundIn,
        page_url: baseUrl,
        snippet: stripNullBytes(snippetText || rawHref).replace(/\s+/g, ' ').trim().slice(0, 120),
      });
    }
  };

  for (const sameAsUrl of jsonLdSameAs) {
    consider(sameAsUrl, 100, true, 'json_ld_sameAs', `JSON-LD Organization.sameAs: ${sameAsUrl}`);
  }

  $('footer a[href]').each((_, el) => {
    const $el = $(el);
    const href = ($el.attr('href') || '').trim();
    if (href) {
      const ctx = $el.text().trim() || $el.attr('aria-label') || $el.parent().text().trim() || href;
      consider(href, 50, true, 'footer_link', ctx);
    }
  });

  $('a[href]').each((_, el) => {
    const $el = $(el);
    if ($el.closest('pre, code, [hidden], [aria-hidden="true"]').length > 0) return;
    const href = ($el.attr('href') || '').trim();
    if (href) {
      const ctx = $el.text().trim() || $el.attr('aria-label') || $el.parent().text().trim() || href;
      consider(href, 10, false, 'page_link', ctx);
    }
  });

  const links = {};
  const provenance = {};
  for (const [platform, info] of bestByPlatform.entries()) {
    links[platform] = info.url;
    provenance[platform] = {
      url: info.url,
      found_in: info.found_in,
      page_url: info.page_url,
      snippet: info.snippet,
    };
  }
  return { links, provenance };
}

function extractSocialLinks($, baseUrl, rootDomain, jsonLdSameAs = []) {
  return extractSocialLinksWithProvenance($, baseUrl, rootDomain, jsonLdSameAs).links;
}

function discoverSubpageLinks($, baseUrl, rootDomain) {
  const discovered = {
    about: null,
    contact: null,
    careers: null,
    services: null,
    blog: null,
  };

  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    const anchorText = ($(el).text() || '').trim().toLowerCase();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

    let abs;
    try {
      const u = new URL(href, baseUrl);
      u.hash = '';
      if (extractRootDomain(u.toString()) !== rootDomain) return;
      abs = u.toString();
    } catch {
      return;
    }

    const pathLower = new URL(abs).pathname.toLowerCase();
    if (!discovered.about && (/^\/(about|about-us|company|who-we-are)\b/.test(pathLower) || /\babout\b/.test(anchorText))) {
      discovered.about = abs;
    } else if (!discovered.contact && (/^\/(contact|contact-us|get-in-touch)\b/.test(pathLower) || /\bcontact\b/.test(anchorText))) {
      discovered.contact = abs;
    } else if (!discovered.careers && (/^\/(careers|jobs|hiring|join-us|work-with-us)\b/.test(pathLower) || /\b(careers|jobs|we're hiring)\b/.test(anchorText))) {
      discovered.careers = abs;
    } else if (!discovered.services && (/^\/(services|solutions|platform|product|products)\b/.test(pathLower) || /\b(services|solutions|platform)\b/.test(anchorText))) {
      discovered.services = abs;
    } else if (!discovered.blog && (/^\/(blog|news|newsroom|press|updates|resources)\b/.test(pathLower) || /\b(blog|news|press)\b/.test(anchorText))) {
      discovered.blog = abs;
    }
  });

  return discovered;
}

const ROLE_TITLE_REGEX = /\b((?:senior|staff|lead|principal|head of|vp of|director of|chief|junior|associate)?\s*(?:software|backend|frontend|full[\s-]?stack|data|ml|ai|devops|cloud|security|sales|account|business development|sdr|bdr|growth|marketing|product|customer success|operations|solutions|revenue)\s*(?:engineer|developer|architect|executive|representative|manager|director|lead|specialist|analyst|designer))\b/gi;

const FUNDING_VERB_REGEX = /\b(?:raised|raises|announces|announced|closes|closed|secures|secured)\b/i;
const FUNDING_ROUND_OR_AMOUNT_REGEX = /\b(?:series\s+[a-e]|pre-seed|seed\s+round)\b|\$[\d.,]+\s*(?:m|million|b|billion|k)\b/i;
const EXPANSION_EVENT_REGEX = /\b(?:opened\s+(?:a|our)\s+new\s+office|new\s+office\s+in|expanding\s+(?:to|into)|expanded\s+(?:to|into)|launched\s+(?:in|into|our\s+new)|announcing\s+(?:the\s+)?launch\s+of|entering\s+the\s+[a-z]+\s+market)\b/i;
const COMPLIANCE_EXCLUDE_REGEX = /\b(?:soc\s*2|iso\s*27001|hipaa|gdpr|ccpa|compliance|compliant|certified|certification|pentest)\b/i;
const CODE_OR_JSON_ARTIFACT_REGEX = /\\"|":\s*\{|\{"|=>|\bfunction\s*\(/;

const DATE_PATTERN_ISO = /\b(20\d{2}-\d{2}-\d{2})\b/;
const DATE_PATTERN_MONTH = /\b((?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+20\d{2})\b/i;
const DATE_PATTERN_MONTH_YEAR = /\b((?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2})\b/i;

function parseDateFromText(text) {
  if (!text) return null;
  const iso = text.match(DATE_PATTERN_ISO);
  if (iso) {
    const d = new Date(iso[1]);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const md = text.match(DATE_PATTERN_MONTH);
  if (md) {
    const d = new Date(md[1]);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const my = text.match(DATE_PATTERN_MONTH_YEAR);
  if (my) {
    const d = new Date(`1 ${my[1]}`);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

function isWithinMonths(eventDate, now, months = 12) {
  if (!eventDate || Number.isNaN(eventDate.getTime())) return false;
  const diffDays = (now.getTime() - eventDate.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= -7 && diffDays <= months * 30.5;
}

function addDaysIso(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

function truncateAtSentenceBoundary(text, maxLen = 200) {
  const clean = stripNullBytes(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (lastEnd >= 40) {
    return slice.slice(0, lastEnd + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= 40) {
    return `${slice.slice(0, lastSpace).trim()}.`;
  }
  return slice.trim();
}

function splitSentences(text) {
  if (!text) return [];
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20 && !CODE_OR_JSON_ARTIFACT_REGEX.test(s));
}

function extractSignalsFromPage({ pageType, pageUrl, html, cleanText, publishedDate = null, now = new Date() }) {
  const signals = [];
  const detectedAt = now.toISOString();

  // 1. Hiring signals on careers/jobs pages ONLY when N > 0 role titles are found
  if (pageType === 'careers') {
    const $c = cheerio.load(html);
    removeNonVisibleNodes($c, { stripNavFooter: true, stripMockupsAndCode: true });
    const roleMatches = new Set();
    $c('a, h2, h3, h4, li').each((_, el) => {
      const txt = stripNullBytes($c(el).text()).replace(/\s+/g, ' ').trim();
      if (txt.length < 4 || txt.length > 100) return;
      const matches = txt.match(ROLE_TITLE_REGEX);
      if (matches) {
        for (const m of matches) {
          roleMatches.add(m.replace(/\s+/g, ' ').trim());
        }
      }
    });

    const roles = Array.from(roleMatches).slice(0, 6);
    if (roles.length > 0) {
      const text = truncateAtSentenceBoundary(
        `Actively hiring ${roles.length} roles including ${roles.slice(0, 3).join(', ')}`,
        200
      );
      signals.push({
        type: 'hiring',
        text,
        source_url: pageUrl,
        event_date: null,
        detected_at: detectedAt,
        expires_at: addDaysIso(now, 45),
      });
    }
  }

  // 2. Funding & Expansion signals strictly from visible text sentences with real event dates
  const sentences = splitSentences(cleanText);
  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i];
    const prevContext = i > 0 ? sentences[i - 1] : '';

    if (FUNDING_VERB_REGEX.test(sentence) && FUNDING_ROUND_OR_AMOUNT_REGEX.test(sentence)) {
      const eventDate =
        parseDateFromText(sentence) ||
        parseDateFromText(prevContext) ||
        (pageType === 'blog' ? publishedDate : null);

      if (eventDate && isWithinMonths(eventDate, now, 12)) {
        const text = truncateAtSentenceBoundary(sentence, 200);
        if (text.length >= 20) {
          signals.push({
            type: 'funding',
            text,
            source_url: pageUrl,
            event_date: eventDate.toISOString(),
            detected_at: detectedAt,
            expires_at: addDaysIso(eventDate, 90),
          });
        }
      }
    }

    if (EXPANSION_EVENT_REGEX.test(sentence) && !COMPLIANCE_EXCLUDE_REGEX.test(sentence)) {
      const eventDate =
        parseDateFromText(sentence) ||
        parseDateFromText(prevContext) ||
        (pageType === 'blog' ? publishedDate : null);

      if (eventDate && isWithinMonths(eventDate, now, 12)) {
        const text = truncateAtSentenceBoundary(sentence, 200);
        if (text.length >= 20) {
          signals.push({
            type: 'expansion',
            text,
            source_url: pageUrl,
            event_date: eventDate.toISOString(),
            detected_at: detectedAt,
            expires_at: addDaysIso(eventDate, 60),
          });
        }
      }
    }
  }

  return signals;
}

/**
 * Normalizes visible text before SHA-256 hashing so live timestamps & counters don't bust content_hash.
 */
function normalizeTextForHash(text) {
  return stripNullBytes(text)
    .toLowerCase()
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[t ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?z?)?\b/g, '<date>')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:utc|gmt|est|edt|pst|pdt|cst|ist|am|pm)\b/g, '<time>')
    .replace(/\b\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?)\s+ago\b/g, '<reltime>')
    .replace(/©\s*20\d{2}/g, '©<year>')
    .replace(/\b\d[\d.,]*\s*(?:million|billion|thousand|[kmb])?\s+(?=(?:visitors|users|events|requests|queries|logs|reports|flags|active)\b)/g, '<count> ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeContentHash(text) {
  return crypto.createHash('sha256').update(normalizeTextForHash(text), 'utf8').digest('hex');
}

function extractPageData({ html, pageUrl, rootDomain, pageType = 'homepage', defaultPhoneRegion = 'US', requireAddressEvidence = false }) {
  const $raw = cheerio.load(html);
  const { sameAsUrls, publishedDate, orgName, hqAddress } = extractJsonLdMetadata($raw);

  const companyName = extractCompanyName($raw, orgName, rootDomain);
  const hqLocation = extractHqLocation($raw, hqAddress, pageType, requireAddressEvidence);

  const title = stripNullBytes(
    $raw('title').first().text().replace(/\s+/g, ' ').trim() ||
      $raw('meta[property="og:title"]').attr('content')?.trim() ||
      ''
  );

  const description = stripNullBytes(
    $raw('meta[name="description"]').attr('content')?.trim() ||
      $raw('meta[property="og:description"]').attr('content')?.trim() ||
      ''
  );

  const htmlLang = stripNullBytes($raw('html').attr('lang') || '').trim().toLowerCase();
  const language = htmlLang ? htmlLang.split(/[-_]/)[0] : null;

  const socialLinks = extractSocialLinks($raw, pageUrl, rootDomain, sameAsUrls);

  // Clean visible body text (strips script, style, noscript, svg, template, iframe, JSON-LD, hidden, nav, footer)
  const $clean = cheerio.load(html);
  removeNonVisibleNodes($clean, { stripNavFooter: true, stripMockupsAndCode: false });
  const body = $clean('body').length ? $clean('body') : $clean.root();
  const cleanText = getSpacedText($clean, body);

  const emails = extractEmailsFromPage({ html, pageUrl, targetRootDomain: rootDomain, pageType });
  const phones = extractPhonesFromPage({ html, pageUrl, defaultPhoneRegion });

  return {
    companyName,
    hqLocation,
    title,
    description,
    language,
    cleanText,
    publishedDate,
    emails,
    phones,
    socialLinks,
  };
}

function getDomainHasMx(emails) {
  if (!Array.isArray(emails) || emails.length === 0) {
    return null;
  }
  return emails.some((e) => e && e.domain_has_mx === true);
}

module.exports = {
  extractPageData,
  discoverSubpageLinks,
  extractSignalsFromPage,
  extractSocialLinksWithProvenance,
  checkEmailDomainsMx,
  pickBestOutreachEmail,
  getDomainHasMx,
  computeContentHash,
  normalizeTextForHash,
  isBlockedPlaceholderOrVendorEmail,
  truncateAtSentenceBoundary,
};
