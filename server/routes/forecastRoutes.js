const express = require("express");
const c = require("../controllers/forecastController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin", "trainer", "member"));

router.get("/crowd", c.getCrowdForecast);

module.exports = router;