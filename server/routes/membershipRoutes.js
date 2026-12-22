const express = require("express");
const c = require("../controllers/membershipController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.route("/").get(c.getMemberships).post(c.createMembership);
router.delete("/:id", c.deleteMembership);

module.exports = router;