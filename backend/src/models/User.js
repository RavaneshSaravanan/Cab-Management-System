const mongoose = require('mongoose');
const { ROLES } = require('../config/permissions');

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mobile: { type: String, required: true, unique: true, trim: true },
  photoUrl: { type: String, default: '' },
  role: { type: String, enum: ROLES, required: true },
  status: { type: String, enum: ['pending', 'active', 'rejected', 'deactivated'], default: 'pending', index: true },
  passwordHash: { type: String, default: '' },
  mustChangePassword: { type: Boolean, default: true },
  refreshTokens: [{ hash: String, expiresAt: Date }],
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastLoginAt: Date,
  pushToken: String,
}, { timestamps: true });

userSchema.methods.toSafe = function () {
  const { _id, fullName, username, mobile, photoUrl, role, status, mustChangePassword } = this;
  return { id: _id, fullName, username, mobile, photoUrl, role, status, mustChangePassword };
};
module.exports = mongoose.model('User', userSchema);
