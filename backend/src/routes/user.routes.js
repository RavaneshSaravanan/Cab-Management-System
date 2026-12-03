const r = require('express').Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { authenticate, requirePermission } = require('../middleware/auth');
const { tempPassword, audit } = require('../utils');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

r.use(authenticate, requirePermission('users.manage'));

r.get('/', async (req, res) => {
  const { status, role, q, page = 1, limit = 20 } = req.query;
  const f = {};
  if (status) f.status = String(status);
  if (role) f.role = String(role);
  if (q) f.$or = [{ fullName: new RegExp(esc(q), 'i') }, { username: new RegExp(esc(q), 'i') }];
  const lim = Math.min(Number(limit) || 20, 100);
  const [items, total] = await Promise.all([
    User.find(f).sort({ createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim),
    User.countDocuments(f)]);
  res.json({ items: items.map(u => u.toSafe()), total, page: Number(page) });
});

// Approve: generates a one-time initial password shown ONCE to the Super Admin.
r.post('/:id/approve', async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  const pw = tempPassword();
  u.passwordHash = await bcrypt.hash(pw, 12);
  u.mustChangePassword = true; u.status = 'active'; u.approvedBy = req.user._id; u.refreshTokens = [];
  await u.save();
  await audit(req, 'user.approved', String(u._id), { role: u.role });
  res.json({ user: u.toSafe(), temporaryPassword: pw });
});

r.post('/:id/reject', async (req, res) => {
  const u = await User.findByIdAndUpdate(req.params.id, { status: 'rejected' }, { new: true });
  if (!u) return res.status(404).json({ message: 'User not found' });
  await audit(req, 'user.rejected', String(u._id));
  res.json({ user: u.toSafe() });
});

r.post('/:id/reset-password', async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  const pw = tempPassword();
  u.passwordHash = await bcrypt.hash(pw, 12); u.mustChangePassword = true; u.refreshTokens = [];
  await u.save();
  await audit(req, 'user.password_reset', String(u._id));
  res.json({ temporaryPassword: pw });
});

r.patch('/:id/active', async (req, res) => {
  const { active } = req.body;
  if (String(req.user._id) === req.params.id) return res.status(400).json({ message: 'You cannot deactivate yourself' });
  const u = await User.findByIdAndUpdate(req.params.id, active ? { status: 'active' } : { status: 'deactivated', refreshTokens: [] }, { new: true });
  if (!u) return res.status(404).json({ message: 'User not found' });
  await audit(req, active ? 'user.activated' : 'user.deactivated', String(u._id));
  res.json({ user: u.toSafe() });
});

module.exports = r;
