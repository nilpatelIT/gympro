const express = require("express");
const c = require("../controllers/churnController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.get("/", c.getChurnRisk);
router.get("/outreach", c.getOutreach);
router.post("/outreach", c.logOutreach);
router.get("/:memberId/whatif", c.getWhatIf);

module.exports = router;