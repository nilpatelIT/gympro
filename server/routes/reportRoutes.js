const express = require("express");
const c = require("../controllers/reportController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.get("/finance", c.financeReport);
router.get("/members", c.membersReport);
router.get("/attendance", c.attendanceReport);

module.exports = router;