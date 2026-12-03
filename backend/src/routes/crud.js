const { Router } = require('express');
const { requirePermission } = require('../middleware/auth');
const { audit, need } = require('../utils');
const rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
// Generic CRUD with validation, soft delete (when schema has `deleted`), pagination, search, filters, audit.
module.exports = (Model, o) => {
  const r = Router();
  const pick = (b) => Object.fromEntries(o.fields.filter((k) => b[k] !== undefined && b[k] !== '').map((k) => [k, b[k]]));
  const rd = o.readPerm ? [requirePermission(o.readPerm)] : [];
  const soft = !!Model.schema.path('deleted');
  const pop = (q) => (o.populate ? q.populate(o.populate) : q);
  r.get('/', ...rd, async (req, res) => {
    const { q, page = 1, limit = 50, sort = '-createdAt' } = req.query;
    const f = soft ? { deleted: { $ne: true } } : {};
    Object.keys(req.query).forEach((k) => { if (Model.schema.path(k) && typeof req.query[k] === 'string') f[k] = req.query[k]; });
    if (q && o.search) f.$or = o.search.map((k) => ({ [k]: rx(q) }));
    const lim = Math.min(+limit || 50, 200);
    const [items, total] = await Promise.all([pop(Model.find(f).sort(String(sort)).skip((Math.max(+page, 1) - 1) * lim).limit(lim)), Model.countDocuments(f)]);
    res.json({ items, total });
  });
  r.get('/:id', ...rd, async (req, res) => {
    const d = await pop(Model.findById(req.params.id)); need(d && !d.deleted, 404, 'Not found'); res.json(d);
  });
  r.post('/', requirePermission(o.perm), async (req, res) => {
    const d = await Model.create({ ...pick(req.body), ...(o.inject ? o.inject(req) : {}) });
    if (o.afterCreate) await o.afterCreate(d, req);
    await audit(req, `${o.name}.created`, String(d._id)); res.status(201).json(d);
  });
  r.put('/:id', requirePermission(o.perm), async (req, res) => {
    const d = await Model.findByIdAndUpdate(req.params.id, pick(req.body), { new: true, runValidators: true });
    need(d, 404, 'Not found'); await audit(req, `${o.name}.updated`, String(d._id), pick(req.body)); res.json(d);
  });
  r.delete('/:id', requirePermission(o.delPerm || o.perm), async (req, res) => {
    const d = soft ? await Model.findByIdAndUpdate(req.params.id, { deleted: true }) : await Model.findByIdAndDelete(req.params.id);
    need(d, 404, 'Not found'); await audit(req, `${o.name}.deleted`, String(d._id)); res.json({ ok: true });
  });
  return r;
};
