const { pgTable, serial, text, timestamp, integer, date, bigint, primaryKey, check, jsonb, doublePrecision, boolean, real, index, uniqueIndex } = require('drizzle-orm/pg-core');
const { sql } = require('drizzle-orm');

// 1. Users Table
const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  googleId: text('google_id').unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Workspaces Table
const workspaces = pgTable('workspaces', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  icpSegments: jsonb('icp_segments'),
  ownerId: integer('owner_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Workspace Members Table
const workspaceMembers = pgTable('workspace_members', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  role: text('role').notNull().default('owner'), // 'owner', 'admin', 'member'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Business Profiles Table
const businessProfiles = pgTable('business_profiles', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  companyName: text('company_name').notNull(),
  industry: text('industry'),
  valueProposition: text('value_proposition'),
  productDescription: text('product_description'),
  targetAudience: text('target_audience'),
  typicalCustomer: text('typical_customer'),
  typicalDealSize: text('typical_deal_size'),
  websiteUrl: text('website_url'),
  siteSummary: text('site_summary'),
  region: text('region'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 5. ICP Profiles Table
const icpProfiles = pgTable('icp_profiles', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  businessProfileId: integer('business_profile_id').references(() => businessProfiles.id).notNull(),
  title: text('title').notNull(),
  targetIndustries: jsonb('target_industries'),
  targetRoles: jsonb('target_roles'),
  companySize: jsonb('company_size'),
  painPoints: jsonb('pain_points'),
  criteria: jsonb('criteria'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. Knowledge Base Table (For RAG vector & semantic retrieval)
const knowledgeBase = pgTable('knowledge_base', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id),
  category: text('category').default('general'), // 'industry', 'framework', 'objection', 'winning_emails'
  title: text('title'),
  content: text('content').notNull(),
  metadata: jsonb('metadata'),
  embedding: jsonb('embedding'), // Array of floats
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Scored Prospects / CRM Table
const crmProspects = pgTable('crm_prospects', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  icpProfileId: integer('icp_profile_id').references(() => icpProfiles.id).notNull(),
  companyName: text('company_name').notNull(),
  ownerName: text('owner_name'),
  companySize: text('company_size'),
  websiteLink: text('website_link'),
  industry: text('industry'),
  location: text('location'),
  contactName: text('contact_name'),
  contactTitle: text('contact_title'),
  contactEmail: text('contact_email'),
  contactLinkedin: text('contact_linkedin'),
  evidence: jsonb('evidence'), // Quotes, signals, reasons
  signals: jsonb('signals'),   // Growth signals (funding, hiring, tech stack)
  status: text('status').notNull().default('New'), // 'New', 'Contacted', 'Qualified', 'Meeting Booked', 'Replied', 'Unresponsive'
  fitScore: integer('fit_score'),
  fitReasons: jsonb('fit_reasons'),
  segmentKey: text('segment_key'),
  score: integer('score').default(0), // Fit & Intent score (0-100)
  source: text('source').default('gemini'), // 'gemini' | 'openai' | 'scraper'
  domain: text('domain'),
  emailVerified: boolean('email_verified'),
  icpScore: real('icp_score'),
  crawledAt: timestamp('crawled_at'),
  lastVerifiedAt: timestamp('last_verified_at'),
  freshnessStatus: text('freshness_status'), // 'fresh' | 'aging' | 'stale'
  contentHash: text('content_hash'),
  signalDetails: jsonb('signal_details'), // [{ type, text, source_url, detected_at, expires_at }]
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('crm_prospects_workspace_domain_uidx')
    .on(table.workspaceId, table.domain)
    .where(sql`${table.domain} IS NOT NULL`),
  uniqueIndex('crm_manual_content_unique')
    .on(table.workspaceId, table.contentHash)
    .where(sql`${table.source} = 'manual'`),
]);

// 8. Generated Cold Outreach Emails Table
const emails = pgTable('emails', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  prospectId: integer('prospect_id').references(() => crmProspects.id).notNull(),
  icpProfileId: integer('icp_profile_id').references(() => icpProfiles.id),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  framework: text('framework').default('PAS'), // 'PAS' (Problem-Agitate-Solve), 'Observation-Insight-Value', 'Case-Study'
  status: text('status').notNull().default('Draft'), // 'Draft', 'Approved', 'Sent', 'Replied'
  sentAt: timestamp('sent_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 9. AI Agent Runs & Observability Logs Table (Docs requirement 26 & 43)
const aiRuns = pgTable('ai_runs', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id),
  agentName: text('agent_name').notNull(), // 'ICP Agent', 'Research Agent', 'Signal Detector', 'Email Generator'
  promptVersion: text('prompt_version').default('v1.0'),
  inputData: jsonb('input_data'),
  outputData: jsonb('output_data'),
  model: text('model').default('gemini-2.5-flash'),
  tokensUsed: integer('tokens_used'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Crawler Runs Table (workspace-scoped discovery/crawl runs)
const crawlerRuns = pgTable('crawler_runs', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  icpProfileId: integer('icp_profile_id').references(() => icpProfiles.id).notNull(),
  status: text('status').notNull().default('queued'), // 'queued', 'running', 'completed', 'failed'
  seedConfig: jsonb('seed_config'),
  counters: jsonb('counters'), // { seeded, crawled, extracted, verified, scored, published, rejected }
  error: text('error'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  finishedAt: timestamp('finished_at'),
}, (table) => [
  index('crawler_runs_workspace_idx').on(table.workspaceId),
]);

// 11. Crawler Pages Table (global public web page cache keyed by root domain)
const crawlerPages = pgTable('crawler_pages', {
  id: serial('id').primaryKey(),
  rootDomain: text('root_domain').notNull().unique(),
  url: text('url').notNull(),
  companyName: text('company_name'),
  title: text('title'),
  hqLocation: text('hq_location'),
  cleanText: text('clean_text'),
  textLength: integer('text_length'),
  language: text('language'),
  httpStatus: integer('http_status'),
  emails: jsonb('emails'),
  phones: jsonb('phones'),
  socialLinks: jsonb('social_links'),
  signals: jsonb('signals'),
  contentHash: text('content_hash'),
  etag: text('etag'),
  lastModified: text('last_modified'),
  crawledAt: timestamp('crawled_at').defaultNow().notNull(),
});

// 12. Crawler Chunks Table (jsonb 768-dim embeddings; ranked by cosine similarity in JS)
const crawlerChunks = pgTable('crawler_chunks', {
  id: serial('id').primaryKey(),
  rootDomain: text('root_domain').notNull(),
  pageUrl: text('page_url').notNull(),
  chunkText: text('chunk_text').notNull(),
  chunkHash: text('chunk_hash').notNull(),
  embedding: jsonb('embedding'),
  crawledAt: timestamp('crawled_at').defaultNow().notNull(),
}, (table) => [
  index('crawler_chunks_root_domain_idx').on(table.rootDomain),
]);

// 13. Crawler Rejections Table (workspace-scoped audit log of rejected domains)
const crawlerRejections = pgTable('crawler_rejections', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id).notNull(),
  runId: integer('run_id').references(() => crawlerRuns.id),
  rootDomain: text('root_domain').notNull(),
  reason: text('reason').notNull(),
  score: real('score'),
  details: jsonb('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('crawler_rejections_workspace_run_idx').on(table.workspaceId, table.runId),
]);

const llmUsage = pgTable('llm_usage', {
  day: date('day').notNull(),
  provider: text('provider').notNull(),
  requests: integer('requests').notNull().default(0),
  inputTokens: bigint('input_tokens', { mode: 'number' }).notNull().default(0),
  outputTokens: bigint('output_tokens', { mode: 'number' }).notNull().default(0),
  quotaExhausted: boolean('quota_exhausted').notNull().default(false),
}, (table) => [primaryKey({ columns: [table.day, table.provider] })]);

const llmCache = pgTable('llm_cache', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

const leadFeedback = pgTable('lead_feedback', {
  leadId: integer('lead_id').notNull().references(() => crmProspects.id, { onDelete: 'cascade' }),
  action: text('action').notNull(),
}, (table) => [
  primaryKey({ columns: [table.leadId, table.action] }),
  check('lead_feedback_outcome_check', sql`${table.action} IN ('opened', 'contacted', 'replied', 'won', 'lost', 'bad_fit')`),
]);

const rawOpportunities = pgTable('raw_opportunities', {
  id: serial('id').primaryKey(),
  workspaceId: integer('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  source: text('source').notNull(),
  contentHash: text('content_hash').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [uniqueIndex('opportunity_content_unique').on(table.workspaceId, table.contentHash)]);

module.exports = {
  rawOpportunities,
  llmUsage,
  llmCache,
  leadFeedback,
  users,
  workspaces,
  workspaceMembers,
  businessProfiles,
  icpProfiles,
  knowledgeBase,
  crmProspects,
  emails,
  aiRuns,
  crawlerRuns,
  crawlerPages,
  crawlerChunks,
  crawlerRejections,
};
