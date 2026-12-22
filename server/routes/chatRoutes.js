const express = require("express");
const c = require("../controllers/chatController");
const { protect } = require("../middleware/auth");

const router = express.Router();
router.use(protect);

router.get("/", c.list);
router.post("/", c.create);
router.get("/:id", c.get);
router.put("/:id", c.update);
router.delete("/:id", c.remove);

module.exports = router;