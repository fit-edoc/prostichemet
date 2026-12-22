const { db } = require('../db');
const { crmProspects, emails } = require('../db/schema');
const { eq, and, desc, inArray, sql } = require('drizzle-orm');
const { successResponse, errorResponse } = require('../utils/response');
const { z } = require('zod');

const updateStatusSchema = z.object({
  status: z.enum(['New', 'Contacted', 'Qualified', 'Meeting Booked', 'Replied', 'Unresponsive', 'Won', 'Bad Fit']),
});

const statusActions = { Contacted: 'contacted', Replied: 'replied', Won: 'won', 'Bad Fit': 'bad_fit' };

async function writeFeedback(tx, leadId, action) {
  if (['won', 'lost', 'bad_fit'].includes(action)) {
    await tx.execute(sql`delete from lead_feedback where lead_id = ${leadId} and action in ('won', 'lost', 'bad_fit')`);
  }
  await tx.execute(sql`insert into lead_feedback (lead_id, action) values (${leadId}, ${action}) on conflict do nothing`);
}

function addDomainMailStatus(lead) {
  return { ...lead, domainHasMx: lead.evidence?.contact?.domainHasMx ?? null };
}

const getLeadsByIcp = async (req, res, next) => {
  try {
    const icpId = parseInt(req.params.icpId);

    const leads = await db
      .select()
      .from(crmProspects)
      .where(and(eq(crmProspects.icpProfileId, icpId), eq(crmProspects.workspaceId, req.workspaceId)))
      .orderBy(desc(sql`coalesce(${crmProspects.fitScore}, ${crmProspects.score}, 0)`), desc(crmProspects.createdAt));

    return successResponse(res, leads.map(addDomainMailStatus));
  } catch (error) {
    next(error);
  }
};

const getAllLeads = async (req, res, next) => {
  try {
    const leads = await db
      .select()
      .from(crmProspects)
      .where(eq(crmProspects.workspaceId, req.workspaceId))
      .orderBy(desc(sql`coalesce(${crmProspects.fitScore}, ${crmProspects.score}, 0)`), desc(crmProspects.createdAt));

    return successResponse(res, leads.map(addDomainMailStatus));
  } catch (error) {
    next(error);
  }
};

const updateLeadStatus = async (req, res, next) => {
  try {
    const leadId = parseInt(req.params.id);
    const { status } = req.body;

    const updated = await db.transaction(async (tx) => {
      const [lead] = await tx.update(crmProspects).set({ status, updatedAt: new Date() })
        .where(and(eq(crmProspects.id, leadId), eq(crmProspects.workspaceId, req.workspaceId))).returning();
      if (lead && statusActions[status]) await writeFeedback(tx, leadId, statusActions[status]);
      return lead;
    });

    if (!updated) {
      return errorResponse(res, 'NOT_FOUND', 'Lead not found in your workspace', 404);
    }

    return successResponse(res, updated);
  } catch (error) {
    next(error);
  }
};

const feedbackSchema = z.object({ action: z.enum(['opened', 'contacted', 'replied', 'won', 'lost', 'bad_fit']) });

async function recordFeedback(req, res, next) {
  try {
    const leadId = Number(req.params.id);
    if (!Number.isSafeInteger(leadId) || leadId <= 0) return errorResponse(res, 'INVALID_INPUT', 'Invalid lead ID', 400);
    const { action } = req.body;
    const found = await db.transaction(async (tx) => {
      const [lead] = await tx.select({ id: crmProspects.id }).from(crmProspects)
        .where(and(eq(crmProspects.id, leadId), eq(crmProspects.workspaceId, req.workspaceId))).for('update');
      if (!lead) return false;
      await writeFeedback(tx, leadId, action);
      const status = Object.keys(statusActions).find((key) => statusActions[key] === action);
      if (status) await tx.update(crmProspects).set({ status, updatedAt: new Date() }).where(eq(crmProspects.id, leadId));
      return true;
    });
    return found
      ? successResponse(res, { action })
      : errorResponse(res, 'NOT_FOUND', 'Lead not found in your workspace', 404);
  } catch (error) {
    next(error);
  }
}

const deleteLead = async (req, res, next) => {
  try {
    const leadId = parseInt(req.params.id, 10);
    if (!Number.isInteger(leadId) || leadId <= 0) {
      return errorResponse(res, 'BAD_REQUEST', 'Invalid lead id', 400);
    }

    await db
      .delete(emails)
      .where(and(eq(emails.prospectId, leadId), eq(emails.workspaceId, req.workspaceId)));

    const [deleted] = await db
      .delete(crmProspects)
      .where(and(eq(crmProspects.id, leadId), eq(crmProspects.workspaceId, req.workspaceId)))
      .returning({ id: crmProspects.id });

    if (!deleted) {
      return errorResponse(res, 'NOT_FOUND', 'Lead not found in your workspace', 404);
    }

    return successResponse(res, { deletedId: deleted.id });
  } catch (error) {
    next(error);
  }
};

const deleteAllLeads = async (req, res, next) => {
  try {
    const icpIdRaw = req.query?.icpId ? parseInt(String(req.query.icpId), 10) : null;
    const whereClause =
      icpIdRaw && Number.isInteger(icpIdRaw)
        ? and(eq(crmProspects.workspaceId, req.workspaceId), eq(crmProspects.icpProfileId, icpIdRaw))
        : eq(crmProspects.workspaceId, req.workspaceId);

    const targetRows = await db
      .select({ id: crmProspects.id })
      .from(crmProspects)
      .where(whereClause);

    if (targetRows.length === 0) {
      return successResponse(res, { deletedCount: 0 });
    }

    const targetIds = targetRows.map((r) => r.id);
    await db
      .delete(emails)
      .where(and(eq(emails.workspaceId, req.workspaceId), inArray(emails.prospectId, targetIds)));

    const deleted = await db
      .delete(crmProspects)
      .where(and(eq(crmProspects.workspaceId, req.workspaceId), inArray(crmProspects.id, targetIds)))
      .returning({ id: crmProspects.id });

    return successResponse(res, { deletedCount: deleted.length });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  recordFeedback,
  feedbackSchema,
  getLeadsByIcp,
  getAllLeads,
  updateLeadStatus,
  deleteLead,
  deleteAllLeads,
  updateStatusSchema,
};
