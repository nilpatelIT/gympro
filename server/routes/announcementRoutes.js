const express = require("express");
const c = require("../controllers/announcementController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect);

router.get("/active", c.active); // members and trainers see the banner

router.use(authorize("admin"));
router.route("/").get(c.list).post(c.create);
router.delete("/:id", c.remove);
router.get("/:id/recipients", c.recipients);
router.post("/:id/sent", c.markSent);

module.exports = router;