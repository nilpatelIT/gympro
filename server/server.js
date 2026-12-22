require("dotenv").config();
const connectDB = require("./config/db");
const app = require("./app");
const aiUsage = require("./services/aiUsage");

const PORT = process.env.PORT || 5000;

connectDB().then(async () => {
  await aiUsage.load(); // pick up today's AI counters from before the restart
  app.listen(PORT, () => console.log(`GymPro API running on http://localhost:${PORT}`));
});

// Render sends SIGTERM on every deploy: save the last AI counters before exiting
process.on("SIGTERM", async () => {
  await aiUsage.flush();
  process.exit(0);
});