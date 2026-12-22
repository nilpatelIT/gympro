// The read-only tools the "Ask your gym" assistant can call. Each one reads existing data through code the app
// already uses (churn model, finance service, forecast service). There is no tool that creates, edits or deletes
// anything, and the model never gets raw database access: it can only pick a tool from this list and give it
// the few simple inputs declared below. Phone numbers and emails are NOT included in any result.
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Attendance = require("../models/Attendance");
const Trainer = require("../models/Trainer");
const Enquiry = require("../models/Enquiry");
const ChurnOutreach = require("../models/ChurnOutreach");
const { scoreAll, mlPost, MlDown } = require("./churnScoring");
const { loadFinance } = require("./finance");
const { buildCrowdHistory } = require("./crowdHistory");
const { loadAssessed, summarize } = require("./outreach");
const { effectiveStatus, parseDay } = require("../utils/dates");
const { escapeRegex } = require("../utils/pagination");

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtHour = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const money = (n) => Math.round(Number(n) || 0);
const clampInt = (v, min, max, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const TOOLS = [
  {
    name: "gym_overview",
    description:
      "Headline counts for the gym: total and active members, running memberships, memberships ending in the next 7 days, check-ins in the last 7 days versus the 7 days before, new members in the last 30 days, active trainers. Use for general 'how is the gym doing' questions.",
    input_schema: { type: "object", properties: {} },
    label: () => "Gym overview counts",
    async run() {
      const now = new Date();
      const d7 = new Date(now.getTime() - 7 * DAY);
      const d14 = new Date(now.getTime() - 14 * DAY);
      const [totalMembers, activeMembers, running, endingIn7Days, checkIns7, checkInsPrev7, newMembers30, trainers] = await Promise.all([
        Member.countDocuments(),
        Member.countDocuments({ status: "Active" }),
        Membership.countDocuments({ status: "Active", startDate: { $lte: now }, endDate: { $gte: now } }),
        Membership.countDocuments({ status: "Active", endDate: { $gte: now, $lte: new Date(now.getTime() + 7 * DAY) } }),
        Attendance.countDocuments({ status: "Present", date: { $gte: d7 } }),
        Attendance.countDocuments({ status: "Present", date: { $gte: d14, $lt: d7 } }),
        Member.countDocuments({ joinDate: { $gte: new Date(now.getTime() - 30 * DAY) } }),
        Trainer.countDocuments({ status: "Active" }),
      ]);
      return { totalMembers, activeMembers, runningMemberships: running, membershipsEndingIn7Days: endingIn7Days, checkInsLast7Days: checkIns7, checkInsPrevious7Days: checkInsPrev7, newMembersLast30Days: newMembers30, activeTrainers: trainers };
    },
  },
  {
    name: "churn_risk",
    description:
      "Members most likely to leave (not renew), from the churn prediction model. Gives each member's risk percent, level (High 65%+, Medium 35-65%, Low), the main reasons, the renewal value in rupees, and the expected loss (risk x renewal value). Also gives counts per level and the total expected loss. Scores are model estimates, not facts.",
    input_schema: {
      type: "object",
      properties: {
        level: { type: "string", enum: ["High", "Medium", "Low"], description: "Only members at this risk level. Omit for all levels." },
        limit: { type: "integer", description: "How many members to list, 1 to 15. Default 10." },
      },
    },
    label: (i) => `Churn risk (${["High", "Medium", "Low"].includes(i.level) ? i.level : "all levels"}, top ${clampInt(i.limit, 1, 15, 10)})`,
    async run(input) {
      const level = ["High", "Medium", "Low"].includes(input.level) ? input.level : null;
      const limit = clampInt(input.limit, 1, 15, 10);
      const all = await scoreAll();
      const counts = { High: 0, Medium: 0, Low: 0 };
      all.forEach((m) => counts[m.riskLevel]++);
      const rows = all.filter((m) => !level || m.riskLevel === level).sort((a, b) => b.riskScore - a.riskScore);
      return {
        note: "Risk scores are estimates from a logistic regression model.",
        membersScored: all.length,
        countsByLevel: counts,
        matchingMembers: rows.length,
        totalExpectedLossRupees: money(rows.reduce((s, m) => s + m.expectedLoss, 0)),
        members: rows.slice(0, limit).map((m) => ({
          name: m.name,
          riskPercent: Math.round(m.riskScore * 100),
          level: m.riskLevel,
          reasons: m.factors,
          renewalValueRupees: money(m.renewalValue),
          expectedLossRupees: money(m.expectedLoss),
          daysSinceLastVisit: m.lastVisitDaysAgo === null ? "60 or more" : m.lastVisitDaysAgo,
          membershipEnds: ymd(new Date(m.expiresOn)),
        })),
      };
    },
  },
  {
    name: "finance_summary",
    description:
      "Income, expenses and profit for one month, plus a 6-month trend, expenses by type and income by payment method. Income counts payments with status Paid. Use for money questions: revenue, spending, profit, margin.",
    input_schema: {
      type: "object",
      properties: { month: { type: "string", description: "Month as YYYY-MM, for example 2026-09. Omit for the current month." } },
    },
    label: (i) => `Finance summary (${i.month || "this month"})`,
    async run(input) {
      const f = await loadFinance(input.month);
      if (!f) return { error: "Month must look like 2026-09" };
      return {
        month: f.label,
        incomeRupees: money(f.income),
        expensesRupees: money(f.expenses),
        profitRupees: money(f.profit),
        profitMarginPercent: f.margin,
        paidPayments: f.payments,
        expensesByType: f.expenseByType.map((r) => ({ type: r.name, rupees: money(r.total), sharePercent: r.share })),
        incomeByMethod: f.incomeByMethod.map((r) => ({ method: r.name, rupees: money(r.total), sharePercent: r.share })),
        last6Months: f.trend.map((t) => ({ month: t.key, incomeRupees: money(t.income), expensesRupees: money(t.expenses), profitRupees: money(t.profit) })),
      };
    },
  },
  {
    name: "expiring_memberships",
    description:
      "Memberships ending soon, or that ended recently, for members who have NOT already renewed. Gives name, plan, end date and the plan amount. Use for 'who needs to renew' questions.",
    input_schema: {
      type: "object",
      properties: {
        which: { type: "string", enum: ["expiring", "recently_expired"], description: "expiring = ends within the next N days (default). recently_expired = ended within the last N days." },
        days: { type: "integer", description: "N, 1 to 60. Default 7." },
      },
    },
    label: (i) => `${i.which === "recently_expired" ? "Recently expired" : "Expiring"} memberships (${clampInt(i.days, 1, 60, 7)} days)`,
    async run(input) {
      const days = clampInt(input.days, 1, 60, 7);
      const expired = input.which === "recently_expired";
      const now = new Date();
      const filter = expired
        ? { status: { $ne: "Frozen" }, endDate: { $gte: new Date(now.getTime() - days * DAY), $lt: now } }
        : { status: "Active", endDate: { $gte: now, $lte: new Date(now.getTime() + days * DAY) } };
      const rows = await Membership.find(filter).sort({ endDate: 1 }).limit(100).populate("member", "name").populate("plan", "name").lean();

      // leave out members who already have a later membership (they have renewed)
      const ids = [...new Set(rows.map((r) => String(r.member?._id)).filter(Boolean))];
      const later = ids.length ? await Membership.find({ member: { $in: ids }, endDate: { $gt: now } }).select("member endDate").lean() : [];
      const pending = rows.filter((r) => {
        if (!r.member) return false;
        const id = String(r.member._id);
        return !later.some((l) => String(l.member) === id && l.endDate > r.endDate); // a later membership means they renewed
      });

      return {
        window: expired ? `ended in the last ${days} days` : `ending in the next ${days} days`,
        count: pending.length,
        members: pending.slice(0, 20).map((r) => ({
          name: r.member.name,
          plan: r.plan?.name || "-",
          endsOn: ymd(new Date(r.endDate)),
          [expired ? "daysAgo" : "daysLeft"]: Math.abs(Math.ceil((new Date(r.endDate) - now) / DAY)),
          amountRupees: money(r.amount),
        })),
      };
    },
  },
  {
    name: "find_member",
    description:
      "Look up one member by name (partial match, up to 5 matches): joined date, trainer, latest membership (plan, status, end date, amount), visits in the last 30 days and the last visit.",
    input_schema: {
      type: "object",
      properties: { name: { type: "string", description: "Part of the member's name, at least 2 letters." } },
      required: ["name"],
    },
    label: (i) => `Member lookup: "${String(i.name || "").slice(0, 30)}"`,
    async run(input) {
      const q = String(input.name || "").trim();
      if (q.length < 2) return { error: "Give at least 2 letters of the name" };
      const members = await Member.find({ name: new RegExp(escapeRegex(q), "i") }).limit(5).populate("trainer", "name").lean();
      if (!members.length) return { matches: 0, note: "No member has that name" };

      const ids = members.map((m) => m._id);
      const now = new Date();
      const [memberships, visits] = await Promise.all([
        Membership.find({ member: { $in: ids } }).populate("plan", "name").lean(),
        Attendance.find({ member: { $in: ids }, status: "Present", date: { $gte: new Date(now.getTime() - 60 * DAY) } }).select("member date").lean(),
      ]);
      return {
        matches: members.length,
        members: members.map((m) => {
          const own = memberships.filter((x) => String(x.member) === String(m._id));
          const latest = own.length ? own.reduce((a, b) => (b.endDate > a.endDate ? b : a)) : null;
          const v = visits.filter((x) => String(x.member) === String(m._id)).map((x) => new Date(x.date));
          const last = v.length ? new Date(Math.max(...v)) : null;
          return {
            name: m.name,
            joined: m.joinDate ? ymd(new Date(m.joinDate)) : null,
            accountStatus: m.status,
            trainer: m.trainer?.name || "none",
            latestMembership: latest ? { plan: latest.plan?.name || "-", status: effectiveStatus(latest, now), endsOn: ymd(new Date(latest.endDate)), amountRupees: money(latest.amount) } : "no membership",
            visitsLast30Days: v.filter((d) => now - d <= 30 * DAY).length,
            lastVisit: last ? ymd(last) : "none in the last 60 days",
          };
        }),
      };
    },
  },
  {
    name: "crowd_forecast",
    description:
      "Expected gym crowd by weekday: the busiest and quietest hour for each day, from the crowd forecast model (needs at least 14 days of attendance history). Use for 'when is the gym busy or quiet' questions.",
    input_schema: {
      type: "object",
      properties: { day: { type: "string", enum: DAYS, description: "Only this weekday. Omit for all seven days." } },
    },
    label: (i) => `Crowd forecast (${DAYS.includes(i.day) ? i.day : "all days"})`,
    async run(input) {
      const history = await buildCrowdHistory();
      if (history.days.length < 14) return { error: `Not enough attendance history: ${history.days.length} days with check-ins, 14 are needed.` };
      let f;
      try {
        f = await mlPost("/forecast", history, 20000);
      } catch (e) {
        if (e instanceof MlDown) return { error: "The forecast service is not running." };
        throw e;
      }
      const day = DAYS.includes(input.day) ? input.day : null;
      return {
        basedOnDays: f.meta.historyDays,
        model: f.meta.model === "forest" ? "random forest" : "average by weekday and hour",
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
  {
    name: "outreach_results",
    description:
      "How staff win-back attempts (WhatsApp or calls to members at risk of leaving) worked in the last 90 days: members contacted, percent who came back or renewed within 14 days, rupees paid after contact. There is no control group, so it shows what followed contact, not proof of cause.",
    input_schema: { type: "object", properties: {} },
    label: () => "Win-back results (90 days)",
    async run() {
      const docs = await ChurnOutreach.find({ sentAt: { $gte: new Date(Date.now() - 90 * DAY) } }).limit(500).lean();
      const s = summarize(await loadAssessed(docs));
      return {
        membersContacted: s.contacted,
        attemptsWithFinished14DayCheck: s.closed,
        cameBackOrRenewedAmongFinished: s.closedWon,
        successRatePercent: s.rate,
        stillWithinTheir14Days: s.open,
        renewalsAfterContact: s.renewed,
        rupeesPaidAfterContact: money(s.renewedAmount),
      };
    },
  },
  {
    name: "enquiry_pipeline",
    description: "People who asked about joining: counts by status (New, Contacted, Joined, Closed), follow-ups due today or overdue, and enquiries converted to members this month.",
    input_schema: { type: "object", properties: {} },
    label: () => "Enquiry pipeline",
    async run() {
      const now = new Date();
      const endToday = new Date(parseDay().getTime() + DAY - 1);
      const [grouped, due, joinedThisMonth] = await Promise.all([
        Enquiry.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
        Enquiry.countDocuments({ status: { $in: ["New", "Contacted"] }, followUpDate: { $lte: endToday } }),
        Enquiry.countDocuments({ status: "Joined", convertedAt: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) } }),
      ]);
      return { byStatus: Object.fromEntries(grouped.map((g) => [g._id, g.n])), followUpsDueOrOverdue: due, joinedThisMonth };
    },
  },
];

// what the model is told about each tool
const TOOL_DEFS = TOOLS.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
const byName = new Map(TOOLS.map((t) => [t.name, t]));

module.exports = { TOOLS, TOOL_DEFS, byName };