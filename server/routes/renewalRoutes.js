const express = require("express");
const c = require("../controllers/renewalController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("member"));

router.post("/order", c.createOrder);
router.post("/verify", c.verifyPayment);

module.exports = router;