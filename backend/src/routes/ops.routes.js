const { Router } = require('express');
const M = require('../models');
const U = require('../utils');
const av = require('../services/availability');
const { can } = require('../config/permissions');
const { authenticate, requirePermission } = require('../middleware/auth');
const r = Router();
r.use(authenticate);
const { need } = U;
const MGR = ['incharge', 'admin', 'super_admin'];
const isMgr = (req) => MGR.includes(req.user.role);
const myDriver = (req) => M.Driver.findOne({ user: req.user._id, deleted: { $ne: true } });
const userOf = async (driverId) => (await M.Driver.findById(driverId))?.user;
const popTrip = (q) => q.populate('driver', 'name photoUrl').populate('vehicle', 'number vehicleModel');

// ================= TRIPS =================
r.post('/trips', async (req, res) => {
  const b = req.body; const S = await M.getSettings();
  need(b.from && b.to && b.guestName && b.purpose, 400, 'Start location, destination, guest name and purpose are required');
  const veh = await M.Vehicle.findOne({ _id: b.vehicle, deleted: { $ne: true } }); need(veh, 400, 'Vehicle not found'); need(veh.status === 'active', 400, 'Vehicle is not active');
  const base = { from: b.from, to: b.to, guestName: b.guestName, guestMobile: b.guestMobile, purpose: b.purpose, vehicle: veh._id, createdBy: req.user._id };
  if (req.user.role === 'driver') {
    const d = await myDriver(req); need(d && d.status === 'active', 400, 'No active driver profile');
    const startKm = Number(b.startKm); need(Number.isFinite(startKm) && startKm >= veh.odometer, 400, `Starting km must be at least the current odometer (${veh.odometer})`);
    const off = await av.unavailable(d._id, new Date()); need(!off, 400, off ? `You are marked as ${off.replace('_', ' ')} today` : '');
    need(!(await av.conflicts({ driver: d._id, vehicle: veh._id, at: new Date(), windowH: S.tripWindowHours })).length, 409, 'You or the vehicle have a conflicting trip');
    const t = await M.Trip.create({ ...base, driver: d._id, source: 'driver', status: 'ongoing', startKm, startedAt: new Date(), scheduledAt: new Date(), startCoords: b.startCoords });
    await U.notify(await U.managerIds(), 'Trip started', `${d.name} started ${t.from} → ${t.to} in ${veh.number}`, 'trip'); return res.status(201).json(t);
  }
  need(can(req.user.role, 'trips.create'), 403, 'Only Incharge can create and assign trips');
  const d = await M.Driver.findOne({ _id: b.driver, deleted: { $ne: true } }); need(d && d.status === 'active', 400, 'Select an active driver');
  const at = new Date(b.scheduledAt); need(!isNaN(at), 400, 'Valid date and time required');
  const off = await av.unavailable(d._id, at); need(!off, 409, off ? `Driver is on ${off.replace('_', ' ')} on that date` : '');
  need(!(await av.conflicts({ driver: d._id, vehicle: veh._id, at, windowH: S.tripWindowHours })).length, 409, 'Driver or vehicle already has an overlapping trip');
  const t = await M.Trip.create({ ...base, driver: d._id, source: 'incharge', status: 'assigned', scheduledAt: at, instructions: b.instructions });
  await U.notify([d.user], 'New trip assigned', `${t.from} → ${t.to} at ${at.toISOString().slice(0, 16).replace('T', ' ')} (${veh.number})`, 'trip');
  await U.audit(req, 'trip.assigned', String(t._id)); res.status(201).json(t);
});
r.get('/trips', async (req, res) => {
  const f = {}; const q = req.query; const { start, end } = U.parseRange(q);
  if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 404, 'No driver profile'); f.driver = d._id; } else if (q.driver) f.driver = String(q.driver);
  if (q.status) f.status = String(q.status); if (q.vehicle) f.vehicle = String(q.vehicle);
  if (q.range || q.from || q.to) f.createdAt = { $gte: start, $lt: end };
  const lim = Math.min(+q.limit || 50, 200);
  const [items, total] = await Promise.all([popTrip(M.Trip.find(f).sort('-createdAt').skip((Math.max(+q.page, 1) - 1 || 0) * lim).limit(lim)), M.Trip.countDocuments(f)]);
  res.json({ items, total });
});
const ownTrip = async (req) => { const t = await M.Trip.findById(req.params.id); need(t, 404, 'Trip not found'); if (req.user.role === 'driver') { const d = await myDriver(req); need(d && String(t.driver) === String(d._id), 403, 'Not your trip'); } return t; };
const tellMgr = (t, title, msg) => U.managerIds().then((ids) => U.notify(ids, title, msg, 'trip'));
r.post('/trips/:id/accept', async (req, res) => { const t = await ownTrip(req); need(req.user.role === 'driver' && t.status === 'assigned', 400, 'Only an assigned trip can be accepted'); t.status = 'accepted'; await t.save(); await tellMgr(t, 'Trip accepted', `${t.from} → ${t.to} accepted`); res.json(t); });
r.post('/trips/:id/reject', async (req, res) => { const t = await ownTrip(req); need(req.user.role === 'driver' && t.status === 'assigned', 400, 'Only an assigned trip can be rejected'); t.status = 'rejected'; t.cancelReason = req.body.reason; await t.save(); await tellMgr(t, 'Trip rejected', `${t.from} → ${t.to} rejected${req.body.reason ? `: ${req.body.reason}` : ''}`); res.json(t); });
r.post('/trips/:id/start', async (req, res) => {
  const t = await ownTrip(req); need(req.user.role === 'driver' && t.status === 'accepted', 400, 'Accept the trip before starting it');
  const veh = await M.Vehicle.findById(t.vehicle); const startKm = Number(req.body.startKm); need(Number.isFinite(startKm) && startKm >= veh.odometer, 400, `Starting km must be at least ${veh.odometer}`);
  need(!(await M.Trip.exists({ status: 'ongoing', _id: { $ne: t._id }, $or: [{ driver: t.driver }, { vehicle: t.vehicle }] })), 409, 'Driver or vehicle is on another ongoing trip');
  Object.assign(t, { status: 'ongoing', startKm, startedAt: new Date(), startCoords: req.body.startCoords }); await t.save(); await tellMgr(t, 'Trip started', `${t.from} → ${t.to}`); res.json(t);
});
r.post('/trips/:id/end', async (req, res) => {
  const t = await ownTrip(req); need(req.user.role === 'driver' && t.status === 'ongoing', 400, 'Trip is not ongoing');
  const endKm = Number(req.body.endKm); need(Number.isFinite(endKm) && endKm >= t.startKm, 400, `Ending km cannot be lower than starting km (${t.startKm})`);
  Object.assign(t, { status: 'completed', endKm, totalKm: U.round2(endKm - t.startKm), endedAt: new Date(), remarks: req.body.remarks, destinationConfirmed: req.body.destinationConfirmed !== false }); await t.save();
  await M.Vehicle.updateOne({ _id: t.vehicle }, { $max: { odometer: endKm } }); await tellMgr(t, 'Trip completed', `${t.from} → ${t.to}, ${t.totalKm} km`); res.json(t);
});
r.post('/trips/:id/cancel', async (req, res) => {
  const t = await ownTrip(req); need(req.body.reason, 400, 'Cancellation reason required'); need(['assigned', 'accepted', 'ongoing'].includes(t.status), 400, 'Trip can no longer be cancelled');
  need(req.user.role === 'driver' || can(req.user.role, 'trips.create'), 403, 'Not allowed');
  Object.assign(t, { status: 'cancelled', cancelReason: req.body.reason, cancelledAt: new Date() }); await t.save();
  if (req.user.role === 'driver') await tellMgr(t, 'Trip cancelled', `${t.from} → ${t.to}: ${req.body.reason}`); else await U.notify([await userOf(t.driver)], 'Trip cancelled', `${t.from} → ${t.to}: ${req.body.reason}`, 'trip');
  await U.audit(req, 'trip.cancelled', String(t._id), { reason: req.body.reason }); res.json(t);
});

// ================= ATTENDANCE =================
r.post('/attendance/checkin', async (req, res) => {
  const d = await myDriver(req); need(d && d.status === 'active', 400, 'No active driver profile'); const S = await M.getSettings();
  need(S.shifts.some((s) => s.name === req.body.shift), 400, 'Choose a valid shift');
  const off = await av.unavailable(d._id, new Date()); need(!off, 400, off ? `You are marked as ${off.replace('_', ' ')} today` : '');
  try { res.status(201).json(await M.Attendance.create({ driver: d._id, date: U.dayStr(), shift: req.body.shift, status: 'present', checkIn: new Date(), coords: req.body.coords, markedBy: req.user._id })); }
  catch (e) { if (e.code === 11000) need(false, 409, 'Attendance already marked for today'); throw e; }
});
r.post('/attendance/checkout', async (req, res) => {
  const d = await myDriver(req); need(d, 400, 'No driver profile');
  need(!(await M.Trip.exists({ driver: d._id, status: 'ongoing' })), 400, 'Complete your ongoing trip first');
  const a = await M.Attendance.findOneAndUpdate({ driver: d._id, date: U.dayStr(), status: 'present', checkOut: null }, { checkOut: new Date() }, { new: true }); need(a, 400, 'No open check-in for today'); res.json(a);
});
r.get('/attendance', async (req, res) => {
  const q = req.query; const { start, end } = U.parseRange(q); const f = {};
  if (q.range || q.from || q.to || q.month) f.date = { $gte: U.dayStr(start), $lt: U.dayStr(end) };
  if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 404, 'No driver profile'); f.driver = d._id; } else if (q.driver) f.driver = String(q.driver);
  if (q.shift) f.shift = String(q.shift);
  res.json({ items: await M.Attendance.find(f).sort('-date').limit(200).populate('driver', 'name photoUrl').lean() });
});
r.post('/attendance', requirePermission('drivers.manage'), async (req, res) => { // manual entry / correction with audit history
  const { driver, date, status, shift, reason } = req.body; need(driver && /^\d{4}-\d{2}-\d{2}$/.test(date || '') && status && reason, 400, 'Driver, date, status and reason are required');
  need(['present', 'absent', 'leave', 'weekly_off'].includes(status), 400, 'Invalid status');
  const a = await M.Attendance.findOne({ driver, date });
  if (a) { a.corrections.push({ by: req.user._id, at: new Date(), from: { status: a.status, shift: a.shift }, reason }); a.status = status; if (shift) a.shift = shift; await a.save(); await U.audit(req, 'attendance.corrected', String(a._id), { reason }); return res.json(a); }
  const n = await M.Attendance.create({ driver, date, status, shift, markedBy: req.user._id, corrections: [{ by: req.user._id, at: new Date(), from: {}, reason }] }); await U.audit(req, 'attendance.manual', String(n._id)); res.status(201).json(n);
});

// ================= LEAVE / WEEKLY OFF =================
r.get('/leaves', async (req, res) => {
  const f = {}; if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 404, 'No driver profile'); f.driver = d._id; } else if (req.query.status) f.status = String(req.query.status);
  res.json({ items: await M.Leave.find(f).sort('-createdAt').limit(200).populate('driver', 'name').lean() });
});
r.post('/leaves', async (req, res) => {
  const b = req.body; need(['weekly_off', 'planned', 'emergency'].includes(b.kind) && /^\d{4}-\d{2}-\d{2}$/.test(b.fromDate || '') && /^\d{4}-\d{2}-\d{2}$/.test(b.toDate || '') && b.toDate >= b.fromDate, 400, 'Valid type and date range required (YYYY-MM-DD)');
  if (req.user.role === 'driver') { need(b.kind !== 'weekly_off', 403, 'Weekly off is set by Incharge/Admin'); const d = await myDriver(req); need(d, 400, 'No driver profile');
    const l = await M.Leave.create({ driver: d._id, kind: b.kind, fromDate: b.fromDate, toDate: b.toDate, reason: b.reason }); await U.notify(await U.managerIds(), 'Leave request', `${d.name}: ${b.kind} ${b.fromDate} to ${b.toDate}`, 'leave'); return res.status(201).json(l); }
  need(isMgr(req) && b.driver, 400, 'Driver required');
  const l = await M.Leave.create({ driver: b.driver, kind: b.kind, fromDate: b.fromDate, toDate: b.toDate, reason: b.reason, status: 'approved', decidedBy: req.user._id });
  await U.notify([await userOf(b.driver)], 'Leave / weekly off recorded', `${b.kind.replace('_', ' ')} ${b.fromDate} to ${b.toDate}`, 'leave'); await U.audit(req, 'leave.created', String(l._id)); res.status(201).json(l);
});
r.post('/leaves/:id/decision', requirePermission('drivers.manage'), async (req, res) => {
  need(['approved', 'rejected'].includes(req.body.status), 400, 'approved or rejected'); const l = await M.Leave.findByIdAndUpdate(req.params.id, { status: req.body.status, decidedBy: req.user._id }, { new: true }); need(l, 404, 'Not found');
  await U.notify([await userOf(l.driver)], `Leave ${l.status}`, `${l.fromDate} to ${l.toDate}`, 'leave'); await U.audit(req, 'leave.decided', String(l._id), { status: l.status }); res.json(l);
});

// ================= GPS / TRACKING =================
r.post('/locations', async (req, res) => {
  const d = await myDriver(req); need(d, 400, 'Driver only'); const { lat, lng, accuracy } = req.body; need(Number.isFinite(+lat) && Number.isFinite(+lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180, 400, 'Bad coordinates');
  const trip = await M.Trip.findOne({ driver: d._id, status: 'ongoing' }).select('_id'); const at = new Date();
  await M.Location.create({ driver: d._id, trip: trip?._id, lat, lng, accuracy, at });
  const wasOff = d.gps?.enabled === false || d.gps?.alerted;
  await M.Driver.updateOne({ _id: d._id }, { gps: { enabled: true, lat, lng, accuracy, lastAt: at, alerted: false } });
  if (wasOff) await U.notify(await U.managerIds(), 'GPS restored', `${d.name}'s location updates have resumed`, 'gps');
  res.json({ ok: true });
});
r.post('/locations/status', async (req, res) => {
  const d = await myDriver(req); need(d, 400, 'Driver only'); if (req.body.enabled !== false) return res.json({ ok: true });
  if (d.gps?.enabled !== false) { await M.Driver.updateOne({ _id: d._id }, { 'gps.enabled': false }); await U.notify(await U.managerIds(), 'GPS disabled', `${d.name} turned off location or revoked permission${d.gps?.lastAt ? ` (last known ${d.gps.lastAt.toISOString().slice(0, 16)})` : ''}`, 'gps'); }
  res.json({ ok: true });
});
r.get('/tracking', requirePermission('tracking.view'), async (req, res) => { let items = await av.snapshot(); if (req.query.shift) items = items.filter((i) => i.shift === req.query.shift); res.json({ items }); });
r.get('/tracking/:driverId/route', requirePermission('tracking.view'), async (req, res) => {
  const f = { driver: req.params.driverId }; if (req.query.trip) f.trip = String(req.query.trip);
  const pts = await M.Location.find(f).sort('-at').limit(300).select('lat lng at -_id').lean(); res.json({ points: pts.reverse() });
});
module.exports = r;
