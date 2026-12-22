require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const modelsDir = path.join(__dirname, "../models");
fs.readdirSync(modelsDir).forEach((f) => require(path.join(modelsDir, f)));

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection();
    await model.syncIndexes();
  }
  console.log("Collections ready:", Object.keys(mongoose.models).length);
  await mongoose.disconnect();
})();