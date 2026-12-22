const express = require('express');
const router = express.Router();
const crmController = require('../controllers/crmController');
const manual = require('../controllers/manualIntakeController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.use(requireAuth);

// GET /api/v1/crm/leads (all workspace leads)
router.get('/leads', crmController.getAllLeads);
router.post('/intake', validate(manual.intakeSchema), manual.intake);
router.post('/prospect/:id/feedback', validate(crmController.feedbackSchema), crmController.recordFeedback);

// GET /api/v1/crm/icp/:icpId (leads filtered by ICP)
router.get('/icp/:icpId', crmController.getLeadsByIcp);

// PATCH /api/v1/crm/prospect/:id/status (update pipeline status)
router.patch('/prospect/:id/status', validate(crmController.updateStatusSchema), crmController.updateLeadStatus);

// DELETE /api/v1/crm/prospect/:id (delete single lead)
router.delete('/prospect/:id', crmController.deleteLead);

// DELETE /api/v1/crm/leads (delete all workspace leads, optional ?icpId=)
router.delete('/leads', crmController.deleteAllLeads);

module.exports = router;
