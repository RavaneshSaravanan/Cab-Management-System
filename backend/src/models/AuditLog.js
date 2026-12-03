const mongoose = require('mongoose');
const s = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true, index: true },
  target: { type: String },
  details: { type: Object },
  ip: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
module.exports = mongoose.model('AuditLog', s);
