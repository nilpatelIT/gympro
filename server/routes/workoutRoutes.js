const express = require("express");
const c = require("../controllers/workoutController");
const sg = require("../controllers/suggestionController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("member"));

router.get("/plan", c.getMyPlan);
router.get("/targets", sg.getMyTargets);
router.route("/logs").get(c.getMyLogs).post(c.addLog);
router.delete("/logs/:id", c.deleteLog);

module.exports = router;