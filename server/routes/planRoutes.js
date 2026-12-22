const express = require("express");
const c = require("../controllers/planController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

router.get("/", protect, c.getPlans); // any logged-in user
router.post("/", protect, authorize("admin"), c.createPlan);
router.route("/:id").put(protect, authorize("admin"), c.updatePlan).delete(protect, authorize("admin"), c.deletePlan);

module.exports = router;
