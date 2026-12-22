const { and, eq, desc, isNull } = require('drizzle-orm');
const { db } = require('../db');
const { icpProfiles, businessProfiles, crmProspects, rawOpportunities } = require('../db/schema');
const { successResponse, errorResponse } = require('../utils/response');
const { cached } = require('../services/llmCache');
const { isQuotaError, runUsage } = require('../services/llmBudget');
const llm = require('../services/llm');
const { intakeSchema, parseRows, scoreNeed } = require('../services/manualIntake');

const { collect, rank, assess } = require('../services/opportunities');

async function intake(req, res, next) {
  let rows;
  try {
    rows = req.body.action === 'browse' ? [] : collect({ source: 'manual', read: parseRows }, req.body);
  } catch (error) {
    return errorResponse(res, 'INTAKE_INVALID', error.message, 400);
  }
  try {
    const { workspaceId } = req;
    const { icpId, save } = req.body;
    const [match] = await db.select({ icp: icpProfiles, profile: businessProfiles }).from(icpProfiles)
      .innerJoin(businessProfiles, eq(icpProfiles.businessProfileId, businessProfiles.id))
      .where(and(eq(icpProfiles.id, icpId), eq(icpProfiles.workspaceId, workspaceId), eq(businessProfiles.workspaceId, workspaceId)));
    if (!match) return errorResponse(res, 'NOT_FOUND', 'Select an ICP from this workspace.', 404);

    const usage = { requests_used: 0, input_tokens: 0, output_tokens: 0 };
    if (req.body.action === 'browse') {
      const available = await db.select({ id: rawOpportunities.id, payload: rawOpportunities.payload, source: rawOpportunities.source })
        .from(rawOpportunities).leftJoin(crmProspects, and(
          eq(crmProspects.workspaceId, workspaceId), eq(crmProspects.contentHash, rawOpportunities.contentHash)))
        .where(and(eq(rawOpportunities.workspaceId, workspaceId), isNull(crmProspects.id)))
        .orderBy(desc(rawOpportunities.id)).limit(200);
      const items = rank(available, match).map(({ payload, source, similarity }, i) => ({
        row: i + 1, status: 'stored', payload, source,
        message: similarity ? 'Keyword match only. Check the original request.' : 'No matching service terms.',
      }));
      return successResponse(res, { items, usage });
    }
    const items = rows.map((_, i) => ({ row: i + 1 }));
    const pending = [];
    const seen = new Set();
    for (const [index, entry] of rows.entries()) {
      const result = items[index];
      const key = entry.contentHash;
      const where = and(eq(crmProspects.workspaceId, workspaceId), eq(crmProspects.source, entry.source), eq(crmProspects.contentHash, key));
      if (seen.has(key) || (await db.select({ id: crmProspects.id }).from(crmProspects).where(where).limit(1)).length) {
        result.status = 'duplicate';
        continue;
      }
      seen.add(key);
      if (req.body.action === 'stage') {
        const [stored] = await db.insert(rawOpportunities).values({ workspaceId, ...entry })
          .onConflictDoNothing().returning({ id: rawOpportunities.id });
        result.status = stored ? 'staged' : 'duplicate';
      } else pending.push({ result, key, row: entry.payload });
    }
    if (!pending.length) return successResponse(res, { items, usage });
    const batch = pending.map(p => ({ text: p.row.text }));
    let assessments;
    try {
      assessments = await cached(['manual-batch-v2', workspaceId, batch], 86400000, () =>
        runUsage.run(usage, () => assess(batch, options => llm.generate(options))));
    } catch (error) {
      let message = String(error.message);
      for (const secret of [process.env.GEMINI_API_KEY, process.env.OPENAI_API_KEY]) {
        if (secret) message = message.replaceAll(secret, '[redacted]');
      }
      for (const { result } of pending) {
        result.status = isQuotaError(error) ? 'quota_exhausted' : 'failed';
        result.message = message.slice(0, 400);
      }
      return successResponse(res, { items, usage });
    }
    for (const [index, { result, row, key }] of pending.entries()) {
      const need = assessments.value[index];
      if (!need) { result.status = 'no_evidence'; continue; }
      const score = scoreNeed(need, match.icp, match.profile);
      Object.assign(result, { status: 'preview', need, ...score });
      if (!save) continue;
      const [lead] = await db.insert(crmProspects).values({
        workspaceId, icpProfileId: icpId, source: 'manual', contentHash: key,
        companyName: row.company || 'Unlisted requester', contactEmail: row.email || null,
        location: need.location, score: score.score, fitScore: score.score, fitReasons: score.reasons,
        signals: [need.evidence], evidence: { manual: { ...need, sourceUrl: row.url || null, parts: score.parts } },
      }).onConflictDoNothing().returning({ id: crmProspects.id });
      result.status = lead ? 'saved' : 'duplicate';
      if (lead) result.leadId = lead.id;
    }
    return successResponse(res, { items, usage });
  } catch (error) {
    next(error);
  }
}

module.exports = { intake, intakeSchema };
