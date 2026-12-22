const express = require("express");
const c = require("../controllers/paymentController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.route("/").get(c.getPayments).post(c.createPayment);

module.exports = router;