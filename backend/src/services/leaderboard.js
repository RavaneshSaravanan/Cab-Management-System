const M = require('../models');
const U = require('../utils');

// Score = sum(weight_i * value_i / max_i) / sum(weights) * 100 over four metrics, so each metric is
// normalised against the best driver for the month before weighting (different units never added raw).
exports.compute = async (ym) => {
  const S = await M.getSettings(); const W = S.weights || {}; const { start, end } = U.monthRange(ym);
  const today = U.dayStr(); const first = `${ym}-01`; const last = `${ym}-31`;
  const [drivers, trips, cancelled, att, leaves] = await Promise.all([
    M.Driver.find({ deleted: { $ne: true } }).lean(),
    M.Trip.aggregate([{ $match: { status: 'completed', endedAt: { $gte: start, $lt: end } } }, { $group: { _id: '$driver', trips: { $sum: 1 }, km: { $sum: '$totalKm' } } }]),
    M.Trip.aggregate([{ $match: { status: 'cancelled', cancelledAt: { $gte: start, $lt: end } } }, { $group: { _id: '$driver', n: { $sum: 1 } } }]),
    M.Attendance.find({ date: { $gte: first, $lte: last }, status: 'present' }).lean(),
    M.Leave.find({ status: 'approved', fromDate: { $lte: last }, toDate: { $gte: first } }).lean(),
  ]);
  const monthDays = (() => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); })();
  const days = ym === U.monthStr() ? Number(today.slice(8)) : monthDays;
  const rows = drivers.map((d) => {
    const id = String(d._id); const t = trips.find((x) => String(x._id) === id) || {}; const c = cancelled.find((x) => String(x._id) === id);
    const mine = att.filter((a) => String(a.driver) === id);
    const shifts = {}; mine.forEach((a) => { shifts[a.shift] = (shifts[a.shift] || 0) + 1; });
    const off = new Set(); leaves.filter((l) => String(l.driver) === id).forEach((l) => U.daysBetween(l.fromDate, l.toDate).forEach((x) => { if (x >= first && x <= `${ym}-${String(days).padStart(2, '0')}`) off.add(x); }));
    const expected = Math.max(days - off.size, 1);
    return { driver: d._id, name: d.name, photoUrl: d.photoUrl, completedTrips: t.trips || 0, cancelledTrips: c?.n || 0, totalTrips: (t.trips || 0) + (c?.n || 0),
      km: Math.round((t.km || 0) * 10) / 10, workingDays: mine.length, attendanceRate: Math.round(Math.min(1, mine.length / expected) * 1000) / 10,
      shifts, dayShift: shifts['Day Shift'] || 0, nightShift: shifts['Night Shift'] || 0, aShift: shifts['A Shift'] || 0, bShift: shifts['B Shift'] || 0, cShift: shifts['C Shift'] || 0 };
  });
  const mx = (k) => Math.max(...rows.map((r) => r[k]), 0) || 1; const sw = (W.trips || 0) + (W.km || 0) + (W.attendance || 0) + (W.workingDays || 0) || 1;
  rows.forEach((r) => { r.score = Math.round(((W.trips || 0) * r.completedTrips / mx('completedTrips') + (W.km || 0) * r.km / mx('km') + (W.attendance || 0) * r.attendanceRate / mx('attendanceRate') + (W.workingDays || 0) * r.workingDays / mx('workingDays')) / sw * 1000) / 10; });
  const rank = (key) => [...rows].sort((a, b) => b[key] - a[key]).map((r, i) => [String(r.driver), i + 1]);
  const rk = { trips: rank('completedTrips'), km: rank('km'), attendance: rank('attendanceRate'), workingDays: rank('workingDays'), overall: rank('score') };
  rows.forEach((r) => { r.ranks = {}; Object.keys(rk).forEach((k) => { r.ranks[k] = rk[k].find((x) => x[0] === String(r.driver))[1]; }); });
  rows.sort((a, b) => b.score - a.score);
  return { month: ym, weights: W, rows, winner: rows[0] && rows[0].score > 0 ? rows[0] : null, elapsedDays: days,
    method: 'Overall score (0-100) = weighted average of four metrics, each divided by the best driver’s value that month: completed trips, kilometres, attendance rate, working days. Weights are set by Super Admin.' };
};

exports.get = async (ym) => {
  if (ym !== U.monthStr()) { const s = await M.MonthlyLeaderboard.findOne({ month: ym }).lean(); if (s) return { ...s, frozen: true, method: 'Frozen monthly snapshot.' }; }
  return exports.compute(ym);
};

// Closes the previous month once: freezes ranking, announces winner, notifies everyone.
exports.closePreviousMonth = async () => {
  const ym = U.prevMonth(U.monthStr());
  if (await M.MonthlyLeaderboard.exists({ month: ym })) return;
  const d = await exports.compute(ym);
  if (!d.rows.length) return;
  try { await M.MonthlyLeaderboard.create({ month: ym, rows: d.rows, winner: d.winner, weights: d.weights, generatedAt: new Date() }); } catch (e) { if (e.code === 11000) return; throw e; }
  const top = d.rows.slice(0, 3).map((r, i) => `${i + 1}. ${r.name} (${r.score})`).join('  ');
  const title = d.winner ? `🏆 ${ym} top driver: ${d.winner.name}` : `Monthly leaderboard ${ym}`;
  await M.Announcement.create({ title, body: `Top performers: ${top}` });
  const ids = await require('../models/User').find({ status: 'active' }).distinct('_id');
  await U.notify(ids, title, top, 'leaderboard', `lb:${ym}`);
};
