const m = require('mongoose');
const { Schema } = m;
const O = Schema.Types.ObjectId;
const ref = (r, x = {}) => ({ type: O, ref: r, ...x });
const mk = (name, def, idx = [], ttl) => {
  const s = new Schema(def, { timestamps: true });
  idx.forEach((i) => s.index(...i));
  if (ttl) s.index({ createdAt: 1 }, { expireAfterSeconds: ttl });
  return m.model(name, s);
};
const coords = { lat: Number, lng: Number };
const hist = [{ _id: false, number: String, fileUrl: String, issueDate: Date, expiryDate: Date, renewedAt: Date }];

exports.AppSettings = require('./AppSettings');
exports.getSettings = () => exports.AppSettings.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { upsert: true, new: true });

exports.Vehicle = mk('Vehicle', {
  company: String, vehicleModel: { type: String, required: true }, vehicleType: String,
  number: { type: String, required: true, unique: true, uppercase: true, trim: true },
  imageUrl: String, fuelType: { type: String, enum: ['Diesel', 'Petrol', 'Electric', 'Hybrid'], required: true },
  registrationDate: Date, odometer: { type: Number, default: 0, min: 0 }, capacity: Number,
  insurance: { company: String, policyNo: String, expiry: Date }, notes: String,
  status: { type: String, enum: ['active', 'inactive', 'maintenance'], default: 'active' },
  tankCapacity: Number, batteryKwh: Number, kwhPer100: Number, chargingEfficiency: Number, tyreCount: { type: Number, default: 4 },
  stepney: { available: { type: Boolean, default: true }, usedDate: Date, reason: String },
  deleted: { type: Boolean, default: false },
});
exports.Driver = mk('Driver', {
  user: ref('User', { required: true, unique: true }), name: String, mobile: String, photoUrl: String,
  licenceNumber: { type: String, required: true }, licencePhoto: String, issueDate: Date, expiryDate: Date, joiningDate: Date,
  status: { type: String, enum: ['active', 'inactive'], default: 'active' }, vehicle: ref('Vehicle'), shift: String,
  licenceHistory: hist, deleted: { type: Boolean, default: false },
  gps: { enabled: Boolean, lat: Number, lng: Number, accuracy: Number, lastAt: Date, alerted: Boolean },
});
exports.Doc = mk('Doc', {
  ownerType: { type: String, enum: ['vehicle', 'driver'], required: true }, owner: { type: O, required: true },
  name: { type: String, required: true }, number: String, fileUrl: String, issueDate: Date, expiryDate: Date, remarks: String,
  history: hist, deleted: { type: Boolean, default: false },
}, [[{ owner: 1, ownerType: 1 }]]);
exports.Trip = mk('Trip', {
  vehicle: ref('Vehicle', { required: true }), driver: ref('Driver', { required: true }), createdBy: ref('User'),
  source: { type: String, enum: ['driver', 'incharge'] },
  status: { type: String, enum: ['assigned', 'accepted', 'rejected', 'ongoing', 'completed', 'cancelled'], index: true },
  from: String, to: String, guestName: String, guestMobile: String, purpose: String, instructions: String,
  scheduledAt: Date, startKm: Number, endKm: Number, totalKm: Number, startedAt: Date, endedAt: Date,
  startCoords: coords, remarks: String, cancelReason: String, cancelledAt: Date, destinationConfirmed: Boolean,
}, [[{ driver: 1, status: 1 }], [{ vehicle: 1, status: 1 }]]);
exports.Attendance = mk('Attendance', {
  driver: ref('Driver', { required: true }), date: { type: String, required: true }, shift: String,
  status: { type: String, enum: ['present', 'absent', 'leave', 'weekly_off'], required: true },
  checkIn: Date, checkOut: Date, coords, markedBy: ref('User'),
  corrections: [{ _id: false, by: ref('User'), at: Date, from: Object, reason: String }],
}, [[{ driver: 1, date: 1 }, { unique: true }]]);
exports.Leave = mk('Leave', {
  driver: ref('Driver', { required: true }), kind: { type: String, enum: ['weekly_off', 'planned', 'emergency'], required: true },
  fromDate: { type: String, required: true }, toDate: { type: String, required: true }, reason: String,
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' }, decidedBy: ref('User'),
});
exports.Location = mk('Location', { driver: ref('Driver', { required: true }), trip: ref('Trip'), lat: Number, lng: Number, accuracy: Number, at: Date },
  [[{ driver: 1, at: -1 }]], 30 * 864e3);
exports.Fuel = mk('Fuel', {
  vehicle: ref('Vehicle', { required: true }), driver: ref('Driver'), at: { type: Date, required: true }, fuelType: String,
  litres: { type: Number, required: true, min: 0.1 }, pricePerLitre: Number, total: Number, odometer: Number, station: String,
  receiptUrl: String, tankStartPct: Number, tankEndPct: Number, estimatedLitres: Number,
}, [[{ vehicle: 1, at: -1 }]]);
exports.Charging = mk('Charging', {
  vehicle: ref('Vehicle', { required: true }), driver: ref('Driver'), at: { type: Date, required: true },
  startPct: Number, endPct: Number, energyKwh: Number, gridKwh: Number, pricePerKwh: Number, cost: Number,
  station: String, odometer: Number, receiptUrl: String,
}, [[{ vehicle: 1, at: -1 }]]);
exports.Maintenance = mk('Maintenance', {
  vehicle: ref('Vehicle', { required: true }),
  kind: { type: String, required: true, enum: ['general_service', 'oil_change', 'puncture', 'tyre_replacement', 'stepney_usage', 'stepney_repair', 'battery_replacement', 'other_repair'] },
  date: { type: Date, required: true }, odometer: Number, description: String, amount: { type: Number, default: 0, min: 0 },
  serviceCentre: String, billUrl: String, nextServiceDate: Date, nextServiceKm: Number, tyrePosition: String, tyreCondition: String,
  reason: String, deleted: { type: Boolean, default: false },
}, [[{ vehicle: 1, date: -1 }]]);
exports.PriceHistory = mk('PriceHistory', { kind: { type: String, enum: ['diesel', 'petrol', 'electricity'], required: true }, price: { type: Number, required: true, min: 0.01 }, effectiveFrom: { type: Date, required: true }, setBy: ref('User') }, [[{ kind: 1, effectiveFrom: -1 }]]);
exports.Notification = mk('Notification', { user: ref('User', { required: true, index: true }), title: String, body: String, type: String, read: { type: Boolean, default: false }, key: { type: String, unique: true, sparse: true } });
exports.Announcement = mk('Announcement', { title: { type: String, required: true }, body: String, createdBy: ref('User') });
exports.MonthlyLeaderboard = mk('MonthlyLeaderboard', { month: { type: String, unique: true }, rows: [Object], winner: Object, weights: Object, generatedAt: Date });
