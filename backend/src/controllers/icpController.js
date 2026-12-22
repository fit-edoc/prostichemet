const { db } = require('../db');
const { icpProfiles, businessProfiles, workspaces } = require('../db/schema');
const { analyzeProfile } = require('../services/profileAnalyzer');
const researchAgent = require('../services/researchAgent');
const { eq, and, desc } = require('drizzle-orm');
const { successResponse, errorResponse } = require('../utils/response');
const { z } = require('zod');

const generateIcpSchema = z.object({
  businessProfileId: z.number().int().positive('businessProfileId must be a valid ID'),
  autoDiscoverLeads: z.boolean().optional().default(true),
  leadCount: z.number().int().min(1).max(20).optional().default(5),
});

const generateIcp = async (req, res, next) => {
  try {
    const { businessProfileId, autoDiscoverLeads, leadCount } = req.body;

    // 1. Fetch business profile
    const profiles = await db
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessProfileId), eq(businessProfiles.workspaceId, req.workspaceId)));

    if (profiles.length === 0) {
      return errorResponse(res, 'NOT_FOUND', 'Business profile not found in your workspace', 404);
    }
    const profile = profiles[0];

    const [previous] = await db.select().from(icpProfiles)
      .where(and(eq(icpProfiles.workspaceId, req.workspaceId), eq(icpProfiles.businessProfileId, profile.id)))
      .orderBy(desc(icpProfiles.id)).limit(1);
    const { analysis, fingerprint, cacheHit } = await analyzeProfile(req.workspaceId, profile, previous?.criteria);
    const newIcp = await db.transaction(async (tx) => {
      await tx.update(workspaces).set({ icpSegments: analysis.segments }).where(eq(workspaces.id, req.workspaceId));
      if (previous?.criteria?.profileHash === fingerprint) return previous;
      const [record] = await tx.insert(icpProfiles).values({
        workspaceId: req.workspaceId,
        businessProfileId: profile.id,
        title: analysis.title,
        targetIndustries: [...new Set(analysis.segments.map(({ industry }) => industry))],
        targetRoles: analysis.targetRoles,
        companySize: analysis.companySize,
        painPoints: analysis.painPoints,
        criteria: { profileHash: fingerprint, analysis },
      }).returning();
      return record;
    });

    // 4. If autoDiscoverLeads is true, run the autonomous Research Agent
    let discoveredLeads = [];
    let research = null;
    if (autoDiscoverLeads && cacheHit) {
      try {
        ({ leads: discoveredLeads, research } = await researchAgent.conductResearch({
          workspaceId: req.workspaceId,
          icpProfile: newIcp,
          businessProfile: profile,
          leadCount,
        }));
      } catch (researchErr) {
        console.warn('Auto lead research failed:', researchErr.message);
        research = researchErr.research || { status: 'failed', code: researchErr.code || 'RESEARCH_FAILED' };
      }
    }

    return successResponse(res, {
      icp: newIcp,
      discoveredLeads,
      research,
      analysisCacheHit: cacheHit,
      discoveryDeferred: autoDiscoverLeads && !cacheHit,
    }, 201);
  } catch (error) {
    if (error.statusCode === 429 || error.code === 'RESEARCH_RESPONSE_INVALID') {
      return errorResponse(res, error.code, error.message, error.statusCode);
    }
    next(error);
  }
};

const getIcps = async (req, res, next) => {
  try {
    const icps = await db
      .select()
      .from(icpProfiles)
      .where(eq(icpProfiles.workspaceId, req.workspaceId))
      .orderBy(desc(icpProfiles.createdAt));

    return successResponse(res, icps);
  } catch (error) {
    next(error);
  }
};

const getIcpById = async (req, res, next) => {
  try {
    const icpId = parseInt(req.params.id);
    const icps = await db
      .select()
      .from(icpProfiles)
      .where(and(eq(icpProfiles.id, icpId), eq(icpProfiles.workspaceId, req.workspaceId)));

    if (icps.length === 0) {
      return errorResponse(res, 'NOT_FOUND', 'ICP profile not found', 404);
    }

    return successResponse(res, icps[0]);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  generateIcp,
  getIcps,
  getIcpById,
  generateIcpSchema,
};
