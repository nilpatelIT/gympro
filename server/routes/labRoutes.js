const express = require("express");
const c = require("../controllers/labController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));
router.get("/", c.getModelLab);

module.exports = router;