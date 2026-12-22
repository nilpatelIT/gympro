const { buildSegmentFeatures, WINDOW_DAYS } = require("../services/segmentFeatures");
const { mlHeaders } = require("../services/mlHeaders");

const ML_URL = process.env.ML_URL || "http://127.0.0.1:8000";
const MIN_MEMBERS = 12; // keep in sync with MIN_MEMBERS in ml/segments.py

// GET /api/segments   (admin)
// Groups members by how they use the gym (K-means) and returns each group with its members.
exports.getSegments = async (req, res, next) => {
  try {
    const found = await buildSegmentFeatures();
    const { clusterable, newMembers, noVisits } = found;

    if (clusterable.length < MIN_MEMBERS) {
      return res.status(422).json({
        message: `Need at least ${MIN_MEMBERS} members with attendance in the last 8 weeks to find segments, found ${clusterable.length}. Import more attendance first.`,
      });
    }

    let r;
    try {
      r = await fetch(`${ML_URL}/segments`, {
        method: "POST",
        headers: mlHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ members: clusterable.map((m) => ({ id: String(m.memberId), features: m.features })) }),
        signal: AbortSignal.timeout(70000),
      });
    } catch (e) {
      return res.status(503).json({ message: "Segmentation service is not running. Start it: cd ml, then python app.py" });
    }
    const body = await r.json().catch(() => ({}));
    if (r.status === 422) return res.status(422).json({ message: body.message });
    if (!r.ok) return res.status(503).json({ message: body.message || "Segmentation service failed" });

    const byId = new Map(clusterable.map((m) => [String(m.memberId), m]));
    const members = body.members
      .map((p) => {
        const m = byId.get(p.id);
        return {
          _id: m.memberId,
          name: m.name,
          mobile: m.mobile,
          segment: p.segment,
          x: p.x,
          y: p.y,
          visitsPerWeek: m.features.visitsPerWeek,
          lastVisitDaysAgo: m.lastVisitDaysAgo,
        };
      })
      .sort((a, b) => a.segment - b.segment || a.name.localeCompare(b.name));

    const slim = (m) => ({ _id: m.memberId, name: m.name, mobile: m.mobile });
    res.json({
      segments: body.segments,
      members,
      notGrouped: {
        newMembers: newMembers.map((m) => ({ ...slim(m), joinedDaysAgo: m.joinedDaysAgo })),
        noVisits: noVisits.map(slim),
      },
      meta: { ...body.meta, windowDays: WINDOW_DAYS },
    });
  } catch (err) {
    next(err);
  }
};