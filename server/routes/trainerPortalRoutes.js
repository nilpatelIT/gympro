const express = require("express");
const c = require("../controllers/trainerPortalController");
const t = require("../controllers/templateController");
const sg = require("../controllers/suggestionController");
const { protect, authorize } = require("../middleware/auth");
const dc = require("../controllers/dietController");
const pg = require("../controllers/progressController");
const ta = require("../controllers/trainerAssistantController");

const router = express.Router();
router.use(protect, authorize("trainer"));

router.get("/summary", c.getSummary);
router.post("/assistant/chat", ta.chat);

router.get("/inbox", c.getInbox);

router.get("/members", c.getMyMembers);
router.get("/members/:id", c.getMemberDetail);
router.post("/plans", c.createPlan);
router.route("/plans/:id").put(c.updatePlan).delete(c.deletePlan);
router.get("/members/:id/progress", pg.forTrainer);
router.get("/suggestions", sg.listSuggestions);
router.post("/suggestions/approve-all", sg.approveAll);
router.post("/suggestions/:id/decision", sg.decide);

router.get("/meal-plans", dc.listMealPlans);
router.post("/meal-plans/:id/decision", dc.decideMealPlan);
router.post("/meal-plans/:id/regenerate", dc.regenerateMealPlan);

router.route("/templates").get(t.getTemplates).post(t.createTemplate);
router.route("/templates/:id").put(t.updateTemplate).delete(t.deleteTemplate);
module.exports = router;