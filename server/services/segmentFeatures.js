// Turns attendance into the per-member features used for member segmentation.
// Keep the keys in sync with FEATURES in ml/segments.py.
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Attendance = require("../models/Attendance");

const DAY = 86400000;
const WINDOW_DAYS = 56; // 8 weeks
const WEEKS = WINDOW_DAYS / 7;
const NEW_MEMBER_DAYS = 14; // joined less than 2 weeks ago: not enough history to judge
const idOf = (v) => String(v);
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Pure function (no DB) so it is easy to test.
// Returns { clusterable: [...], newMembers: [...], noVisits: [...] }.
// Only the "clusterable" members (some visits in the last 8 weeks) are grouped by K-means.
function computeSegmentFeatures({ members, memberships, attendance, now = new Date() }) {
  const today = dayStart(now);
  const msByMember = new Map();
  for (const ms of memberships) {
    const k = idOf(ms.member);
    if (!msByMember.has(k)) msByMember.set(k, []);
    msByMember.get(k).push(ms);
  }
  const attByMember = new Map();
  for (const a of attendance) {
    const k = idOf(a.member);
    if (!attByMember.has(k)) attByMember.set(k, []);
    attByMember.get(k).push(a);
  }

  const out = { clusterable: [], newMembers: [], noVisits: [] };

  for (const m of members) {
    const list = msByMember.get(idOf(m._id)) || [];
    if (list.length === 0) continue; // never had a membership
    const latest = list.reduce((a, b) => (b.endDate > a.endDate ? b : a));
    if (latest.status === "Frozen") continue; // paused on purpose
    if (latest.endDate < new Date(now.getTime() - 30 * DAY)) continue; // lapsed a while ago: already gone

    const base = { memberId: m._id, name: m.name, mobile: m.mobile };
    const joinedDaysAgo = Math.floor((today - dayStart(new Date(m.joinDate || now))) / DAY);
    if (joinedDaysAgo < NEW_MEMBER_DAYS) {
      out.newMembers.push({ ...base, joinedDaysAgo });
      continue;
    }

    // one row per day; keep the last WINDOW_DAYS days
    const visits = (attByMember.get(idOf(m._id)) || [])
      .map((a) => ({ day: dayStart(new Date(a.date)), checkIn: new Date(a.checkIn) }))
      .map((v) => ({ ...v, age: Math.round((today - v.day) / DAY) }))
      .filter((v) => v.age >= 0 && v.age < WINDOW_DAYS);

    if (visits.length === 0) {
      out.noVisits.push(base);
      continue;
    }

    const weeksWithVisit = new Set(visits.map((v) => Math.floor(v.age / 7)));
    const weekend = visits.filter((v) => v.day.getDay() === 0 || v.day.getDay() === 6).length;
    const hours = visits.map((v) => v.checkIn.getHours() + v.checkIn.getMinutes() / 60);
    const lastAge = Math.min(...visits.map((v) => v.age));

    out.clusterable.push({
      ...base,
      lastVisitDaysAgo: lastAge,
      features: {
        visitsPerWeek: Number((visits.length / WEEKS).toFixed(2)),
        activeWeeks: weeksWithVisit.size,
        weekendShare: Number((weekend / visits.length).toFixed(3)),
        avgHour: Number((hours.reduce((s, h) => s + h, 0) / hours.length).toFixed(2)),
        daysSinceLastVisit: lastAge,
      },
    });
  }
  return out;
}

async function buildSegmentFeatures(now = new Date()) {
  const since = new Date(dayStart(now).getTime() - WINDOW_DAYS * DAY);
  const [members, memberships, attendance] = await Promise.all([
    Member.find({ status: "Active" }).select("name mobile joinDate").lean(),
    Membership.find().select("member endDate status").lean(),
    Attendance.find({ date: { $gte: since }, status: "Present" }).select("member date checkIn").lean(),
  ]);
  return computeSegmentFeatures({ members, memberships, attendance, now });
}

module.exports = { buildSegmentFeatures, computeSegmentFeatures, WINDOW_DAYS };