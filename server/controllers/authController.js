const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Member = require("../models/Member");
const Trainer = require("../models/Trainer");
const { sendWelcome, sendReset, sha } = require("../services/mailEvents");
const generateToken = require("../utils/generateToken");
const { MOBILE_RE } = require("../utils/fields");

const EMAIL_RE = /^\S+@\S+\.\S+$/;
// bcrypt only reads the first 72 bytes of a password, so longer ones are rejected rather than silently cut
const badPassword = (p) => typeof p !== "string" || p.length < 6 || p.length > 72;

const sendAuth = (res, user, profile, status = 200) =>
  res.status(status).json({
    token: generateToken(user._id),
    user: { id: user._id, email: user.email, role: user.role },
    profile: profile || null,
  });

const getProfile = async (user) => {
  if (user.role === "member") return Member.findOne({ user: user._id });
  if (user.role === "trainer") return Trainer.findOne({ user: user._id });
  return null;
};

// POST /api/auth/register  (member self-registration)
exports.register = async (req, res, next) => {
  let user;
  try {
    const { name, email, password, mobile, gender, dob, address, emergencyContact } = req.body;

    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanMobile = String(mobile || "").trim();
    if (cleanName.length < 2) return res.status(400).json({ message: "Enter your name" });
    if (!EMAIL_RE.test(cleanEmail)) return res.status(400).json({ message: "Enter a valid email" });
    if (!MOBILE_RE.test(cleanMobile)) return res.status(400).json({ message: "Mobile must be 10 digits" });
    if (badPassword(password)) return res.status(400).json({ message: "Password must be 6 to 72 characters" });

    const passwordHash = await bcrypt.hash(password, 10);
    user = await User.create({ email: cleanEmail, passwordHash, role: "member" });

    const member = await Member.create({
      user: user._id,
      name: cleanName,
      mobile: cleanMobile,
      gender,
      dob,
      address,
      emergencyContact,
    });
      sendWelcome(user, member); // fire and forget

    sendAuth(res, user, member, 201);
  } catch (err) {
    if (user) await User.findByIdAndDelete(user._id); // rollback if profile creation failed
    next(err);
  }
};

// POST /api/auth/login  (admin / trainer / member)
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email || !password)  {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (!user.isActive) {
      return res.status(403).json({ message: "Account is deactivated" });
    }

    sendAuth(res, user, await getProfile(user));
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me
exports.getMe = async (req, res, next) => {
  try {
    res.json({
      user: { id: req.user._id, email: req.user.email, role: req.user.role },
      profile: await getProfile(req.user),
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/forgot-password  { email }
// Always answers the same way, so nobody can use it to find out which emails have accounts.
exports.forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body.email || "").toLowerCase().trim();
    if (!email) return res.status(400).json({ message: "Enter your email" });

    const user = await User.findOne({ email });
    // at most one link per minute per account
    const recent = user?.resetRequestedAt && Date.now() - user.resetRequestedAt.getTime() < 60 * 1000;
    if (user && user.isActive && !recent) {
      const profile = await getProfile(user);
      sendReset(user, profile?.name || "there");
    }
    res.json({ message: "If that email has an account, a reset link is on its way." });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/reset-password  { token, password }
exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ message: "Token and new password are required" });
    if (badPassword(password)) return res.status(400).json({ message: "Password must be 6 to 72 characters" });

    const user = await User.findOne({ resetTokenHash: sha(String(token)), resetExpires: { $gt: new Date() } });
    if (!user) return res.status(400).json({ message: "This link is invalid or has expired. Ask for a new one." });

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetTokenHash = undefined;
    user.resetExpires = undefined;
    await user.save();
    res.json({ message: "Password changed. You can log in now." });
  } catch (err) {
    next(err);
  }
};