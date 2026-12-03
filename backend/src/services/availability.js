const M = require('../models');
const U = require('../utils');

// Returns leave kind if the driver is on approved leave/weekly off on that date, else null.
exports.unavailable = async (driverId, date) => {
  const ds = U.dayStr(date);
  const l = await M.Leave.findOne({ driver: driverId, status: 'approved', fromDate: { $lte: ds }, toDate: { $gte: ds } });
  return l ? l.kind : null;
};

// Trips that overlap for the same driver OR vehicle (ongoing always conflicts; scheduled ones within the window).
exports.conflicts = async ({ driver, vehicle, at, excludeId, windowH = 2 }) => {
  const f = { status: { $in: ['assigned', 'accepted', 'ongoing'] }, $or: [{ driver }, { vehicle }] };
  if (excludeId) f._id = { $ne: excludeId };
  const trips = await M.Trip.find(f);
  return trips.filter((t) => t.status === 'ongoing' || Math.abs(new Date(t.scheduledAt || t.startedAt) - at) < windowH * 36e5);
};

// Live board used by Tracking + Availability pages. GPS is never shown as live when updates stopped.
exports.snapshot = async () => {
  const S = await M.getSettings(); const today = U.dayStr(); const staleMs = Math.max(S.gpsIntervalSec * 3, 120) * 1000;
  const [drivers, ongoing, att, leaves] = await Promise.all([
    M.Driver.find({ deleted: { $ne: true } }).populate('vehicle', 'number').lean(),
    M.Trip.find({ status: 'ongoing' }).populate('vehicle', 'number').lean(),
    M.Attendance.find({ date: today }).lean(),
    M.Leave.find({ status: 'approved', fromDate: { $lte: today }, toDate: { $gte: today } }).lean(),
  ]);
  return drivers.map((d) => {
    const id = String(d._id);
    const trip = ongoing.find((t) => String(t.driver) === id);
    const a = att.find((x) => String(x.driver) === id && x.status === 'present');
    const lv = leaves.find((x) => String(x.driver) === id);
    let status = 'not_checked_in';
    if (d.status !== 'active') status = 'inactive';
    else if (lv) status = lv.kind === 'weekly_off' ? 'weekly_off' : 'on_leave';
    else if (trip) status = 'on_trip';
    else if (a && !a.checkOut) status = 'available';
    const g = d.gps || {}; let gps = 'none';
    if (g.enabled === false) gps = 'disabled';
    else if (g.lastAt) gps = Date.now() - new Date(g.lastAt) > staleMs ? 'stale' : 'live';
    return {
      id: d._id, name: d.name, photoUrl: d.photoUrl, vehicle: trip?.vehicle?.number || d.vehicle?.number || null,
      shift: a?.shift || d.shift || null, status, bright: status === 'on_trip' || status === 'available',
      trip: trip ? { id: trip._id, from: trip.from, to: trip.to } : null,
      gps: { status: gps, lat: g.lat, lng: g.lng, lastAt: g.lastAt },
    };
  });
};
