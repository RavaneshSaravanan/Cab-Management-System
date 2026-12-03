const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const User = require('../models/User');
const { can } = require('../config/permissions');

exports.authenticate = async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) return res.status(401).json({ message: 'Not authenticated' });
    const payload = jwt.verify(h.slice(7), process.env.JWT_ACCESS_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || user.status !== 'active') return res.status(401).json({ message: 'Account inactive' });
    req.user = user;
    next();
  } catch { res.status(401).json({ message: 'Invalid or expired token' }); }
};
exports.requirePermission = (perm) => (req, res, next) =>
  can(req.user.role, perm) ? next() : res.status(403).json({ message: 'Forbidden' });

const mk = (dir, types, mb) => multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '../../uploads', dir),
    filename: (req, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + path.extname(f.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '')),
  }),
  limits: { fileSize: mb * 1024 * 1024 },
  fileFilter: (req, f, cb) => types.test(f.mimetype) ? cb(null, true) : cb(new Error('File type not allowed')),
});
exports.upload = mk('profile', /^image\/(jpeg|png|webp)$/, 3);
exports.uploadFile = mk('files', /^(image\/(jpeg|png|webp)|application\/pdf)$/, 5);
