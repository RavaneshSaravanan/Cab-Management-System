const crypto = require('crypto');
const AuditLog = require('./models/AuditLog');
const OFF = () => Number(process.env.APP_TZ_OFFSET_MIN || 330);
const local = (d) => new Date(d.getTime() + OFF() * 60000);
const FAR = new Date(4102444800000);

exports.audit = (req, action, target, details) => AuditLog.create({ actor: req.user?._id, action, target, details, ip: req.ip }).catch(() => {});
exports.tempPassword = () => crypto.randomBytes(6).toString('base64url');
exports.sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
exports.need = (c, code, msg) => { if (!c) { const e = new Error(msg); e.status = code; throw e; } };
exports.round2 = (n) => Math.round(n * 100) / 100;

// Consistent timezone rules: all day/month boundaries use APP_TZ_OFFSET_MIN (default IST).
exports.dayStr = (d = new Date()) => local(d).toISOString().slice(0, 10);
exports.monthStr = (d = new Date()) => exports.dayStr(d).slice(0, 7);
exports.minutesNow = (d = new Date()) => { const l = local(d); return l.getUTCHours() * 60 + l.getUTCMinutes(); };
exports.dayRange = (ds) => { const [y, m, d] = ds.split('-').map(Number); const start = new Date(Date.UTC(y, m - 1, d) - OFF() * 60000); return { start, end: new Date(+start + 864e5) }; };
exports.monthRange = (ym) => { const [y, m] = ym.split('-').map(Number); return { start: new Date(Date.UTC(y, m - 1, 1) - OFF() * 60000), end: new Date(Date.UTC(y, m, 1) - OFF() * 60000) }; };
exports.prevMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
exports.parseRange = (q = {}) => {
  const today = exports.dayStr(); const t = exports.dayRange(today);
  switch (q.range) {
    case 'today': return t;
    case 'yesterday': return { start: new Date(+t.start - 864e5), end: t.start };
    case 'week': { const dow = (local(new Date()).getUTCDay() + 6) % 7; return { start: new Date(+t.start - dow * 864e5), end: t.end }; }
    case 'month': return exports.monthRange(today.slice(0, 7));
    case 'prevmonth': return exports.monthRange(exports.prevMonth(today.slice(0, 7)));
  }
  if (q.month) return exports.monthRange(q.month);
  if (q.from || q.to) return { start: q.from ? exports.dayRange(q.from).start : new Date(0), end: q.to ? exports.dayRange(q.to).end : FAR };
  return { start: new Date(0), end: FAR };
};
exports.daysBetween = (from, to) => { const out = []; let d = new Date(from + 'T00:00:00Z'); const e = new Date(to + 'T00:00:00Z'); while (d <= e && out.length < 400) { out.push(d.toISOString().slice(0, 10)); d = new Date(+d + 864e5); } return out; };

exports.managerIds = (roles = ['incharge', 'admin', 'super_admin']) => require('./models/User').find({ role: { $in: roles }, status: 'active' }).distinct('_id');
exports.priceAt = (kind, at) => require('./models').PriceHistory.findOne({ kind, effectiveFrom: { $lte: at } }).sort({ effectiveFrom: -1 });

// In-app notification (+ Expo push when the user has a token). `key` makes it fire once per user.
exports.notify = async (userIds, title, body, type = 'info', key) => {
  const { Notification } = require('./models'); const User = require('./models/User');
  const made = [];
  for (const id of [...new Set((userIds || []).map(String))]) {
    try { await Notification.create({ user: id, title, body, type, ...(key ? { key: `${key}:${id}` } : {}) }); made.push(id); }
    catch (e) { if (e.code !== 11000) console.error('notify', e.message); }
  }
  if (!made.length) return;
  try {
    const users = await User.find({ _id: { $in: made }, pushToken: { $exists: true, $ne: null } }).select('pushToken');
    if (users.length) await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(users.map((u) => ({ to: u.pushToken, title, body, sound: 'default' }))) });
  } catch (e) { /* push is best-effort */ }
};
