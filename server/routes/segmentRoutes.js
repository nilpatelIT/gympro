const express = require("express");
const c = require("../controllers/segmentController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.get("/", c.getSegments);

module.exports = router;