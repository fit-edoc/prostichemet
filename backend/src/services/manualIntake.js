const { z } = require('zod');
const { createHash } = require('node:crypto');

const clean = (value) => value.normalize('NFC').replace(/\s+/gu, ' ').trim();
const field = (max) => z.string().trim().max(max).default('');
const rowSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  company: field(150),
  email: z.union([z.email().max(250), z.literal('')]).default(''),
  url: field(1000).refine((value) => !value || URL.canParse(value) && /^https?:\/\//i.test(value)),
});
const intakeSchema = z.object({
  icpId: z.number().int().positive(),
  text: z.string().max(2500).optional(),
  csv: z.string().max(20000).optional(),
  action: z.enum(['check', 'stage', 'browse']).default('check'),
  save: z.boolean().default(false),
  company: rowSchema.shape.company,
  email: rowSchema.shape.email,
  url: rowSchema.shape.url,
}).refine(({ text, csv, action, save }) => {
  if (save && action !== 'check') return false;
  if (action === 'browse') return !text && !csv;
  return Boolean(text?.trim()) !== Boolean(csv?.trim());
}, 'Choose a single input and a valid action.');

function parseRows({ text, csv, company, email, url }) {
  if (!csv?.trim()) return [rowSchema.parse({ text: clean(text), company, email, url })];
  const cells = [];
  let row = [], value = '', quoted = false, closed = false;
  const endCell = () => { row.push(value); value = ''; closed = false; };
  for (const character of csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')) {
    if (quoted) {
      if (character === '"') { quoted = false; closed = true; }
      else value += character;
    } else if (character === '"' && closed) {
      value += '"'; quoted = true; closed = false;
    } else if (character === '"' && !value) {
      quoted = true;
    } else if (character === ',') {
      endCell();
    } else if (character === '\n') {
      endCell();
      if (row.some((cell) => cell.trim())) cells.push(row);
      row = [];
    } else {
      if (closed || character === '"') throw new Error('Invalid CSV quoting.');
      value += character;
    }
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  endCell();
  if (row.some((cell) => cell.trim())) cells.push(row);
  const headers = (cells.shift() || []).map((column) => column.trim().toLowerCase());
  if (!headers.includes('text') || headers.some((key) => !['text', 'company', 'email', 'url'].includes(key))
      || new Set(headers).size !== headers.length || cells.length < 1 || cells.length > 5) {
    throw new Error('Use 1 to 5 CSV rows and a text column. Optional columns are company, email and url.');
  }
  return cells.map((columns, index) => {
    const result = rowSchema.safeParse(Object.fromEntries(headers.map((key, i) => [key, columns[i] || ''])));
    if (columns.length !== headers.length || !result.success) throw new Error(`Invalid CSV data on row ${index + 2}.`);
    return { ...result.data, text: clean(result.data.text) };
  });
}

const extraction = z.object({
  service: z.string().trim().min(1).max(200),
  evidence: z.string().trim().min(5).max(700),
  date: z.string().nullish(),
  location: z.string().nullish(),
  budget: z.string().nullish(),
});

function verifyNeed(raw, text) {
  if (raw?.need === null) return null;
  const parsed = extraction.safeParse(raw?.need);
  if (!parsed.success) throw new Error('The AI returned an invalid need assessment.');
  const { service, evidence, date, location, budget } = parsed.data;
  const exact = (value) => value && clean(text).includes(clean(value)) ? clean(value) : null;
  const quote = exact(evidence);
  return quote ? { service, evidence: quote, date: exact(date), location: exact(location) || 'Unknown', budget: exact(budget) } : null;
}

function scoreNeed(need, icp, profile, now = Date.now()) {
  const tokens = (text) => new Set((String(text || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])
    .filter((word) => !['and', 'for', 'the', 'with', 'from', 'that', 'are', 'this', 'our', 'your'].includes(word)));
  const target = tokens([profile.productDescription, profile.valueProposition, ...(icp.painPoints || [])].join(' '));
  const serviceHits = [...tokens(need.service)].filter((word) => target.has(word));
  const industryHits = [...tokens((icp.targetIndustries || []).join(' '))]
    .filter((word) => tokens(need.evidence).has(word));
  const aliases = /\b(?:delhi|noida|gurugram|gurgaon|faridabad|ghaziabad|ncr)\b/i;
  const local = need.location !== 'Unknown' && profile.region &&
    (need.location.toLowerCase().includes(profile.region.toLowerCase()) ||
      (/delhi.*ncr/i.test(profile.region) && aliases.test(need.location)));
  const time = /^\d{4}-\d{2}-\d{2}$/.test(need.date || '') ? Date.parse(need.date) : NaN;
  const age = (now - time) / 86400000;
  const parts = { need: 40 + (need.budget ? 10 : 0), recency: age >= 0 && age <= 30 ? 20 : 0,
    fit: Math.min(15, serviceHits.length * 5) + Math.min(5, industryHits.length * 5) + (local ? 10 : 0) };
  return { score: parts.need + parts.recency + parts.fit, parts,
    reasons: [`Need ${parts.need}/50`, `Recency ${parts.recency}/20`, `ICP fit ${parts.fit}/30`] };
}

function contentKey(text) {
  return 'manual:' + createHash('sha256').update(clean(text).toLowerCase()).digest('hex');
}

module.exports = { intakeSchema, parseRows, verifyNeed, scoreNeed, contentKey };
