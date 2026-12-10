const crypto = require('node:crypto');
const { eq, inArray } = require('drizzle-orm');
const { db } = require('../db');
const { crawlerChunks } = require('../db/schema');
const llmProvider = require('../services/llm');
const { getCrawlerConfig } = require('./config');

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIMENSIONS = 768;
const ALLOWED_SECTION_TYPES = new Set(['HOMEPAGE', 'ABOUT', 'SERVICES', 'CAREERS', 'CONTACT']);

const icpEmbeddingCache = new Map();

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function hashChunkText(text) {
  return crypto.createHash('sha256').update((text || '').trim(), 'utf8').digest('hex');
}

/**
 * Parses [TYPE | URL] sections from crawler_pages.clean_text.
 * Retains only HOMEPAGE, ABOUT, SERVICES, and CAREERS sections.
 */
function parseAllowedSections(page) {
  const raw = page.cleanText || '';
  const headerRegex = /^\[(HOMEPAGE|ABOUT|CONTACT|CAREERS|SERVICES|BLOG)\s*\|\s*([^\]]+)\]\s*$/gm;
  const matches = [];
  let m;
  while ((m = headerRegex.exec(raw)) !== null) {
    matches.push({
      type: m[1].toUpperCase(),
      url: m[2].trim(),
      headerStart: m.index,
      contentStart: headerRegex.lastIndex,
    });
  }

  if (matches.length === 0) {
    return [{ type: 'HOMEPAGE', url: page.url, text: raw.trim() }];
  }

  const sections = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].headerStart : raw.length;
    const text = raw.slice(cur.contentStart, nextStart).trim();
    if (ALLOWED_SECTION_TYPES.has(cur.type) && text.length > 0) {
      sections.push({ type: cur.type, url: cur.url, text });
    }
  }
  return sections;
}

/**
 * Splits a crawled page into up to `maxChunks` (default 8) semantic chunks
 * from homepage/about/services/careers text only.
 */
function chunkDomainPage(page, maxChunks = 8) {
  const sections = parseAllowedSections(page);
  const chunkSize = 1200;
  const overlap = 150;
  const chunks = [];

  for (const sec of sections) {
    if (chunks.length >= maxChunks) break;
    const text = sec.text;
    let start = 0;

    while (start < text.length && chunks.length < maxChunks) {
      let end = Math.min(text.length, start + chunkSize);
      if (end < text.length) {
        const lastSpace = text.lastIndexOf(' ', end);
        if (lastSpace > start + 300) {
          end = lastSpace;
        }
      }
      const slice = text.slice(start, end).trim();
      if (slice.length >= 60) {
        const chunkText = `[${sec.type}] ${slice}`;
        chunks.push({
          rootDomain: page.rootDomain,
          pageUrl: sec.url || page.url,
          chunkText,
          chunkHash: hashChunkText(chunkText),
        });
      }
      if (end >= text.length) break;
      let nextStart = Math.max(start + 1, end - overlap);
      if (nextStart > 0 && nextStart < text.length && text[nextStart - 1] !== ' ') {
        const nextSpace = text.indexOf(' ', nextStart);
        if (nextSpace !== -1 && nextSpace < end) {
          nextStart = nextSpace + 1;
        }
      }
      start = nextStart;
    }
  }

  return chunks.slice(0, maxChunks);
}

function parseRetryDelayMs(err, defaultMs) {
  const msg = err?.message || '';
  const m = msg.match(/"retryDelay"\s*:\s*"(\d+)s"|retry in (\d+(?:\.\d+)?)s/i);
  if (m) {
    const secs = parseFloat(m[1] || m[2]);
    if (!Number.isNaN(secs) && secs > 0) {
      return Math.min(65000, Math.ceil(secs * 1000) + 1500);
    }
  }
  return defaultMs;
}

async function callGeminiEmbedBatch(texts, taskType = 'RETRIEVAL_DOCUMENT', attempt = 1) {
  if (!llmProvider.ai) {
    throw new Error('GEMINI_API_KEY is required for Gemini embeddings');
  }
  if (!Array.isArray(texts) || texts.length === 0) return [];

  try {
    const res = await llmProvider.ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType,
      },
    });
    const list = (res.embeddings || []).map((e) => e?.values);
    if (list.length !== texts.length || list.some((v) => !Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS)) {
      throw new Error(`Unexpected batch embedding response: got ${list.length}/${texts.length}`);
    }
    return list;
  } catch (err) {
    const msg = err?.message || '';
    if (attempt < 6 && (msg.includes('429') || msg.includes('503') || msg.includes('RESOURCE_EXHAUSTED'))) {
      const waitMs = parseRetryDelayMs(err, 1500 * Math.pow(2, attempt - 1));
      await new Promise((r) => setTimeout(r, waitMs));
      return callGeminiEmbedBatch(texts, taskType, attempt + 1);
    }
    throw err;
  }
}

async function callGeminiEmbed(text, taskType = 'RETRIEVAL_DOCUMENT') {
  const [vec] = await callGeminiEmbedBatch([text], taskType);
  return vec;
}

/**
 * Embeds and persists crawler_chunks for each crawled page.
 * Reuses existing embeddings from crawler_chunks by chunk_hash so each unique chunk is embedded once.
 */
async function indexCrawledPagesToChunks(pages) {
  const cfg = getCrawlerConfig();
  let totalChunks = 0;
  let cacheHits = 0;
  let geminiEmbedCalls = 0;

  for (const page of pages) {
    const chunks = chunkDomainPage(page, cfg.maxChunksPerDomain);
    if (chunks.length === 0) continue;

    // Check existing chunks for this rootDomain first
    const existingForDomain = await db
      .select({
        chunkHash: crawlerChunks.chunkHash,
        embedding: crawlerChunks.embedding,
      })
      .from(crawlerChunks)
      .where(eq(crawlerChunks.rootDomain, page.rootDomain));

    const newHashes = chunks.map((c) => c.chunkHash);
    const existingHashSet = new Set(existingForDomain.map((e) => e.chunkHash));
    const exactMatch =
      existingForDomain.length === chunks.length &&
      newHashes.every((h) => existingHashSet.has(h) && existingForDomain.find((e) => e.chunkHash === h)?.embedding?.length === EMBEDDING_DIMENSIONS);

    if (exactMatch) {
      totalChunks += chunks.length;
      cacheHits += chunks.length;
      continue;
    }

    // Look up cached embeddings by chunk_hash across crawler_chunks
    const cachedRows = await db
      .select({
        chunkHash: crawlerChunks.chunkHash,
        embedding: crawlerChunks.embedding,
      })
      .from(crawlerChunks)
      .where(inArray(crawlerChunks.chunkHash, newHashes));

    const cachedByHash = new Map();
    for (const row of cachedRows) {
      if (Array.isArray(row.embedding) && row.embedding.length === EMBEDDING_DIMENSIONS) {
        cachedByHash.set(row.chunkHash, row.embedding);
      }
    }

    const uncached = [];
    for (const chunk of chunks) {
      if (!cachedByHash.has(chunk.chunkHash) && !uncached.some((u) => u.chunkHash === chunk.chunkHash)) {
        uncached.push(chunk);
      }
    }

    if (uncached.length > 0) {
      geminiEmbedCalls++;
      const vectors = await callGeminiEmbedBatch(
        uncached.map((c) => c.chunkText),
        'RETRIEVAL_DOCUMENT'
      );
      uncached.forEach((c, idx) => {
        cachedByHash.set(c.chunkHash, vectors[idx]);
      });
    }

    const prepared = chunks.map((chunk) => {
      if (!uncached.some((u) => u.chunkHash === chunk.chunkHash)) {
        cacheHits++;
      }
      return {
        ...chunk,
        embedding: cachedByHash.get(chunk.chunkHash),
      };
    });

    // Replace domain chunks atomically inside a transaction
    await db.transaction(async (tx) => {
      await tx.delete(crawlerChunks).where(eq(crawlerChunks.rootDomain, page.rootDomain));
      await tx.insert(crawlerChunks).values(
        prepared.map((c) => ({
          rootDomain: c.rootDomain,
          pageUrl: c.pageUrl,
          chunkText: c.chunkText,
          chunkHash: c.chunkHash,
          embedding: c.embedding,
          crawledAt: new Date(),
        }))
      );
    });

    totalChunks += prepared.length;
  }

  return { totalChunks, cacheHits, geminiEmbedCalls };
}

/**
 * Builds ICP query text strictly from businessProfile and icpProfile (no knowledge_base docs).
 */
function buildIcpQueryText(businessProfile, icpProfile) {
  const industries = Array.isArray(icpProfile?.targetIndustries) ? icpProfile.targetIndustries.join(', ') : '';
  const roles = Array.isArray(icpProfile?.targetRoles) ? icpProfile.targetRoles.join(', ') : '';
  const sizes = Array.isArray(icpProfile?.companySize) ? icpProfile.companySize.join(', ') : '';
  const painPoints = Array.isArray(icpProfile?.painPoints) ? icpProfile.painPoints.join('; ') : '';

  return [
    `Seller: ${businessProfile?.companyName || ''}`,
    `Industry: ${businessProfile?.industry || ''}`,
    `Value Proposition: ${businessProfile?.valueProposition || ''}`,
    `Product: ${businessProfile?.productDescription || ''}`,
    `Target Audience: ${businessProfile?.targetAudience || ''}`,
    `Geography: ${businessProfile?.region || ''}`,
    `ICP Persona: ${icpProfile?.title || ''}`,
    industries ? `Target Industries: ${industries}` : '',
    roles ? `Target Roles: ${roles}` : '',
    sizes ? `Company Sizes: ${sizes}` : '',
    painPoints ? `Pain Points: ${painPoints}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function embedIcpProfile(businessProfile, icpProfile) {
  const icpText = buildIcpQueryText(businessProfile, icpProfile);
  const hash = hashChunkText(icpText);
  if (icpEmbeddingCache.has(hash)) {
    return { icpText, embedding: icpEmbeddingCache.get(hash), cached: true };
  }
  const embedding = await callGeminiEmbed(icpText, 'RETRIEVAL_QUERY');
  icpEmbeddingCache.set(hash, embedding);
  return { icpText, embedding, cached: false };
}

/**
 * Single retrieval/ranking entrypoint over crawler_chunks (cosine similarity in JS).
 */
async function searchChunks(icpEmbedding, { rootDomains = null, limitPerDomain = 4 } = {}) {
  let rows;
  if (Array.isArray(rootDomains) && rootDomains.length > 0) {
    rows = await db
      .select()
      .from(crawlerChunks)
      .where(inArray(crawlerChunks.rootDomain, rootDomains));
  } else {
    rows = await db.select().from(crawlerChunks);
  }

  const byDomainMap = new Map();
  for (const row of rows) {
    if (!Array.isArray(row.embedding) || row.embedding.length !== EMBEDDING_DIMENSIONS) continue;
    const sim = cosineSimilarity(icpEmbedding, row.embedding);
    const entry = {
      id: row.id,
      rootDomain: row.rootDomain,
      pageUrl: row.pageUrl,
      chunkText: row.chunkText,
      chunkHash: row.chunkHash,
      similarity: sim,
    };

    if (!byDomainMap.has(row.rootDomain)) {
      byDomainMap.set(row.rootDomain, []);
    }
    byDomainMap.get(row.rootDomain).push(entry);
  }

  const byDomain = [];
  for (const [rootDomain, domainChunks] of byDomainMap.entries()) {
    domainChunks.sort((a, b) => b.similarity - a.similarity);
    const topChunks = domainChunks.slice(0, limitPerDomain);
    const maxSimilarity = topChunks[0]?.similarity || 0;
    const avgTopSimilarity =
      topChunks.reduce((acc, c) => acc + c.similarity, 0) / Math.max(1, topChunks.length);

    byDomain.push({
      rootDomain,
      maxSimilarity: Number(maxSimilarity.toFixed(4)),
      avgTopSimilarity: Number(avgTopSimilarity.toFixed(4)),
      topChunks,
    });
  }

  byDomain.sort((a, b) => b.maxSimilarity - a.maxSimilarity);
  return byDomain;
}

module.exports = {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  chunkDomainPage,
  indexCrawledPagesToChunks,
  buildIcpQueryText,
  embedIcpProfile,
  searchChunks,
  cosineSimilarity,
};
