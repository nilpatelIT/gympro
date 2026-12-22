const express = require("express");
const c = require("../controllers/financeController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.get("/summary", c.getSummary);

module.exports = router;