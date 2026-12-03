const r = require('express').Router();
const { getSettings, AppSettings } = require('../models');
const { authenticate, requirePermission } = require('../middleware/auth');
const { audit, need } = require('../utils');
const STR = ['appName', 'companyName', 'logoUrl', 'primaryColor', 'secondaryColor', 'backgroundColor', 'textColor'];
const NUM = ['gpsIntervalSec', 'tripWindowHours'];
const OBJ = ['shifts', 'weights', 'docNames', 'vehicleTypes', 'labels', 'widgets', 'optionalFields'];
const out = (s) => { const o = s.toObject(); delete o._id; delete o.__v; return o; };

r.get('/public', async (req, res) => res.json(out(await getSettings())));
r.put('/', authenticate, requirePermission('settings.manage'), async (req, res) => {
  const u = {};
  STR.forEach((k) => { if (typeof req.body[k] === 'string') u[k] = req.body[k]; });
  NUM.forEach((k) => { if (req.body[k] !== undefined) { need(Number(req.body[k]) > 0, 400, `${k} must be positive`); u[k] = Number(req.body[k]); } });
  OBJ.forEach((k) => { if (req.body[k] !== undefined) u[k] = req.body[k]; });
  if (u.colors) delete u.colors;
  const s = await AppSettings.findOneAndUpdate({ key: 'main' }, u, { upsert: true, new: true, runValidators: true });
  await audit(req, 'settings.updated', 'main', u);
  res.json(out(s));
});
module.exports = r;
