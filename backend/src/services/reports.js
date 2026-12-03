const ExcelJS = require('exceljs');
const Pptx = require('pptxgenjs');
const path = require('path');
const fs = require('fs');
const M = require('../models');
const U = require('../utils');
const lb = require('./leaderboard');
const alerts = require('./alerts');
let expenseData; exports.setExpense = (fn) => { expenseData = fn; };
const D = (d) => (d ? U.dayStr(new Date(d)) : '');
const VIOLET = '7C3AED';

async function load(q) {
  const rg = U.parseRange(q); const has = q.range || q.from || q.to || q.month;
  const vf = q.vehicle ? { vehicle: q.vehicle } : {}; const df = q.driver ? { driver: q.driver } : {};
  const [vehicles, drivers, trips, att, fuel, chg, mnt, ex, docs, board, snaps] = await Promise.all([
    M.Vehicle.find({ deleted: { $ne: true }, ...(q.vehicle ? { _id: q.vehicle } : {}) }).lean(),
    M.Driver.find({ deleted: { $ne: true }, ...(q.driver ? { _id: q.driver } : {}) }).populate('vehicle', 'number').lean(),
    M.Trip.find({ ...vf, ...df, ...(has ? { createdAt: { $gte: rg.start, $lt: rg.end } } : {}) }).populate('driver', 'name').populate('vehicle', 'number').lean(),
    M.Attendance.find({ ...df, ...(q.shift ? { shift: q.shift } : {}), ...(has ? { date: { $gte: U.dayStr(rg.start), $lt: U.dayStr(rg.end) } } : {}) }).populate('driver', 'name').lean(),
    M.Fuel.find({ ...vf, ...df, ...(has ? { at: { $gte: rg.start, $lt: rg.end } } : {}) }).populate('vehicle', 'number').populate('driver', 'name').lean(),
    M.Charging.find({ ...vf, ...df, ...(has ? { at: { $gte: rg.start, $lt: rg.end } } : {}) }).populate('vehicle', 'number').populate('driver', 'name').lean(),
    M.Maintenance.find({ deleted: { $ne: true }, ...vf, ...(has ? { date: { $gte: rg.start, $lt: rg.end } } : {}) }).populate('vehicle', 'number').lean(),
    expenseData(has ? rg : { start: new Date(0), end: new Date(4102444800000) }), alerts.all(), lb.get(q.month || U.monthStr()), M.MonthlyLeaderboard.find().sort('-month').lean()]);
  return { rg, vehicles, drivers, trips, att, fuel, chg, mnt, ex, docs, board, snaps, label: q.month || (has ? `${D(rg.start)} to ${D(new Date(Math.min(+rg.end, Date.now())))}` : 'All time') };
}

exports.excel = async (q) => {
  const d = await load(q); const S = await M.getSettings(); const wb = new ExcelJS.Workbook(); wb.creator = S.appName;
  const sheet = (name, cols, rows, sums = []) => {
    const ws = wb.addWorksheet(name); ws.columns = cols.map(([h, k, w]) => ({ header: h, key: k, width: w || 16 }));
    rows.forEach((r) => ws.addRow(r)); const h = ws.getRow(1); h.font = { bold: true, color: { argb: 'FFFFFFFF' } }; h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${VIOLET}` } };
    ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    if (sums.length && rows.length) { const t = ws.addRow({ [cols[0][1]]: 'TOTAL' }); sums.forEach((k) => { const i = cols.findIndex((c) => c[1] === k) + 1; const L = ws.getColumn(i).letter; t.getCell(i).value = { formula: `SUM(${L}2:${L}${rows.length + 1})` }; }); t.font = { bold: true }; }
  };
  const f = d.board.rows; const T = d.ex.totals;
  sheet('Fleet Summary', [['Metric', 'm', 30], ['Value', 'v', 20]], [{ m: 'Period', v: d.label }, { m: 'Vehicles', v: d.vehicles.length }, { m: 'Drivers', v: d.drivers.length }, { m: 'Trips', v: d.trips.length }, { m: 'Completed trips', v: d.trips.filter((t) => t.status === 'completed').length },
    { m: 'Kilometres (completed trips)', v: T.km }, { m: 'Fuel cost', v: T.fuelCost }, { m: 'Charging cost', v: T.chargingCost }, { m: 'Maintenance cost', v: T.maintenanceCost }, { m: 'Total fleet cost', v: T.total }, { m: 'Average cost per trip', v: T.avgCostPerTrip }]);
  sheet('Vehicle Details', [['Number', 'number'], ['Company', 'company'], ['Model', 'vehicleModel'], ['Type', 'vehicleType'], ['Fuel', 'fuelType'], ['Status', 'status'], ['Odometer', 'odometer'], ['Registered', 'reg'], ['Stepney available', 'st']], d.vehicles.map((v) => ({ ...v, reg: D(v.registrationDate), st: v.stepney?.available === false ? 'No' : 'Yes' })));
  sheet('Driver Details', [['Name', 'name'], ['Mobile', 'mobile'], ['Licence No', 'licenceNumber', 20], ['Licence expiry', 'exp'], ['Joined', 'join'], ['Status', 'status'], ['Vehicle', 'veh'], ['Shift', 'shift']], d.drivers.map((x) => ({ ...x, exp: D(x.expiryDate), join: D(x.joiningDate), veh: x.vehicle?.number || '' })));
  sheet('Trip History', [['Date', 'date'], ['Driver', 'drv'], ['Vehicle', 'veh'], ['From', 'from', 22], ['To', 'to', 22], ['Guest', 'guestName'], ['Purpose', 'purpose', 22], ['Status', 'status'], ['Start km', 'startKm'], ['End km', 'endKm'], ['Total km', 'totalKm']],
    d.trips.map((t) => ({ ...t, date: D(t.startedAt || t.scheduledAt || t.createdAt), drv: t.driver?.name, veh: t.vehicle?.number })), ['totalKm']);
  sheet('Driver Performance', [['Driver', 'name', 22], ['Completed trips', 'completedTrips'], ['Cancelled', 'cancelledTrips'], ['Km', 'km'], ['Working days', 'workingDays'], ['Attendance %', 'attendanceRate'], ['Score', 'score']], f, ['completedTrips', 'cancelledTrips', 'km', 'workingDays']);
  sheet('Attendance', [['Date', 'date'], ['Driver', 'drv'], ['Shift', 'shift'], ['Status', 'status'], ['Check-in', 'ci'], ['Check-out', 'co']], d.att.map((a) => ({ ...a, drv: a.driver?.name, ci: a.checkIn ? a.checkIn.toISOString() : '', co: a.checkOut ? a.checkOut.toISOString() : '' })));
  const sh = {}; d.att.forEach((a) => { const k = `${a.shift || '-'}|${a.status}`; sh[k] = (sh[k] || 0) + 1; });
  sheet('Shift Summary', [['Shift', 'shift'], ['Status', 'status'], ['Records', 'n']], Object.entries(sh).map(([k, n]) => ({ shift: k.split('|')[0], status: k.split('|')[1], n })), ['n']);
  sheet('Fuel Consumption', [['Date', 'date'], ['Vehicle', 'veh'], ['Driver', 'drv'], ['Fuel', 'fuelType'], ['Litres', 'litres'], ['Price/L', 'pricePerLitre'], ['Amount', 'total'], ['Odometer', 'odometer'], ['Station', 'station', 22]], d.fuel.map((x) => ({ ...x, date: D(x.at), veh: x.vehicle?.number, drv: x.driver?.name })), ['litres', 'total']);
  sheet('EV Charging', [['Date', 'date'], ['Vehicle', 'veh'], ['Driver', 'drv'], ['Start %', 'startPct'], ['End %', 'endPct'], ['kWh stored', 'energyKwh'], ['kWh from charger', 'gridKwh'], ['Price/kWh', 'pricePerKwh'], ['Cost', 'cost'], ['Station', 'station', 22]], d.chg.map((x) => ({ ...x, date: D(x.at), veh: x.vehicle?.number, drv: x.driver?.name })), ['energyKwh', 'gridKwh', 'cost']);
  sheet('Maintenance History', [['Date', 'date'], ['Vehicle', 'veh'], ['Type', 'kind', 20], ['Odometer', 'odometer'], ['Description', 'description', 28], ['Amount', 'amount'], ['Service centre', 'serviceCentre', 20], ['Next service', 'next']], d.mnt.map((x) => ({ ...x, date: D(x.date), veh: x.vehicle?.number, next: D(x.nextServiceDate) })), ['amount']);
  sheet('Document Expiry', [['Item', 'title', 24], ['For', 'subject'], ['Expiry', 'exp'], ['Days left', 'daysLeft'], ['Alert', 'level']], d.docs.filter((x) => x.expiry).map((x) => ({ ...x, exp: D(x.expiry) })));
  sheet('Vehicle Expenses', [['Vehicle', 'vehicle'], ['Fuel', 'fuelCost'], ['Charging', 'chargingCost'], ['Tyres', 'tyreCost'], ['Punctures', 'punctureCost'], ['Other maint.', 'otherMaintenance'], ['Total', 'total'], ['Km', 'km'], ['Trips', 'trips']], d.ex.rows, ['fuelCost', 'chargingCost', 'tyreCost', 'punctureCost', 'otherMaintenance', 'total', 'km', 'trips']);
  const ml = []; d.snaps.forEach((s) => s.rows.forEach((r) => ml.push({ month: s.month, rank: r.ranks?.overall, name: r.name, trips: r.completedTrips, km: r.km, days: r.workingDays, score: r.score })));
  sheet('Monthly Leaderboard', [['Month', 'month'], ['Rank', 'rank'], ['Driver', 'name', 22], ['Trips', 'trips'], ['Km', 'km'], ['Working days', 'days'], ['Score', 'score']], ml);
  return wb.xlsx.writeBuffer();
};

exports.pptx = async (q) => {
  const d = await load(q); const S = await M.getSettings(); const p = new Pptx(); p.layout = 'LAYOUT_WIDE';
  const hdr = (s, title) => { s.background = { color: 'FFFFFF' }; s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: VIOLET } }); s.addText(title, { x: 0.5, y: 0.1, w: 10, h: 0.7, fontSize: 24, bold: true, color: 'FFFFFF' }); logo(s); };
  const logoPath = S.logoUrl && S.logoUrl.startsWith('/api/files/') ? path.join(__dirname, '../../uploads/files', path.basename(S.logoUrl)) : null;
  const logo = (s) => { if (logoPath && fs.existsSync(logoPath)) s.addImage({ path: logoPath, x: 12.2, y: 0.1, w: 0.7, h: 0.7 }); };
  const chart = (s, type, data, opt) => (data[0].labels.length ? s.addChart(type, data, { x: 0.6, y: 1.2, w: 12, h: 5.6, chartColors: ['7C3AED', 'A78BFA', 'C4B5FD', '5B21B6', 'DDD6FE', '4C1D95'], showLegend: true, legendPos: 'b', showValue: true, ...opt }) : s.addText('No data for this period', { x: 0.6, y: 3, w: 12, h: 1, fontSize: 20, color: '6B7280', align: 'center' }));
  const R = d.ex.rows; const T = d.ex.totals;
  let s = p.addSlide(); s.background = { color: VIOLET }; s.addText(S.companyName || S.appName, { x: 0.8, y: 2.2, w: 11, h: 1, fontSize: 40, bold: true, color: 'FFFFFF' }); s.addText(`Fleet & Driver Report · ${d.label}`, { x: 0.8, y: 3.3, w: 11, h: 0.6, fontSize: 22, color: 'EDE9FE' }); logo(s);
  s = p.addSlide(); hdr(s, 'Dashboard Summary');
  [['Vehicles', d.vehicles.length], ['Drivers', d.drivers.length], ['Trips', T.trips], ['Km driven', T.km], ['Fleet cost', T.total], ['Cost / trip', T.avgCostPerTrip ?? '-']].forEach(([k, v], i) => { const x = 0.6 + (i % 3) * 4.1, y = 1.4 + Math.floor(i / 3) * 2.6; s.addShape(p.ShapeType.roundRect, { x, y, w: 3.8, h: 2.2, fill: { color: 'EDE9FE' }, rectRadius: 0.15 }); s.addText(String(v), { x, y: y + 0.3, w: 3.8, h: 1, fontSize: 36, bold: true, color: '5B21B6', align: 'center' }); s.addText(k, { x, y: y + 1.3, w: 3.8, h: 0.6, fontSize: 16, color: '4C1D95', align: 'center' }); });
  s = p.addSlide(); hdr(s, 'Vehicle-wise Total Cost'); chart(s, p.charts.BAR, [{ name: 'Total cost', labels: R.map((x) => x.vehicle), values: R.map((x) => x.total) }], { barDir: 'col' });
  s = p.addSlide(); hdr(s, 'Expense Split'); chart(s, p.charts.PIE, [{ name: 'Expenses', labels: ['Fuel', 'EV charging', 'Tyres', 'Punctures', 'Other maintenance'], values: [T.fuelCost, T.chargingCost, T.tyreCost, T.punctureCost, T.otherMaintenance] }], {});
  s = p.addSlide(); hdr(s, 'Fuel vs Charging Cost by Vehicle'); chart(s, p.charts.BAR, [{ name: 'Fuel', labels: R.map((x) => x.vehicle), values: R.map((x) => x.fuelCost) }, { name: 'Charging', labels: R.map((x) => x.vehicle), values: R.map((x) => x.chargingCost) }], { barDir: 'col', barGrouping: 'clustered' });
  s = p.addSlide(); hdr(s, 'Vehicle-wise Kilometres'); chart(s, p.charts.BAR, [{ name: 'Km', labels: R.map((x) => x.vehicle), values: R.map((x) => x.km) }], { barDir: 'bar' });
  const f = d.board.rows;
  s = p.addSlide(); hdr(s, 'Driver-wise Performance'); chart(s, p.charts.BAR, [{ name: 'Completed trips', labels: f.map((x) => x.name), values: f.map((x) => x.completedTrips) }, { name: 'Working days', labels: f.map((x) => x.name), values: f.map((x) => x.workingDays) }], { barDir: 'col', barGrouping: 'clustered' });
  const mt = {}; d.mnt.forEach((m) => { mt[m.kind] = (mt[m.kind] || 0) + (m.amount || 0); });
  s = p.addSlide(); hdr(s, 'Maintenance Analysis'); chart(s, p.charts.BAR, [{ name: 'Amount', labels: Object.keys(mt).map((k) => k.replace(/_/g, ' ')), values: Object.values(mt) }], { barDir: 'col' });
  const ac = {}; d.att.forEach((a) => { ac[a.status] = (ac[a.status] || 0) + 1; });
  s = p.addSlide(); hdr(s, 'Attendance Analysis'); chart(s, p.charts.PIE, [{ name: 'Attendance', labels: Object.keys(ac).map((k) => k.replace('_', ' ')), values: Object.values(ac) }], {});
  const months = []; let ym = q.month || U.monthStr(); for (let i = 0; i < 3; i++) { months.unshift(ym); ym = U.prevMonth(ym); }
  const cmp = await Promise.all(months.map(async (m) => ({ m, x: (await expenseData(U.monthRange(m))).totals })));
  s = p.addSlide(); hdr(s, 'Monthly Comparison'); chart(s, p.charts.BAR, [{ name: 'Fleet cost', labels: cmp.map((c) => c.m), values: cmp.map((c) => c.x.total) }, { name: 'Km', labels: cmp.map((c) => c.m), values: cmp.map((c) => c.x.km) }], { barDir: 'col', barGrouping: 'clustered' });
  s = p.addSlide(); hdr(s, `Leaderboard · ${d.board.month}`);
  const head = ['#', 'Driver', 'Trips', 'Km', 'Days', 'Attendance %', 'Score'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: VIOLET } } }));
  if (f.length) s.addTable([head, ...f.slice(0, 10).map((r, i) => [String(i + 1), r.name, r.completedTrips, r.km, r.workingDays, r.attendanceRate, r.score].map(String))], { x: 0.6, y: 1.2, w: 12, fontSize: 14, border: { type: 'solid', color: 'DDD6FE', pt: 1 } });
  else s.addText('No data for this period', { x: 0.6, y: 3, w: 12, h: 1, fontSize: 20, color: '6B7280', align: 'center' });
  return p.write({ outputType: 'nodebuffer' });
};
