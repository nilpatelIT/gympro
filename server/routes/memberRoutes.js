const express = require("express");
const c = require("../controllers/memberController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.route("/").get(c.getMembers).post(c.createMember);
router.get("/:id/overview", c.getMemberOverview);
router.route("/:id").get(c.getMember).put(c.updateMember).delete(c.deleteMember);

module.exports = router;
