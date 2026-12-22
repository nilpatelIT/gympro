const express = require("express");
const c = require("../controllers/enquiryController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.route("/").get(c.getEnquiries).post(c.createEnquiry);
router.route("/:id").put(c.updateEnquiry).delete(c.deleteEnquiry);
router.post("/:id/followups", c.addFollowUp);
router.post("/:id/convert", c.convertEnquiry);

module.exports = router;