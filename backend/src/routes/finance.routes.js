const { Router } = require('express');
const M = require('../models');
const U = require('../utils');
const av = require('../services/availability');
const lb = require('../services/leaderboard');
const alerts = require('../services/alerts');
const crud = require('./crud');
const reports = require('../services/reports');
const { authenticate, requirePermission } = require('../middleware/auth');
const r = Router();
r.use(authenticate);
const { need, round2 } = U;
const MGR = ['incharge', 'admin', 'super_admin'];
const myDriver = (req) => M.Driver.findOne({ user: req.user._id, deleted: { $ne: true } });
const inRange = (field, rg) => ({ [field]: { $gte: rg.start, $lt: rg.end } });
const toMap = (arr) => Object.fromEntries(arr.map((x) => [String(x._id), x]));

// ================= PRICES (history kept; old records never re-priced) =================
r.get('/prices', requirePermission('drivers.manage'), async (req, res) => res.json({ items: await M.PriceHistory.find(req.query.kind ? { kind: String(req.query.kind) } : {}).sort('-effectiveFrom').limit(60) }));
r.post('/prices', requirePermission('settings.manage'), async (req, res) => {
  const p = await M.PriceHistory.create({ kind: req.body.kind, price: Number(req.body.price), effectiveFrom: req.body.effectiveFrom ? new Date(req.body.effectiveFrom) : new Date(), setBy: req.user._id });
  await U.audit(req, 'price.set', String(p._id), { kind: p.kind, price: p.price }); res.status(201).json(p);
});

// ================= FUEL =================
r.post('/fuel', async (req, res) => {
  const b = req.body; const veh = await M.Vehicle.findOne({ _id: b.vehicle, deleted: { $ne: true } });
  need(veh && ['Diesel', 'Petrol', 'Hybrid'].includes(veh.fuelType), 400, 'Select a Diesel/Petrol vehicle');
  let driver = b.driver; if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 400, 'No driver profile'); driver = d._id; }
  const litres = Number(b.litres); need(litres > 0, 400, 'Litres must be positive'); const at = b.at ? new Date(b.at) : new Date(); need(!isNaN(at), 400, 'Invalid date');
  const kind = String(b.fuelType || veh.fuelType).toLowerCase() === 'diesel' ? 'diesel' : 'petrol';
  const mgrPrice = MGR.includes(req.user.role) && Number(b.pricePerLitre) > 0 ? Number(b.pricePerLitre) : null;
  const price = mgrPrice || (await U.priceAt(kind, at))?.price; need(price, 400, `No ${kind} price configured. Ask Super Admin to set it.`);
  const odo = b.odometer === undefined || b.odometer === '' ? undefined : Number(b.odometer); need(odo === undefined || odo >= 0, 400, 'Invalid odometer');
  const rec = { vehicle: veh._id, driver, at, fuelType: kind, litres, pricePerLitre: price, total: round2(litres * price), odometer: odo, station: b.station, receiptUrl: b.receiptUrl };
  if (b.tankStartPct !== undefined && b.tankStartPct !== '' && b.tankEndPct !== undefined && b.tankEndPct !== '' && veh.tankCapacity) {
    rec.tankStartPct = Number(b.tankStartPct); rec.tankEndPct = Number(b.tankEndPct); need(rec.tankStartPct >= rec.tankEndPct, 400, 'Start fuel % must be ≥ end %'); rec.estimatedLitres = round2(veh.tankCapacity * (rec.tankStartPct - rec.tankEndPct) / 100); // estimate only; kept apart from purchased litres
  }
  const f = await M.Fuel.create(rec); if (odo) await M.Vehicle.updateOne({ _id: veh._id }, { $max: { odometer: odo } }); res.status(201).json(f);
});
r.get('/fuel', async (req, res) => {
  const q = req.query; const f = { ...inRange('at', U.parseRange(q)) }; if (q.vehicle) f.vehicle = String(q.vehicle);
  if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 404, 'No driver profile'); f.driver = d._id; } else if (q.driver) f.driver = String(q.driver);
  res.json({ items: await M.Fuel.find(f).sort('-at').limit(200).populate('vehicle', 'number').populate('driver', 'name').lean() });
});
// Full-tank method per vehicle: km = last odometer − first odometer; litres exclude the first fill.
const consumption = (recs, qty, cost) => {
  const s = [...recs].filter((x) => x.odometer != null).sort((a, b) => a.odometer - b.odometer);
  const all = recs.reduce((t, x) => ({ q: t.q + x[qty], c: t.c + x[cost] }), { q: 0, c: 0 });
  if (s.length < 2) return { total: round2(all.q), cost: round2(all.c), km: null, efficiency: null, costPerKm: null };
  const km = s[s.length - 1].odometer - s[0].odometer; const rest = s.slice(1).reduce((t, x) => ({ q: t.q + x[qty], c: t.c + x[cost] }), { q: 0, c: 0 });
  return { total: round2(all.q), cost: round2(all.c), km, qtyForKm: round2(rest.q), efficiency: km && rest.q ? round2(km / rest.q) : null, per100km: km && rest.q ? round2(rest.q / km * 100) : null, costPerKm: km ? round2(rest.c / km) : null };
};
const summary = (Model, qty, cost) => async (req, res) => {
  const rg = U.parseRange(req.query); const recs = await Model.find(inRange('at', rg)).populate('vehicle', 'number').lean();
  const by = {}; recs.forEach((x) => { const k = String(x.vehicle?._id); (by[k] = by[k] || { vehicle: x.vehicle?.number, recs: [] }).recs.push(x); });
  const monthly = {}; recs.forEach((x) => { const m = U.monthStr(new Date(x.at)); monthly[m] = monthly[m] || { month: m, qty: 0, cost: 0 }; monthly[m].qty = round2(monthly[m].qty + x[qty]); monthly[m].cost = round2(monthly[m].cost + x[cost]); });
  res.json({ perVehicle: Object.values(by).map((v) => ({ vehicle: v.vehicle, ...consumption(v.recs, qty, cost) })), monthly: Object.values(monthly).sort((a, b) => a.month.localeCompare(b.month)) });
};
r.get('/fuel/summary', requirePermission('drivers.manage'), summary(M.Fuel, 'litres', 'total'));

// ================= EV CHARGING =================
r.post('/charging', async (req, res) => {
  const b = req.body; const veh = await M.Vehicle.findOne({ _id: b.vehicle, deleted: { $ne: true } }); need(veh && ['Electric', 'Hybrid'].includes(veh.fuelType), 400, 'Select an electric vehicle'); need(veh.batteryKwh > 0, 400, 'Set battery capacity (kWh) on the vehicle first');
  let driver = b.driver; if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 400, 'No driver profile'); driver = d._id; }
  const s = Number(b.startPct), e = Number(b.endPct); need(s >= 0 && e <= 100 && e > s, 400, 'Ending battery % must be higher than starting %');
  const at = b.at ? new Date(b.at) : new Date(); need(!isNaN(at), 400, 'Invalid date'); const price = (await U.priceAt('electricity', at))?.price; need(price, 400, 'No electricity price configured. Ask Super Admin to set it.');
  const energy = round2(veh.batteryKwh * (e - s) / 100); const eff = veh.chargingEfficiency > 0 ? veh.chargingEfficiency / 100 : null; const grid = eff ? round2(energy / eff) : energy; // grid = energy drawn from charger
  const odo = b.odometer === undefined || b.odometer === '' ? undefined : Number(b.odometer);
  const c = await M.Charging.create({ vehicle: veh._id, driver, at, startPct: s, endPct: e, energyKwh: energy, gridKwh: grid, pricePerKwh: price, cost: round2(grid * price), station: b.station, odometer: odo, receiptUrl: b.receiptUrl });
  if (odo) await M.Vehicle.updateOne({ _id: veh._id }, { $max: { odometer: odo } }); res.status(201).json(c);
});
r.get('/charging', async (req, res) => {
  const q = req.query; const f = { ...inRange('at', U.parseRange(q)) }; if (q.vehicle) f.vehicle = String(q.vehicle);
  if (req.user.role === 'driver') { const d = await myDriver(req); need(d, 404, 'No driver profile'); f.driver = d._id; } else if (q.driver) f.driver = String(q.driver);
  res.json({ items: await M.Charging.find(f).sort('-at').limit(200).populate('vehicle', 'number').populate('driver', 'name').lean() });
});
r.get('/charging/summary', requirePermission('drivers.manage'), summary(M.Charging, 'gridKwh', 'cost'));

// ================= MAINTENANCE (tyres, punctures, stepney) =================
r.use('/maintenance', crud(M.Maintenance, { name: 'maintenance', perm: 'maintenance.manage', readPerm: 'maintenance.manage', populate: { path: 'vehicle', select: 'number' },
  fields: ['vehicle', 'kind', 'date', 'odometer', 'description', 'amount', 'serviceCentre', 'billUrl', 'nextServiceDate', 'nextServiceKm', 'tyrePosition', 'tyreCondition', 'reason'],
  afterCreate: async (m, req) => {
    if (m.odometer) await M.Vehicle.updateOne({ _id: m.vehicle }, { $max: { odometer: m.odometer } });
    if (m.kind === 'stepney_usage') { const v = await M.Vehicle.findByIdAndUpdate(m.vehicle, { stepney: { available: false, usedDate: m.date, reason: m.reason || m.description } }, { new: true });
      await U.notify(await U.managerIds(), 'Stepney not available', `${v.number} has no stepney available`, 'stepney', `stepney:${v._id}:${m.date}`); }
    if (m.kind === 'stepney_repair') await M.Vehicle.updateOne({ _id: m.vehicle }, { 'stepney.available': true });
  } }));

// ================= EXPENSES / DASHBOARD =================
const groupBy = (Model, dateField, rg, sums) => Model.aggregate([{ $match: { ...inRange(dateField, rg), ...(Model.schema.path('deleted') ? { deleted: { $ne: true } } : {}) } }, { $group: { _id: '$vehicle', n: { $sum: 1 }, ...sums } }]).then(toMap);
async function expenseData(rg) {
  const [fuel, chg, mnt, trips, vehicles] = await Promise.all([
    groupBy(M.Fuel, 'at', rg, { cost: { $sum: '$total' }, qty: { $sum: '$litres' } }), groupBy(M.Charging, 'at', rg, { cost: { $sum: '$cost' }, kwh: { $sum: '$gridKwh' } }),
    M.Maintenance.aggregate([{ $match: { ...inRange('date', rg), deleted: { $ne: true } } }, { $group: { _id: { v: '$vehicle', k: '$kind' }, amount: { $sum: '$amount' } } }]),
    M.Trip.aggregate([{ $match: { status: 'completed', ...inRange('endedAt', rg) } }, { $group: { _id: '$vehicle', trips: { $sum: 1 }, km: { $sum: '$totalKm' } } }]).then(toMap), M.Vehicle.find({ deleted: { $ne: true } }).lean()]);
  const rows = vehicles.map((v) => { const id = String(v._id); const m = { tyre: 0, puncture: 0, other: 0 };
    mnt.filter((x) => String(x._id.v) === id).forEach((x) => { const k = x._id.k === 'tyre_replacement' ? 'tyre' : x._id.k === 'puncture' ? 'puncture' : 'other'; m[k] += x.amount; });
    const km = trips[id]?.km || 0; const fc = fuel[id]?.cost || 0, cc = chg[id]?.cost || 0, mc = m.tyre + m.puncture + m.other;
    return { vehicle: v.number, vehicleId: v._id, fuelType: v.fuelType, trips: trips[id]?.trips || 0, km: round2(km), fuelCost: round2(fc), fuelLitres: round2(fuel[id]?.qty || 0), chargingCost: round2(cc), chargingKwh: round2(chg[id]?.kwh || 0),
      tyreCost: round2(m.tyre), punctureCost: round2(m.puncture), otherMaintenance: round2(m.other), maintenanceCost: round2(mc), total: round2(fc + cc + mc),
      fuelPerKm: km ? round2(fc / km) : null, electricityPerKm: km ? round2(cc / km) : null, maintenancePerKm: km ? round2(mc / km) : null }; });
  const sum = (k) => round2(rows.reduce((t, x) => t + x[k], 0)); const trips_ = sum('trips');
  return { rows, totals: { fuelCost: sum('fuelCost'), chargingCost: sum('chargingCost'), tyreCost: sum('tyreCost'), punctureCost: sum('punctureCost'), otherMaintenance: sum('otherMaintenance'), maintenanceCost: sum('maintenanceCost'), total: sum('total'), km: sum('km'), trips: trips_, avgCostPerTrip: trips_ ? round2(sum('total') / trips_) : null } };
}
r.get('/expenses', requirePermission('reports.view'), async (req, res) => res.json(await expenseData(U.parseRange(req.query))));
reports.setExpense(expenseData);

r.get('/dashboard', requirePermission('trips.monitor'), async (req, res) => {
  const rg = U.parseRange(req.query); const [snap, vehicles, tripAgg, ex, mnt] = await Promise.all([av.snapshot(), M.Vehicle.find({ deleted: { $ne: true } }).lean(),
    M.Trip.aggregate([{ $match: { $or: [inRange('createdAt', rg), { status: 'ongoing' }] } }, { $group: { _id: '$status', n: { $sum: 1 } } }]), expenseData(rg),
    M.Maintenance.find({ deleted: { $ne: true } }).sort('-date').lean()]);
  const t = Object.fromEntries(tripAgg.map((x) => [x._id, x.n])); const cnt = (s) => snap.filter((d) => d.status === s).length;
  const first = (id, f) => mnt.find((m) => String(m.vehicle) === id && f(m));
  const cards = vehicles.map((v) => { const id = String(v._id); const e = ex.rows.find((x) => String(x.vehicleId) === id) || {}; const last = first(id, (m) => m.kind === 'general_service'); const nxt = first(id, (m) => m.nextServiceDate);
    return { id: v._id, number: v.number, imageUrl: v.imageUrl, vehicleType: v.vehicleType, fuelType: v.fuelType, status: v.status, odometer: v.odometer, trips: e.trips, km: e.km, fuelLitres: e.fuelLitres, electricityKwh: e.chargingKwh, fuelCost: e.fuelCost, chargingCost: e.chargingCost, maintenanceCost: e.maintenanceCost,
      lastService: last?.date, nextService: nxt?.nextServiceDate, lastPuncture: first(id, (m) => m.kind === 'puncture')?.date, lastTyreReplacement: first(id, (m) => m.kind === 'tyre_replacement')?.date,
      stepneyUsage: mnt.filter((m) => String(m.vehicle) === id && m.kind === 'stepney_usage' && m.date >= rg.start && m.date < rg.end).length, stepneyAvailable: v.stepney?.available !== false }; });
  res.json({ fleet: { totalVehicles: vehicles.length, activeVehicles: vehicles.filter((v) => v.status === 'active').length, inactiveVehicles: vehicles.filter((v) => v.status === 'inactive').length, underMaintenance: vehicles.filter((v) => v.status === 'maintenance').length,
    totalDrivers: snap.length, activeDrivers: snap.filter((d) => d.status !== 'inactive').length, availableDrivers: cnt('available'), onLeave: cnt('on_leave'), onWeeklyOff: cnt('weekly_off'), totalTrips: Object.values(t).reduce((a, b) => a + b, 0), completedTrips: t.completed || 0, ongoingTrips: t.ongoing || 0, cancelledTrips: t.cancelled || 0 }, totals: ex.totals, vehicles: cards });
});
r.get('/vehicles/:id/activity', requirePermission('trips.monitor'), async (req, res) => {
  const rg = U.parseRange(req.query); const v = req.params.id;
  const [trips, fuel, charging, maintenance] = await Promise.all([M.Trip.find({ vehicle: v, ...inRange('createdAt', rg) }).sort('-createdAt').limit(50).populate('driver', 'name').lean(), M.Fuel.find({ vehicle: v, ...inRange('at', rg) }).sort('-at').limit(50).lean(),
    M.Charging.find({ vehicle: v, ...inRange('at', rg) }).sort('-at').limit(50).lean(), M.Maintenance.find({ vehicle: v, deleted: { $ne: true }, ...inRange('date', rg) }).sort('-date').limit(50).lean()]);
  res.json({ trips, fuel, charging, maintenance });
});
r.get('/dashboard/driver', async (req, res) => {
  const d = await myDriver(req); need(d, 404, 'No driver profile'); const today = U.dayStr(); const mo = U.monthStr();
  const [att, assigned, ongoing, agg, board, news] = await Promise.all([M.Attendance.findOne({ driver: d._id, date: today }), M.Trip.find({ driver: d._id, status: { $in: ['assigned', 'accepted'] } }).populate('vehicle', 'number').sort('scheduledAt').lean(),
    M.Trip.findOne({ driver: d._id, status: 'ongoing' }).populate('vehicle', 'number').lean(), M.Trip.aggregate([{ $match: { driver: d._id, status: 'completed' } }, { $group: { _id: null, n: { $sum: 1 }, km: { $sum: '$totalKm' } } }]), lb.compute(mo), M.Announcement.find().sort('-createdAt').limit(5).lean()]);
  const mine = board.rows.find((x) => String(x.driver) === String(d._id));
  const g = d.gps || {}; const staleMs = Math.max((await M.getSettings()).gpsIntervalSec * 3, 120) * 1000;
  res.json({ driver: { name: d.name, photoUrl: d.photoUrl, shift: att?.shift || d.shift }, attendance: att?.status || 'not_marked', checkedIn: !!att && !att.checkOut && att.status === 'present', gps: g.enabled === false ? 'disabled' : g.lastAt ? (Date.now() - g.lastAt > staleMs ? 'stale' : 'live') : 'none',
    vehicle: (await M.Vehicle.findById(d.vehicle).select('number vehicleModel'))?.toObject() || null, assigned, ongoing, completedTrips: agg[0]?.n || 0, totalKm: round2(agg[0]?.km || 0), position: mine?.ranks.overall || null, driversCount: board.rows.length, announcements: news });
});

// ================= LEADERBOARD =================
r.get('/leaderboard', requirePermission('leaderboard.view'), async (req, res) => { const m = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : U.monthStr(); res.json(await lb.get(m)); });
r.get('/leaderboard/months', requirePermission('leaderboard.view'), async (req, res) => res.json({ items: [U.monthStr(), ...(await M.MonthlyLeaderboard.find().sort('-month').select('month winner.name -_id').lean())] }));

// ================= ANNOUNCEMENTS / NOTIFICATIONS =================
r.use('/announcements', crud(M.Announcement, { name: 'announcement', perm: 'announce.manage', fields: ['title', 'body'], inject: (req) => ({ createdBy: req.user._id }),
  afterCreate: async (a) => U.notify(await require('../models/User').find({ status: 'active' }).distinct('_id'), a.title, a.body || '', 'announcement') }));
r.get('/notifications', async (req, res) => { const f = { user: req.user._id }; const [items, unread] = await Promise.all([M.Notification.find(f).sort('-createdAt').limit(100).lean(), M.Notification.countDocuments({ ...f, read: false })]); res.json({ items, unread }); });
r.post('/notifications/read-all', async (req, res) => { await M.Notification.updateMany({ user: req.user._id, read: false }, { read: true }); res.json({ ok: true }); });
r.post('/notifications/push-token', async (req, res) => { await require('../models/User').updateOne({ _id: req.user._id }, { pushToken: String(req.body.token || '') }); res.json({ ok: true }); });

// ================= REPORTS =================
r.get('/reports/excel', requirePermission('reports.view'), async (req, res) => {
  const buf = await reports.excel(req.query); await U.audit(req, 'report.excel', 'xlsx', req.query);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', 'attachment; filename="fleet-report.xlsx"'); res.send(Buffer.from(buf));
});
r.get('/reports/pptx', requirePermission('reports.view'), async (req, res) => {
  const buf = await reports.pptx(req.query); await U.audit(req, 'report.pptx', 'pptx', req.query);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'); res.setHeader('Content-Disposition', 'attachment; filename="fleet-report.pptx"'); res.send(Buffer.from(buf));
});
module.exports = r;
