const express = require("express");
const c = require("../controllers/expenseController");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(protect, authorize("admin"));

router.route("/").get(c.getExpenses).post(c.createExpense);
router.route("/:id").put(c.updateExpense).delete(c.deleteExpense);

module.exports = router;