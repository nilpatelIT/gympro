const express = require("express");
const c = require("../controllers/trainerController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.route("/").get(c.getTrainers).post(c.createTrainer);
router.route("/:id").get(c.getTrainer).put(c.updateTrainer).delete(c.deleteTrainer);

module.exports = router;
