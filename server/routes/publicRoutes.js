const express = require("express");
const c = require("../controllers/publicController");

const router = express.Router();
router.get("/landing", c.getLanding);
router.post("/enquiry", c.createEnquiry);

module.exports = router;