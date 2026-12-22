const Member = require("../models/Member");
const Attendance = require("../models/Attendance");
const { getPaging, pageResult } = require("../utils/pagination");
const { parseImportDate, parseImportTime } = require("../utils/attendanceParse");
const { MOBILE_RE } = require("../utils/fields");

// POST /api/attendance/import   body: { rows: [{ name, mobile, date, checkIn }] }   (admin)
// One row = one gym visit exported from the fingerprint machine.
exports.importAttendance = async (req, res, next) => {
  try {
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (rows.length === 0) return res.status(400).json({ message: "No rows to import" });
    if (rows.length > 5000) return res.status(400).json({ message: "Max 5000 rows per import" });

    // look up every distinct mobile once, instead of one query per row
    const mobiles = [...new Set(rows.map((r) => String(r.mobile || "").trim()))];
    const members = await Member.find({ mobile: { $in: mobiles } }).select("_id name mobile");
    const byMobile = new Map(members.map((m) => [m.mobile, m]));

    let imported = 0;
    const skipped = []; // { row, reason }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNo = i + 2; // header is row 1 in the file
      const mobile = String(r.mobile || "").trim();

      if (!MOBILE_RE.test(mobile)) {
        skipped.push({ row: rowNo, reason: `Invalid mobile "${r.mobile}"` });
        continue;
      }
      const member = byMobile.get(mobile);
      if (!member) {
        skipped.push({ row: rowNo, reason: `No member with mobile ${mobile}` });
        continue;
      }

      let day, checkIn;
      try {
        day = parseImportDate(r.date);
        checkIn = parseImportTime(day, r.checkIn);
      } catch (e) {
        skipped.push({ row: rowNo, reason: e.message });
        continue;
      }

      try {
        await Attendance.create({ member: member._id, date: day, checkIn, status: "Present" });
        imported++;
      } catch (e) {
        if (e.code === 11000) skipped.push({ row: rowNo, reason: `${member.name} already has a record on ${r.date}` });
        else skipped.push({ row: rowNo, reason: "Could not save this row" });
      }
    }

    res.json({ total: rows.length, imported, skippedCount: skipped.length, skipped: skipped.slice(0, 50) });
  } catch (err) {
    next(err);
  }
};

// GET /api/attendance?member=&page=&limit=   (admin)
exports.getAttendance = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query, 20);
    const filter = {};
    if (req.query.member) filter.member = String(req.query.member);

    const [rows, total] = await Promise.all([
      Attendance.find(filter).sort({ date: -1 }).skip(skip).limit(limit).populate("member", "name mobile"),
      Attendance.countDocuments(filter),
    ]);
    res.json(pageResult(rows, total, page, limit));
  } catch (err) {
    next(err);
  }
};