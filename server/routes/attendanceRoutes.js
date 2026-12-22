const express = require("express");
const c = require("../controllers/attendanceController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.get("/", c.getAttendance);
router.post("/import", c.importAttendance);

module.exports = router;