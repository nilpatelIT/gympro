// Read-only tools for the TRAINER assistant.
// Every tool is built around ONE trainer, taken from the login token on the server and never from the AI model.
// The member list is always "members assigned to this trainer", so the model cannot reach anyone else.
// No tool changes anything, and no result contains phone numbers, emails or payment amounts.
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Attendance = require("../models/Attendance");
const WorkoutPlan = require("../models/WorkoutPlan");
const WorkoutLog = require("../models/WorkoutLog");
const WorkoutSuggestion = require("../models/WorkoutSuggestion");
const DietPlan = require("../models/DietPlan");
const { buildInbox } = require("./trainerInbox");
const { buildForecast } = require("./weightForecast");
const { buildMemberTools } = require("./memberAssistantTools");
const { escapeRegex } = require("../utils/pagination");

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => (d ? `${new Date(d).getFullYear()}-${pad(new Date(d).getMonth() + 1)}-${pad(new Date(d).getDate())}` : null);
const clampInt = (v, min, max, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// trainer: { _id }
function buildTrainerTools(trainer) {
  const trainerId = trainer._id;
  const myMembers = (extra = "name status") => Member.find({ trainer: trainerId }).select(extra).lean();

  return [
    {
      name: "my_members",
      description:
        "The trainer's assigned members, one row each: name, whether the membership is running, its end date and days left, visits in the last 7 and 30 days, date of the last visit, and whether they have an active workout plan. Optional filters: endsWithinDays (memberships ending soon), notVisitedDays (no visit for at least this many days), noPlan (only members without a workout plan). Use for 'who are my members', 'whose plan ends this week', 'who has not come for 10 days', 'who has no workout plan'.",
      input_schema: {
        type: "object",
        properties: {
          endsWithinDays: { type: "integer", description: "Only members whose running membership ends within this many days (1 to 60)." },
          notVisitedDays: { type: "integer", description: "Only members with no visit for at least this many days (1 to 90)." },
          noPlan: { type: "boolean", description: "Only members without an active workout plan." },
        },
      },
      label: (i) => {
        const f = [];
        if (i.endsWithinDays) f.push(`ending within ${clampInt(i.endsWithinDays, 1, 60, 7)} days`);
        if (i.notVisitedDays) f.push(`no visit for ${clampInt(i.notVisitedDays, 1, 90, 14)}+ days`);
        if (i.noPlan) f.push("no workout plan");
        return `Your members${f.length ? ` (${f.join(", ")})` : ""}`;
      },
      async run(input) {
        const now = new Date();
        const members = await myMembers("name status");
        const ids = members.map((m) => m._id);
        const [memberships, plans, visits] = await Promise.all([
          Membership.find({ member: { $in: ids }, status: { $ne: "Frozen" }, startDate: { $lte: now }, endDate: { $gte: now } }).select("member endDate").lean(),
          WorkoutPlan.find({ member: { $in: ids }, status: "Active" }).select("member").lean(),
          Attendance.aggregate([
            { $match: { member: { $in: ids }, status: { $ne: "Absent" } } },
            {
              $group: {
                _id: "$member",
                last: { $max: "$date" },
                week: { $sum: { $cond: [{ $gte: ["$date", new Date(now.getTime() - 7 * DAY)] }, 1, 0] } },
                month: { $sum: { $cond: [{ $gte: ["$date", new Date(now.getTime() - 30 * DAY)] }, 1, 0] } },
              },
            },
          ]),
        ]);
        const endBy = new Map();
        memberships.forEach((ms) => {
          const k = String(ms.member);
          if (!endBy.has(k) || ms.endDate > endBy.get(k)) endBy.set(k, ms.endDate);
        });
        const planned = new Set(plans.map((p) => String(p.member)));
        const visitBy = new Map(visits.map((v) => [String(v._id), v]));

        let rows = members.map((m) => {
          const id = String(m._id);
          const end = endBy.get(id);
          const v = visitBy.get(id);
          return {
            name: m.name,
            membershipRunning: !!end,
            membershipEnds: ymd(end),
            daysLeft: end ? Math.max(0, Math.ceil((end - now) / DAY)) : null,
            visitsLast7Days: v?.week || 0,
            visitsLast30Days: v?.month || 0,
            lastVisit: ymd(v?.last),
            daysSinceLastVisit: v?.last ? Math.floor((now - v.last) / DAY) : null,
            hasWorkoutPlan: planned.has(id),
          };
        });
        if (input.endsWithinDays) {
          const n = clampInt(input.endsWithinDays, 1, 60, 7);
          rows = rows.filter((r) => r.daysLeft !== null && r.daysLeft <= n).sort((a, b) => a.daysLeft - b.daysLeft);
        }
        if (input.notVisitedDays) {
          const n = clampInt(input.notVisitedDays, 1, 90, 14);
          rows = rows.filter((r) => r.membershipRunning && (r.daysSinceLastVisit === null || r.daysSinceLastVisit >= n));
        }
        if (input.noPlan) rows = rows.filter((r) => r.membershipRunning && !r.hasWorkoutPlan);
        return { totalAssigned: members.length, matching: rows.length, members: rows.slice(0, 40), note: rows.length > 40 ? "Only the first 40 are shown." : undefined };
      },
    },
    {
      name: "needs_attention",
      description:
        "The trainer's priority inbox: members who need a call or action today, most urgent first, each with the reasons (membership ending, regular member gone quiet, never visited, stalled lift, no workout plan, weight moving the wrong way) and a suggested action. Use for 'who needs my attention', 'who should I call today', 'who is at risk of leaving'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your priority inbox",
      async run() {
        const now = new Date();
        const members = await Member.find({ trainer: trainerId, status: "Active" }).select("name bodyMetrics goalWeight").lean();
        const ids = members.map((m) => m._id);
        const [memberships, plans, visits, logs] = await Promise.all([
          Membership.find({ member: { $in: ids }, status: { $ne: "Frozen" }, startDate: { $lte: now }, endDate: { $gte: now } }).select("member endDate").lean(),
          WorkoutPlan.find({ member: { $in: ids }, status: "Active" }).select("member").lean(),
          Attendance.aggregate([
            { $match: { member: { $in: ids }, status: { $ne: "Absent" } } },
            { $group: { _id: "$member", last: { $max: "$date" }, month: { $sum: { $cond: [{ $gte: ["$date", new Date(now.getTime() - 30 * DAY)] }, 1, 0] } } } },
          ]),
          WorkoutLog.find({ member: { $in: ids }, date: { $gte: new Date(now.getTime() - 28 * DAY) } }).select("member exercise weight reps date").lean(),
        ]);
        const endBy = new Map();
        memberships.forEach((ms) => {
          const k = String(ms.member);
          if (!endBy.has(k) || ms.endDate > endBy.get(k)) endBy.set(k, ms.endDate);
        });
        const logsBy = new Map();
        logs.forEach((l) => {
          const k = String(l.member);
          if (!logsBy.has(k)) logsBy.set(k, []);
          logsBy.get(k).push(l);
        });
        const forecastBy = new Map(members.map((m) => [String(m._id), buildForecast({ bodyMetrics: m.bodyMetrics, goalWeight: m.goalWeight, now })]));
        const items = buildInbox({
          members,
          endBy,
          lastVisit: new Map(visits.map((v) => [String(v._id), v.last])),
          visits30: new Map(visits.map((v) => [String(v._id), v.month])),
          planned: new Set(plans.map((p) => String(p.member))),
          logsBy,
          forecastBy,
          now,
        });
        return { activeMembers: members.length, needingAttention: items.length, items: items.slice(0, 15).map((i) => ({ name: i.name, urgency: i.level, reasons: i.reasons })) };
      },
    },
    {
      name: "member_report",
      description:
        "A detailed look at ONE of the trainer's members, found by name: membership and trainer, visits and streaks, badges, workout plan, approved lift targets and recent logged sets. Only works for members assigned to this trainer. Use for 'how is Riya doing', 'show me Raj's workout plan', 'when did Kunal last train'.",
      input_schema: {
        type: "object",
        properties: { name: { type: "string", description: "Full or partial member name." } },
        required: ["name"],
      },
      label: (i) => `Report: ${String(i.name || "").slice(0, 40)}`,
      async run(input) {
        const q = String(input.name || "").trim().slice(0, 60);
        if (!q) return { error: "Give a member name." };
        const found = await Member.find({ trainer: trainerId, name: { $regex: escapeRegex(q), $options: "i" } }).select("name joinDate").limit(5).lean();
        if (!found.length) return { error: `No member named "${q}" is assigned to you.` };
        if (found.length > 1) return { error: "More than one member matches. Ask which one.", matches: found.map((m) => m.name) };

        const m = found[0];
        const tools = new Map(buildMemberTools({ _id: m._id, joinDate: m.joinDate }).map((t) => [t.name, t]));
        const run = async (n, args = {}) => {
          try {
            return await tools.get(n).run(args);
          } catch {
            return { error: "This lookup failed." };
          }
        };
        const [membership, attendance, plan, targets, recent] = await Promise.all([
          run("my_membership"),
          run("my_attendance"),
          run("my_workout_plan"),
          run("my_targets"),
          run("my_recent_workouts", { days: 14 }),
        ]);
        delete membership.recentPayments; // trainers do not need payment amounts
        delete membership.note;
        for (const k of ["current", "latestExpired"]) if (membership[k]) delete membership[k].amountRupees;
        return { member: m.name, membership, attendance, workoutPlan: plan, approvedTargets: targets, recentWorkouts: recent };
      },
    },
    {
      name: "pending_approvals",
      description:
        "What is waiting for the trainer to approve: AI lift suggestions (member, exercise, increase/maintain/deload, target weight) and the number of AI meal plans waiting. Use for 'what do I need to approve', 'any pending suggestions'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your pending approvals",
      async run() {
        const [lifts, mealCount, members] = await Promise.all([
          WorkoutSuggestion.find({ trainer: trainerId, status: "Pending" }).sort({ createdAt: -1 }).limit(25).lean(),
          DietPlan.countDocuments({ trainer: trainerId, status: "Pending" }),
          myMembers("name"),
        ]);
        const nameBy = new Map(members.map((m) => [String(m._id), m.name]));
        return {
          pendingMealPlans: mealCount,
          pendingLiftSuggestions: lifts.length,
          lifts: lifts.map((s) => ({
            member: nameBy.get(String(s.member)) || "Member",
            exercise: s.exercise,
            action: s.action,
            lastWeightKg: s.lastWeight ?? null,
            targetWeightKg: s.targetWeight,
            targetReps: s.targetReps ?? null,
            confidence: s.confidence || null,
          })),
          note: "Approve them on the AI suggestions and Meal plans pages. The assistant cannot approve for you.",
        };
      },
    },
  ];
}

module.exports = { buildTrainerTools };