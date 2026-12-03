const M = require('../models');
const level = (days) => (days < 0 ? 'expired' : days === 0 ? 'today' : days <= 7 ? '7' : days <= 15 ? '15' : days <= 30 ? '30' : null);
const sev = (l) => (l === 'expired' || l === 'today' || l === '7' ? 'critical' : 'warning');
const daysLeft = (d) => Math.floor((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);

exports.all = async (driverId) => {
  const out = [];
  const add = (a) => { const l = level(a.daysLeft); if (l) out.push({ ...a, level: l, severity: sev(l) }); };
  if (!driverId) {
    const [vehicles, docs] = await Promise.all([M.Vehicle.find({ deleted: { $ne: true } }).lean(), M.Doc.find({ deleted: { $ne: true }, expiryDate: { $ne: null } }).lean()]);
    const vmap = Object.fromEntries(vehicles.map((v) => [String(v._id), v]));
    const dr = Object.fromEntries((await M.Driver.find({}).lean()).map((d) => [String(d._id), d]));
    docs.forEach((d) => { const subj = d.ownerType === 'vehicle' ? vmap[String(d.owner)]?.number : dr[String(d.owner)]?.name; if (subj) add({ kind: d.ownerType === 'vehicle' ? 'vehicle_doc' : 'driver_doc', id: `${d._id}`, title: d.name, subject: subj, expiry: d.expiryDate, daysLeft: daysLeft(d.expiryDate) }); });
    vehicles.forEach((v) => { if (v.insurance?.expiry) add({ kind: 'vehicle_doc', id: `ins:${v._id}`, title: 'Insurance', subject: v.number, expiry: v.insurance.expiry, daysLeft: daysLeft(v.insurance.expiry) });
      if (v.stepney && v.stepney.available === false) out.push({ kind: 'stepney', id: `stepney:${v._id}:${v.stepney.usedDate}`, title: 'Stepney not available', subject: v.number, level: 'stepney', severity: 'warning' }); });
    const ms = await M.Maintenance.find({ deleted: { $ne: true }, $or: [{ nextServiceDate: { $ne: null } }, { nextServiceKm: { $ne: null } }] }).sort({ date: -1 }).lean();
    const seen = new Set();
    ms.forEach((m) => { const k = String(m.vehicle); if (seen.has(k) || !vmap[k]) return; seen.add(k); const v = vmap[k];
      const dl = m.nextServiceDate ? daysLeft(m.nextServiceDate) : null; const kmLeft = m.nextServiceKm ? m.nextServiceKm - v.odometer : null;
      if ((dl !== null && dl <= 15) || (kmLeft !== null && kmLeft <= 500)) out.push({ kind: 'service', id: `svc:${k}:${m.nextServiceDate || m.nextServiceKm}`, title: 'Service due', subject: v.number, expiry: m.nextServiceDate, daysLeft: dl, kmLeft, level: 'service', severity: (dl !== null && dl < 0) || (kmLeft !== null && kmLeft < 0) ? 'critical' : 'warning' }); });
  }
  const drivers = await M.Driver.find({ deleted: { $ne: true }, expiryDate: { $ne: null }, ...(driverId ? { _id: driverId } : {}) }).lean();
  drivers.forEach((d) => add({ kind: 'licence', id: `lic:${d._id}:${+new Date(d.expiryDate)}`, title: 'Driving licence', subject: d.name, expiry: d.expiryDate, daysLeft: daysLeft(d.expiryDate), driverUser: d.user }));
  return out.sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
};
