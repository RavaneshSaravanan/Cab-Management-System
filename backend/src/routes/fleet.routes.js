const { Router } = require('express');
const path = require('path');
const M = require('../models');
const U = require('../utils');
const alerts = require('../services/alerts');
const crud = require('./crud');
const { authenticate, requirePermission, uploadFile } = require('../middleware/auth');
const r = Router();
r.use(authenticate);
const MGR = ['incharge', 'admin', 'super_admin'];
const myDriver = (req) => M.Driver.findOne({ user: req.user._id, deleted: { $ne: true } });

// ---- Files (private; drivers only see vehicle photos and their own files)
r.post('/files', uploadFile.single('file'), (req, res) => { U.need(req.file, 400, 'No file'); res.status(201).json({ url: `/api/files/${req.file.filename}` }); });
r.get('/files/:name', async (req, res) => {
  const name = path.basename(req.params.name); const url = `/api/files/${name}`; let ok = MGR.includes(req.user.role);
  if (!ok) {
    const d = await myDriver(req);
    ok = !!(await M.Vehicle.exists({ imageUrl: url })) || !!(d && (await M.Driver.exists({ _id: d._id, $or: [{ photoUrl: url }, { licencePhoto: url }] })
      || await M.Doc.exists({ ownerType: 'driver', owner: d._id, $or: [{ fileUrl: url }, { 'history.fileUrl': url }] })
      || await M.Fuel.exists({ driver: d._id, receiptUrl: url }) || await M.Charging.exists({ driver: d._id, receiptUrl: url })));
  }
  U.need(ok, 403, 'Forbidden');
  res.sendFile(path.join(__dirname, '../../uploads/files', name), (e) => { if (e && !res.headersSent) res.status(404).json({ message: 'File not found' }); });
});

// ---- Drivers
r.get('/drivers/me', async (req, res) => {
  const d = await M.Driver.findOne({ user: req.user._id, deleted: { $ne: true } }).populate('vehicle', 'number vehicleModel imageUrl');
  U.need(d, 404, 'No driver profile yet. Ask your Incharge/Admin to create it.');
  const today = U.dayStr();
  const [att, trip] = await Promise.all([M.Attendance.findOne({ driver: d._id, date: today }), M.Trip.findOne({ driver: d._id, status: 'ongoing' })]);
  res.json({ driver: d, attendance: att, onDuty: !!(trip || (att && att.status === 'present' && !att.checkOut)) });
});
r.get('/drivers/candidates', requirePermission('drivers.manage'), async (req, res) => {
  const used = await M.Driver.find({}).distinct('user');
  res.json({ items: await require('../models/User').find({ role: 'driver', status: 'active', _id: { $nin: used } }).select('fullName mobile username photoUrl') });
});
r.post('/drivers', requirePermission('drivers.manage'), async (req, res) => {
  const u = await require('../models/User').findById(req.body.user); U.need(u && u.role === 'driver', 400, 'Select an approved user with Driver role');
  const b = req.body; U.need(b.licenceNumber, 400, 'Licence number required');
  const d = await M.Driver.create({ user: u._id, name: u.fullName, mobile: u.mobile, photoUrl: b.photoUrl || u.photoUrl, licenceNumber: b.licenceNumber, licencePhoto: b.licencePhoto,
    issueDate: b.issueDate, expiryDate: b.expiryDate, joiningDate: b.joiningDate, status: b.status || 'active', vehicle: b.vehicle || undefined, shift: b.shift });
  await U.audit(req, 'driver.created', String(d._id)); res.status(201).json(d);
});
r.post('/drivers/:id/renew-licence', requirePermission('drivers.manage'), async (req, res) => {
  const d = await M.Driver.findById(req.params.id); U.need(d, 404, 'Not found'); const b = req.body; U.need(b.licenceNumber && b.expiryDate, 400, 'Licence number and expiry required');
  d.licenceHistory.push({ number: d.licenceNumber, fileUrl: d.licencePhoto, issueDate: d.issueDate, expiryDate: d.expiryDate, renewedAt: new Date() });
  Object.assign(d, { licenceNumber: b.licenceNumber, licencePhoto: b.licencePhoto || d.licencePhoto, issueDate: b.issueDate, expiryDate: b.expiryDate });
  await d.save(); await U.audit(req, 'driver.licence_renewed', String(d._id)); res.json(d);
});
r.use('/drivers', crud(M.Driver, { name: 'driver', perm: 'drivers.manage', readPerm: 'drivers.manage', populate: { path: 'vehicle', select: 'number' }, search: ['name', 'mobile', 'licenceNumber'],
  fields: ['licenceNumber', 'licencePhoto', 'photoUrl', 'issueDate', 'expiryDate', 'joiningDate', 'status', 'vehicle', 'shift', 'name', 'mobile'] }));

// ---- Vehicles (everyone can read for trip forms; only authorized roles write)
r.use('/vehicles', crud(M.Vehicle, { name: 'vehicle', perm: 'vehicles.manage', search: ['number', 'company', 'vehicleModel'],
  fields: ['company', 'vehicleModel', 'vehicleType', 'number', 'imageUrl', 'fuelType', 'registrationDate', 'odometer', 'capacity', 'insurance', 'notes', 'status', 'tankCapacity', 'batteryKwh', 'kwhPer100', 'chargingEfficiency', 'tyreCount'] }));

// ---- Documents with renewal history (vehicle docs: managers; driver docs: managers + the driver, read-only)
r.get('/documents', async (req, res) => {
  const f = { deleted: { $ne: true } };
  if (req.user.role === 'driver') { const d = await myDriver(req); U.need(d, 404, 'No driver profile'); f.ownerType = 'driver'; f.owner = d._id; }
  else { if (req.query.ownerType) f.ownerType = String(req.query.ownerType); if (req.query.owner) f.owner = String(req.query.owner); }
  res.json({ items: await M.Doc.find(f).sort({ expiryDate: 1 }).lean() });
});
const DF = ['ownerType', 'owner', 'name', 'number', 'fileUrl', 'issueDate', 'expiryDate', 'remarks'];
r.post('/documents', requirePermission('drivers.manage'), async (req, res) => {
  const d = await M.Doc.create(Object.fromEntries(DF.filter((k) => req.body[k]).map((k) => [k, req.body[k]]))); await U.audit(req, 'document.created', String(d._id)); res.status(201).json(d);
});
r.post('/documents/:id/renew', requirePermission('drivers.manage'), async (req, res) => {
  const d = await M.Doc.findById(req.params.id); U.need(d, 404, 'Not found'); U.need(req.body.expiryDate, 400, 'New expiry date required');
  d.history.push({ number: d.number, fileUrl: d.fileUrl, issueDate: d.issueDate, expiryDate: d.expiryDate, renewedAt: new Date() });
  ['number', 'fileUrl', 'issueDate', 'expiryDate', 'remarks'].forEach((k) => { if (req.body[k]) d[k] = req.body[k]; });
  await d.save(); await U.audit(req, 'document.renewed', String(d._id)); res.json(d);
});
r.delete('/documents/:id', requirePermission('drivers.manage'), async (req, res) => { await M.Doc.findByIdAndUpdate(req.params.id, { deleted: true }); await U.audit(req, 'document.deleted', req.params.id); res.json({ ok: true }); });

// ---- Alerts
r.get('/alerts', requirePermission('drivers.manage'), async (req, res) => res.json({ items: await alerts.all() }));
r.get('/alerts/me', async (req, res) => { const d = await myDriver(req); res.json({ items: d ? await alerts.all(d._id) : [] }); });
module.exports = r;
