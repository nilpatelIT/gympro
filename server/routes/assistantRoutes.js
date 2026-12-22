const express = require("express");
const c = require("../controllers/assistantController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.post("/chat", c.chat);
router.get("/usage", c.usage);

module.exports = router;