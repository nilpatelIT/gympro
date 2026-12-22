// Read-only tools for the MEMBER assistant ("Ask your coach").
// Every tool is built around ONE member, taken from the login token on the server and never from the AI model,
// so the model cannot ask about anyone else. No tool creates, edits or deletes anything, and no result contains
// phone numbers, emails or any other member's data.
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const Attendance = require("../models/Attendance");
const WorkoutPlan = require("../models/WorkoutPlan");
const WorkoutLog = require("../models/WorkoutLog");
const WorkoutSuggestion = require("../models/WorkoutSuggestion");
const DietPlan = require("../models/DietPlan");
const { computeAttendanceStats } = require("./attendanceStats");
const { computeInsights } = require("./memberInsights");
const { buildCoachReport } = require("./coachReport");
const { keyOf } = require("./liftRecommender");
const { buildCrowdHistory } = require("./crowdHistory");
const { mlPost, MlDown } = require("./churnScoring");
const { effectiveStatus } = require("../utils/dates");

const DAY = 86400000;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => (d ? `${new Date(d).getFullYear()}-${pad(new Date(d).getMonth() + 1)}-${pad(new Date(d).getDate())}` : null);
const fmtHour = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const money = (n) => Math.round(Number(n) || 0);
const clampInt = (v, min, max, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// member: { _id, joinDate }
function buildMemberTools(member) {
  const memberId = member._id;

  return [
    {
      name: "my_membership",
      description:
        "The member's own membership: current or upcoming plan, start and end dates, days left, the latest expired plan if there is no current one, their trainer's name, and their last 5 payments. Use for 'when does my plan end', 'which plan am I on', 'did my payment go through'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your membership and payments",
      async run() {
        const now = new Date();
        const [rows, payments, me] = await Promise.all([
          Membership.find({ member: memberId }).sort({ endDate: -1 }).limit(10).populate("plan", "name durationMonths").lean(),
          Payment.find({ member: memberId }).sort({ paymentDate: -1 }).limit(5).lean(),
          Member.findById(memberId).select("joinDate trainer").populate("trainer", "name specialization").lean(),
        ]);
        const list = rows.map((r) => ({ ...r, status: effectiveStatus(r, now) }));
        const current =
          list.find((r) => r.status === "Active") || list.filter((r) => r.status === "Upcoming").sort((a, b) => a.startDate - b.startDate)[0] || null;
        const latestExpired = current ? null : list.find((r) => r.status === "Expired") || null;

        const show = (r) =>
          r && {
            plan: r.plan?.name || "Plan",
            status: r.status,
            starts: ymd(r.startDate),
            ends: ymd(r.endDate),
            ...(r.status === "Upcoming"
              ? { startsInDays: Math.max(0, Math.ceil((r.startDate - now) / DAY)) }
              : { daysLeft: r.status === "Expired" ? 0 : Math.max(0, Math.ceil((r.endDate - now) / DAY)) }),
            amountRupees: money(r.amount),
          };

        return {
          current: show(current),
          latestExpired: show(latestExpired),
          memberSince: ymd(me?.joinDate),
          trainer: me?.trainer ? { name: me.trainer.name, specialization: me.trainer.specialization || null } : null,
          recentPayments: payments.map((p) => ({ amountRupees: money(p.amount), method: p.method, status: p.status, date: ymd(p.paymentDate) })),
          note: "Members renew from the Home page of the app. The assistant cannot renew or take payments.",
        };
      },
    },
    {
      name: "my_attendance",
      description:
        "The member's own gym visits: total visits, visits this week and this month, current and longest streak, weekly goal, badges earned and their last 5 visit dates. Use for 'how often have I been', 'what is my streak', 'when did I last come'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your gym visits",
      async run() {
        const now = new Date();
        const rows = await Attendance.find({ member: memberId, status: "Present" }).select("date").sort({ date: -1 }).lean();
        const s = computeAttendanceStats(rows.map((r) => r.date), now);
        return {
          totalVisits: s.total,
          visitsThisWeek: s.thisWeek,
          visitsThisMonth: s.thisMonth,
          weeklyGoalVisits: s.weekGoal,
          currentStreakDays: s.currentStreak,
          longestStreakDays: s.longestStreak,
          currentWeeklyStreak: s.weekStreak,
          badgesEarned: s.badges.filter((b) => b.earned).map((b) => b.label),
          nextBadges: s.badges.filter((b) => !b.earned).slice(0, 2).map((b) => b.label),
          lastVisits: rows.slice(0, 5).map((r) => ymd(r.date)),
        };
      },
    },
    {
      name: "my_workout_plan",
      description:
        "The workout plan the member's trainer made for them: title, trainer, and each day's focus and exercises with sets and reps. Also says which weekday today is. Use for 'what is my workout today', 'what is on Friday', 'show my plan'.",
      input_schema: {
        type: "object",
        properties: { day: { type: "string", enum: DAYS, description: "Only this weekday. Omit for the whole week." } },
      },
      label: (i) => `Your workout plan (${DAYS.includes(i.day) ? i.day : "whole week"})`,
      async run(input) {
        const now = new Date();
        const plan = await WorkoutPlan.findOne({ member: memberId, status: "Active" }).sort({ createdAt: -1 }).populate("trainer", "name").lean();
        const today = DAYS[(now.getDay() + 6) % 7];
        if (!plan) return { plan: null, today, note: "The trainer has not assigned a workout plan yet." };
        const only = DAYS.includes(input.day) ? input.day : null;
        return {
          title: plan.title,
          trainer: plan.trainer?.name || null,
          today,
          days: (plan.days || [])
            .filter((d) => !only || d.day === only)
            .map((d) => ({
              day: d.day,
              focus: d.focus || null,
              exercises: (d.exercises || []).map((e) => ({ name: e.name, sets: e.sets ?? null, reps: e.reps ?? null })),
            })),
        };
      },
    },
    {
      name: "my_targets",
      description:
        "New lift targets the trainer has approved for the member's next session: exercise, whether to increase, maintain or deload, target weight, reps and sets, and the reason. Use for 'what weights should I lift next', 'do I have new targets'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your approved lift targets",
      async run() {
        const now = new Date();
        const [rows, logs] = await Promise.all([
          WorkoutSuggestion.find({ member: memberId, status: "Approved" }).sort({ decidedAt: -1 }).lean(),
          WorkoutLog.find({ member: memberId, date: { $gte: new Date(now.getTime() - 60 * DAY) } }).select("date exercise").lean(),
        ]);
        const latest = new Map();
        for (const l of logs) {
          const k = keyOf(l.exercise);
          const d = dayStart(new Date(l.date)).getTime();
          if (d > (latest.get(k) || 0)) latest.set(k, d);
        }
        const seen = new Set();
        const targets = [];
        for (const r of rows) {
          if (seen.has(r.key)) continue;
          seen.add(r.key);
          if ((latest.get(r.key) || 0) > dayStart(new Date(r.basedOn)).getTime()) continue; // already trained since
          targets.push({
            exercise: r.exercise,
            action: r.action,
            lastWeightKg: r.lastWeight ?? null,
            lastReps: r.lastReps ?? null,
            targetWeightKg: r.targetWeight,
            targetReps: r.targetReps ?? null,
            targetSets: r.targetSets ?? null,
            reason: r.reason || null,
            confidence: r.confidence || null,
          });
        }
        return { count: targets.length, targets: targets.slice(0, 10), note: "Targets are suggestions that the trainer has approved." };
      },
    },
    {
      name: "my_recent_workouts",
      description: "The member's own logged sets from the last N days: date, exercise, sets, reps, weight and effort (RPE). Use for 'what did I lift last week', 'when did I last do squats'.",
      input_schema: {
        type: "object",
        properties: { days: { type: "integer", description: "How many days back, 1 to 60. Default 14." } },
      },
      label: (i) => `Your logged workouts (${clampInt(i.days, 1, 60, 14)} days)`,
      async run(input) {
        const days = clampInt(input.days, 1, 60, 14);
        const logs = await WorkoutLog.find({ member: memberId, date: { $gte: new Date(Date.now() - days * DAY) } })
          .sort({ date: -1 })
          .limit(40)
          .lean();
        return {
          window: `last ${days} days`,
          workoutDays: new Set(logs.map((l) => ymd(l.date))).size,
          entries: logs.map((l) => ({ date: ymd(l.date), exercise: l.exercise, sets: l.sets ?? null, reps: l.reps ?? null, weightKg: l.weight ?? null, rpe: l.rpe ?? null })),
          note: logs.length === 40 ? "Only the 40 newest entries are shown." : undefined,
        };
      },
    },
    {
      name: "my_progress",
      description:
        "The member's weekly coach report and lift insights: this week's summary and level, wins, things to focus on, muscle balance, what to train next, consistency score, strongest lifts with estimated max, recent personal records, stalled lifts and simple projections. Use for 'how am I doing', 'am I improving', 'what should I train next', 'is my bench stuck'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your weekly coach report",
      async run() {
        const now = new Date();
        const [attendance, logs, approved, memberships] = await Promise.all([
          Attendance.find({ member: memberId, status: "Present" }).select("date checkIn").lean(),
          WorkoutLog.find({ member: memberId, date: { $gte: new Date(now.getTime() - 90 * DAY) }, weight: { $gt: 0 }, reps: { $gt: 0 } })
            .select("date exercise weight reps sets rpe")
            .lean(),
          WorkoutSuggestion.find({ member: memberId, status: "Approved" }).select("key basedOn decidedAt").lean(),
          Membership.find({ member: memberId }).select("endDate status").lean(),
        ]);
        const live = memberships.filter((m) => m.status !== "Frozen");
        const latest = live.length ? live.reduce((a, b) => (b.endDate > a.endDate ? b : a)) : null;
        const daysToExpiry = latest ? Math.ceil((new Date(latest.endDate) - now) / DAY) : null;

        const coach = buildCoachReport({ attendance, logs, joinDate: member.joinDate, approved, daysToExpiry, now });
        const ins = computeInsights({
          attendance: attendance.filter((a) => (now - new Date(a.date)) / DAY <= 70),
          logs,
          joinDate: member.joinDate,
          gym: null,
          now,
        });
        return {
          level: coach.level,
          headline: coach.headline,
          summary: coach.summary,
          thisWeek: coach.numbers,
          wins: coach.wins,
          focus: coach.focus,
          muscleBalance: coach.balance,
          nextUp: coach.nextUp,
          projections: coach.projections,
          consistency: ins.consistency ? { score: ins.consistency.score, label: ins.consistency.label, tip: ins.consistency.tip } : null,
          strongestLifts: ins.lifts,
          recentPersonalRecords: ins.recentPRs,
          stalledLifts: ins.plateaus,
          hasWorkoutLogs: coach.hasLogs,
          note: "Projections are simple straight-line estimates, not promises.",
        };
      },
    },
    {
      name: "my_diet",
      description:
        "The member's food details (height, weight, goal, food preference) and the meal plan their trainer approved: daily calorie and macro targets and each meal. Also says if a new plan is waiting for trainer approval. Use for 'what should I eat', 'my protein target', 'what is my dinner'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your meal plan",
      async run() {
        const [me, plans] = await Promise.all([
          Member.findById(memberId).select("dietProfile trainer").populate("trainer", "name").lean(),
          DietPlan.find({ member: memberId }).sort({ createdAt: -1 }).limit(10).lean(),
        ]);
        const approved = plans.filter((p) => p.status === "Approved").sort((a, b) => new Date(b.decidedAt || 0) - new Date(a.decidedAt || 0))[0];
        const pending = plans.find((p) => p.status === "Pending");
        const p = me?.dietProfile;
        return {
          profile: p?.height ? { heightCm: p.height, weightKg: p.weight, goal: p.goal, foodType: p.foodType, avoid: p.avoid || null } : null,
          trainer: me?.trainer?.name || null,
          approvedPlan: approved
            ? {
                approvedOn: ymd(approved.decidedAt),
                dailyTargets: approved.targets,
                meals: (approved.meals || []).map((m) => ({ meal: m.type, foods: m.items, calories: m.calories, proteinG: m.protein, carbsG: m.carbs, fatsG: m.fats })),
              }
            : null,
          newPlanWaitingForTrainer: !!pending,
          note: p?.height ? undefined : "The member has not entered height, weight and goal on the Meal plan page yet.",
        };
      },
    },
    {
      name: "my_body_metrics",
      description: "The member's own recorded weight, height and BMI entries over time (newest last, up to 12). Use for 'how has my weight changed', 'what is my BMI'.",
      input_schema: { type: "object", properties: {} },
      label: () => "Your weight and BMI history",
      async run() {
        const me = await Member.findById(memberId).select("bodyMetrics").lean();
        const rows = (me?.bodyMetrics || []).slice(-12);
        return {
          entries: rows.map((r) => ({ date: ymd(r.date), weightKg: r.weight ?? null, heightCm: r.height ?? null, bmi: r.bmi ?? null })),
          note: rows.length ? undefined : "No weight entries yet. They are saved when the member updates their details on the Meal plan page.",
        };
      },
    },
    {
      name: "gym_crowd",
      description:
        "Expected gym crowd by weekday: the busiest and quietest hour for each day, from the crowd forecast model. Use for 'when is the gym quiet', 'best time to come on Saturday'. This is about the whole gym, not about other members.",
      input_schema: {
        type: "object",
        properties: { day: { type: "string", enum: DAYS, description: "Only this weekday. Omit for all seven days." } },
      },
      label: (i) => `Gym crowd (${DAYS.includes(i.day) ? i.day : "all days"})`,
      async run(input) {
        const history = await buildCrowdHistory();
        if (history.days.length < 14) return { error: "There is not enough attendance history to forecast the crowd yet." };
        let f;
        try {
          f = await mlPost("/forecast", history, 20000);
        } catch (e) {
          if (e instanceof MlDown) return { error: "The forecast service is not running." };
          throw e;
        }
        const day = DAYS.includes(input.day) ? input.day : null;
        return {
          days: f.insights
            .filter((i) => !day || i.day === day)
            .map((i) => ({
              day: i.day,
              busiest: `${fmtHour(i.busiestHour)} to ${fmtHour(i.busiestHour + 1)}, about ${i.busiestValue} people`,
              quietest: `${fmtHour(i.quietestHour)} to ${fmtHour(i.quietestHour + 1)}, about ${i.quietestValue} people`,
            })),
        };
      },
    },
  ];
}

module.exports = { buildMemberTools };