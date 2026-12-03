const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const { sha, audit } = require('../utils');

const signAccess = (u) => jwt.sign({ sub: u._id, role: u.role }, process.env.JWT_ACCESS_SECRET, { expiresIn: process.env.ACCESS_TOKEN_TTL || '15m' });
async function issueTokens(user) {
  const refresh = crypto.randomBytes(40).toString('hex');
  const days = Number(process.env.REFRESH_TOKEN_DAYS || 7);
  user.refreshTokens = (user.refreshTokens || []).filter(t => t.expiresAt > new Date()).slice(-4);
  user.refreshTokens.push({ hash: sha(refresh), expiresAt: new Date(Date.now() + days * 864e5) });
  await user.save();
  return { accessToken: signAccess(user), refreshToken: refresh, user: user.toSafe() };
}

exports.register = async (req, res, next) => {
  try {
    const { fullName, username, mobile, role } = req.body;
    if (!fullName || !username || !mobile || !role) return res.status(400).json({ message: 'All fields are required' });
    if (!['driver', 'incharge', 'admin'].includes(role)) return res.status(400).json({ message: 'Invalid role' });
    if (!/^\d{10}$/.test(mobile)) return res.status(400).json({ message: 'Mobile must be 10 digits' });
    if (!/^[a-zA-Z0-9_.]{3,30}$/.test(username)) return res.status(400).json({ message: 'Username: 3-30 letters/digits/_/.' });
    const exists = await User.findOne({ $or: [{ username: username.toLowerCase() }, { mobile }] });
    if (exists) return res.status(409).json({ message: 'Username or mobile already registered' });
    await User.create({ fullName, username, mobile, role, photoUrl: req.file ? `/uploads/profile/${req.file.filename}` : '' });
    res.status(201).json({ message: 'Registration submitted. Wait for Super Admin approval.' });
  } catch (e) { next(e); }
};

exports.login = async (req, res, next) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) return res.status(400).json({ message: 'Credentials required' });
    const id = String(identifier).trim();
    const user = await User.findOne({ $or: [{ username: id.toLowerCase() }, { mobile: id }] });
    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash)))
      return res.status(401).json({ message: 'Invalid credentials' });
    if (user.status === 'pending') return res.status(403).json({ message: 'Account awaiting Super Admin approval' });
    if (user.status !== 'active') return res.status(403).json({ message: `Account ${user.status}` });
    user.lastLoginAt = new Date();
    res.json(await issueTokens(user));
  } catch (e) { next(e); }
};

exports.refresh = async (req, res, next) => {
  try {
    const h = sha(req.body.refreshToken || '');
    const user = await User.findOne({ 'refreshTokens.hash': h });
    if (!user || user.status !== 'active') return res.status(401).json({ message: 'Invalid refresh token' });
    const t = user.refreshTokens.find(x => x.hash === h);
    if (t.expiresAt < new Date()) return res.status(401).json({ message: 'Refresh token expired' });
    user.refreshTokens = user.refreshTokens.filter(x => x.hash !== h); // rotation
    res.json(await issueTokens(user));
  } catch (e) { next(e); }
};

exports.logout = async (req, res) => {
  const h = sha(req.body.refreshToken || '');
  await User.updateOne({ 'refreshTokens.hash': h }, { $pull: { refreshTokens: { hash: h } } });
  res.json({ message: 'Logged out' });
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 8 || !/\d/.test(newPassword) || !/[A-Za-z]/.test(newPassword))
      return res.status(400).json({ message: 'New password needs 8+ chars with letters and numbers' });
    const user = req.user;
    if (!(await bcrypt.compare(currentPassword || '', user.passwordHash))) return res.status(401).json({ message: 'Current password is wrong' });
    if (newPassword === user.username || newPassword === user.mobile) return res.status(400).json({ message: 'Password cannot be your username or mobile' });
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.mustChangePassword = false;
    user.refreshTokens = [];
    await audit(req, 'auth.password_changed', String(user._id));
    res.json(await issueTokens(user));
  } catch (e) { next(e); }
};

exports.me = (req, res) => res.json({ user: req.user.toSafe() });
