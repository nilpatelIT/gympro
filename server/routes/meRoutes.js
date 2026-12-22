const express = require("express");
const c = require("../controllers/meController");
const i = require("../controllers/myInsightsController");
const coach = require("../controllers/coachController");
const { protect, authorize } = require("../middleware/auth");
const dc = require("../controllers/dietController");
const ma = require("../controllers/memberAssistantController");
const pg = require("../controllers/progressController");
const wt = require("../controllers/weightController");
const ml = require("../controllers/mealLogController");

const router = express.Router();
router.use(protect, authorize("member"));

router.get("/overview", c.getOverview);
router.put("/profile", c.updateProfile);
router.get("/progress", pg.mine);

router.get("/attendance", i.getAttendance);
router.get("/attendance/heatmap", i.getHeatmap);
router.get("/insights", i.getInsights);
router.get("/coach", coach.getCoach);
router.get("/diet", dc.getDiet);
router.put("/diet-profile", dc.saveProfile);
router.post("/assistant/chat", ma.chat);
router.post("/meal-photo", ml.analyze);
router.get("/meal-log", ml.today);
router.post("/meal-log", ml.save);
router.delete("/meal-log/:id", ml.remove);

router.get("/weight", wt.get);
router.post("/weight", wt.weighIn);
router.put("/weight-goal", wt.setGoal);

module.exports = router;