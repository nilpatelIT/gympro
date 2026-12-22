// Turns raw gym data into the numeric features the churn model expects.
// Keep the keys in sync with ml/features.py.
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Attendance = require("../models/Attendance");
const Payment = require("../models/Payment");

const DAY = 86400000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const idOf = (v) => String(v);

// Pure function (no DB) so it is easy to test.
function computeFeatures({ members, memberships, attendance, paidMembershipIds, now = new Date() }) {
  const today = dayStart(now);
  const group = (rows) => {
    const map = new Map();
    for (const r of rows) {
      const k = idOf(r.member);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return map;
  };
  const msByMember = group(memberships);
  const attByMember = group(attendance);

  const result = [];
  for (const m of members) {
    const list = (msByMember.get(idOf(m._id)) || []).sort((a, b) => a.startDate - b.startDate);
    if (list.length === 0) continue; // never had a membership -> nothing to renew

    const latest = list.reduce((a, b) => (b.endDate > a.endDate ? b : a));
    if (latest.status === "Frozen") continue; // paused on purpose, not a churn risk
    const daysToExpiryRaw = Math.ceil((latest.endDate - now) / DAY);
    if (daysToExpiryRaw < -30) continue; // lapsed more than 30 days ago: already churned

    // attendance (visits are one row per day)
    const dates = (attByMember.get(idOf(m._id)) || []).map((a) => dayStart(new Date(a.date)).getTime());
    const daysAgo = (t) => Math.round((today.getTime() - t) / DAY);
    const ages = dates.map(daysAgo);
    const last30 = ages.filter((a) => a >= 0 && a < 30).length;
    const prev30 = ages.filter((a) => a >= 30 && a < 60).length;
    const recent = ages.filter((a) => a >= 0);
    const daysSinceLastVisit = recent.length ? clamp(Math.min(...recent), 0, 60) : 60;

    // renewal delay: gap between one membership ending and the next starting
    const delays = [];
    for (let i = 1; i < list.length; i++) {
      delays.push(Math.max(0, Math.round((dayStart(list[i].startDate) - dayStart(list[i - 1].endDate)) / DAY)));
    }
    const avgRenewalDelayDays = delays.length ? delays.reduce((s, d) => s + d, 0) / delays.length : 0;

    result.push({
      memberId: m._id,
      name: m.name,
      mobile: m.mobile,
      expiresOn: latest.endDate,
      renewalValue: latest.amount || 0, // what renewing is worth, used for the rupee value at risk
      lastVisitDaysAgo: recent.length ? Math.min(...recent) : null,
      features: {
        daysSinceLastVisit,
        visitsLast30d: last30,
        visitDrop30d: Math.max(prev30 - last30, 0),
        daysToExpiry: clamp(daysToExpiryRaw, -30, 60),
        avgRenewalDelayDays: Number(clamp(avgRenewalDelayDays, 0, 40).toFixed(1)),
        membershipCount: clamp(list.length, 1, 6),
        hasUnpaidLatest: paidMembershipIds.has(idOf(latest._id)) ? 0 : 1,
      },
    });
  }
  return result;
}

async function buildChurnFeatures(now = new Date()) {
  const since = new Date(dayStart(now).getTime() - 90 * DAY);
  const [members, memberships, attendance, payments] = await Promise.all([
    Member.find({ status: "Active" }).select("name mobile").lean(),
    Membership.find().select("member startDate endDate status amount").lean(),
    Attendance.find({ date: { $gte: since }, status: "Present" }).select("member date").lean(),
    Payment.find({ status: "Paid" }).select("membership").lean(),
  ]);
  const paidMembershipIds = new Set(payments.map((p) => idOf(p.membership)));
  return computeFeatures({ members, memberships, attendance, paidMembershipIds, now });
}

module.exports = { buildChurnFeatures, computeFeatures };