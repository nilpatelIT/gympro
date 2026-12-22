const Membership = require("../models/Membership");
const Payment = require("../models/Payment");
const { getPaging, pageResult } = require("../utils/pagination");
const { sendReceipt } = require("../services/mailEvents");

const METHODS = ["Cash", "UPI", "Card", "Online"];

const withRefs = (q) =>
  q.populate("member", "name mobile").populate({ path: "membership", populate: { path: "plan", select: "name" } });

// GET /api/payments?member=&method=&page=&limit=   (admin)
exports.getPayments = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPaging(req.query, 20);
    const filter = {};
    if (req.query.member) filter.member = String(req.query.member);
    if (req.query.method) filter.method = String(req.query.method);

    const [rows, total] = await Promise.all([
      withRefs(Payment.find(filter)).sort({ paymentDate: -1 }).skip(skip).limit(limit),
      Payment.countDocuments(filter),
    ]);
    res.json(pageResult(rows, total, page, limit));
  } catch (err) {
    next(err);
  }
};

// POST /api/payments   { membership, amount, method, transactionId? }   (admin)
exports.createPayment = async (req, res, next) => {
  try {
    const { membership, amount, method, transactionId } = req.body;
    if (!membership || amount === undefined || amount === null || amount === "") {
      return res.status(400).json({ message: "Membership and amount are required" });
    }
    if (Number(amount) <= 0) return res.status(400).json({ message: "Amount must be greater than 0" });
    if (method && !METHODS.includes(method)) return res.status(400).json({ message: "Invalid payment method" });

    const ms = await Membership.findById(membership);
    if (!ms) return res.status(404).json({ message: "Membership not found" });

    const payment = await Payment.create({
      member: ms.member,
      membership: ms._id,
      amount,
      method: method || "Cash",
      transactionId: transactionId || undefined,
      status: "Paid",
    });
      sendReceipt(payment._id); // fire and forget 
    res.status(201).json(await withRefs(Payment.findById(payment._id)));
  } catch (err) {
    next(err);
  }
};