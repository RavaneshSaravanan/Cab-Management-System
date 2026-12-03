const mongoose = require('mongoose');
// Single-document settings; Super Admin edits these without touching source code.
const s = new mongoose.Schema({
  key: { type: String, default: 'main', unique: true },
  appName: { type: String, default: 'Fleet Manager' },
  companyName: { type: String, default: '' },
  logoUrl: { type: String, default: '' },
  primaryColor: { type: String, default: '#7C3AED' },
  secondaryColor: { type: String, default: '#EDE9FE' },
  backgroundColor: { type: String, default: '#FFFFFF' },
  textColor: { type: String, default: '#1F1235' },
  gpsIntervalSec: { type: Number, default: 60, min: 15 },
  tripWindowHours: { type: Number, default: 2, min: 0.5 },
  shifts: { type: [{ _id: false, name: String, start: String, end: String }], default: [
    { name: 'A Shift', start: '06:00', end: '14:00' }, { name: 'B Shift', start: '14:00', end: '22:00' },
    { name: 'C Shift', start: '22:00', end: '06:00' }, { name: 'Day Shift', start: '09:00', end: '18:00' },
    { name: 'Night Shift', start: '21:00', end: '06:00' }] },
  weights: { type: Object, default: { trips: 30, km: 30, attendance: 25, workingDays: 15 } },
  docNames: { type: [String], default: ['Insurance', 'FC', 'Permit', 'Pollution Certificate', 'Road Tax'] },
  vehicleTypes: { type: [String], default: ['Sedan', 'SUV', 'Van', 'Bus', 'Hatchback'] },
  labels: { type: Object, default: {} },
  widgets: { type: [String], default: ['fleet', 'vehicles', 'alerts'] },
  optionalFields: { type: Object, default: {} },
}, { timestamps: true });
module.exports = mongoose.model('AppSettings', s);
