require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');
const User = require('../models/User');
const M = require('../models');

async function seed(exitOnComplete = true) {
  if (require('mongoose').connection.readyState !== 1) {
    await connectDB();
  }

  console.log('\n=========================================');
  console.log('--- SEEDING DEVELOPMENT DATABASE ---');
  console.log('=========================================\n');

  // 1. AppSettings
  await M.getSettings();
  console.log('✓ Application default settings verified');

  // 2. Initial Users
  const defaultPassword = process.env.DEV_DEFAULT_PASSWORD || 'name123';
  const hashedPw = await bcrypt.hash(defaultPassword, 12);

  const seedUsers = [
    {
      fullName: 'Super Admin',
      username: 'superadmin',
      mobile: '9999999999',
      role: 'super_admin',
      status: 'active',
      mustChangePassword: false,
    },
    {
      fullName: 'Fleet Admin',
      username: 'name',
      mobile: '9888888888',
      role: 'admin',
      status: 'active',
      mustChangePassword: false,
    },
    {
      fullName: 'Trip Incharge',
      username: 'incharge',
      mobile: '9777777777',
      role: 'incharge',
      status: 'active',
      mustChangePassword: false,
    },
    {
      fullName: 'Rajesh Kumar (Driver)',
      username: 'driver',
      mobile: '9666666666',
      role: 'driver',
      status: 'active',
      mustChangePassword: false,
    },
  ];

  const createdUsers = {};
  for (const u of seedUsers) {
    let existing = await User.findOne({ username: u.username });
    if (!existing) {
      existing = await User.create({
        ...u,
        passwordHash: hashedPw,
      });
      console.log(`✓ Created user: @${u.username} (${u.role})`);
    } else {
      console.log(`ℹ User @${u.username} already exists (skipping password overwrite)`);
    }
    createdUsers[u.role] = existing;
  }

  // 3. Initial Vehicles
  let v1 = await M.Vehicle.findOne({ number: 'DL01AB1234' });
  if (!v1) {
    v1 = await M.Vehicle.create({
      company: 'Toyota',
      vehicleModel: 'Innova Crysta',
      vehicleType: 'SUV',
      number: 'DL01AB1234',
      fuelType: 'Diesel',
      odometer: 18500,
      capacity: 7,
      tankCapacity: 55,
      status: 'active',
      stepney: { available: true },
      registrationDate: new Date('2023-01-15'),
    });
    console.log('✓ Created vehicle: Toyota Innova Crysta (DL01AB1234 - Diesel)');
  }

  let v2 = await M.Vehicle.findOne({ number: 'DL02EV5678' });
  if (!v2) {
    v2 = await M.Vehicle.create({
      company: 'Tata',
      vehicleModel: 'Nexon EV',
      vehicleType: 'SUV',
      number: 'DL02EV5678',
      fuelType: 'Electric',
      odometer: 12400,
      capacity: 5,
      batteryKwh: 40.5,
      kwhPer100: 15,
      chargingEfficiency: 90,
      status: 'active',
      stepney: { available: true },
      registrationDate: new Date('2023-06-20'),
    });
    console.log('✓ Created vehicle: Tata Nexon EV (DL02EV5678 - Electric)');
  }

  let v3 = await M.Vehicle.findOne({ number: 'DL03CD9012' });
  if (!v3) {
    v3 = await M.Vehicle.create({
      company: 'Maruti Suzuki',
      vehicleModel: 'Dzire',
      vehicleType: 'Sedan',
      number: 'DL03CD9012',
      fuelType: 'Petrol',
      odometer: 28900,
      capacity: 5,
      tankCapacity: 37,
      status: 'active',
      stepney: { available: true },
      registrationDate: new Date('2022-11-10'),
    });
    console.log('✓ Created vehicle: Maruti Dzire (DL03CD9012 - Petrol)');
  }

  // 4. Initial Driver Profile linked to 'driver' user
  const driverUser = createdUsers['driver'];
  let driverProfile = await M.Driver.findOne({ user: driverUser._id });
  if (!driverProfile) {
    driverProfile = await M.Driver.create({
      user: driverUser._id,
      name: driverUser.fullName,
      mobile: driverUser.mobile,
      licenceNumber: 'DL-0420230009876',
      issueDate: new Date('2020-05-10'),
      expiryDate: new Date('2028-05-09'),
      joiningDate: new Date('2023-02-01'),
      status: 'active',
      shift: 'Day Shift',
      vehicle: v1._id,
      gps: { enabled: true, lat: 28.6139, lng: 77.2090, lastAt: new Date() },
    });
    console.log('✓ Created Driver profile for Rajesh Kumar');
  }

  // 5. Initial Price History (so fuel & charging calculations work immediately)
  const initialPrices = [
    { kind: 'diesel', price: 89.5 },
    { kind: 'petrol', price: 96.7 },
    { kind: 'electricity', price: 9.5 },
  ];
  for (const p of initialPrices) {
    const existing = await M.PriceHistory.findOne({ kind: p.kind });
    if (!existing) {
      await M.PriceHistory.create({
        ...p,
        effectiveFrom: new Date('2024-01-01'),
        setBy: createdUsers['super_admin']._id,
      });
      console.log(`✓ Set standard price: ${p.kind} @ ₹${p.price}`);
    }
  }

  // 6. Initial Announcement
  const existingAnn = await M.Announcement.findOne();
  if (!existingAnn) {
    await M.Announcement.create({
      title: 'Welcome to Fleet & Driver Management System',
      body: 'All fleet managers, incharge and drivers have access to their respective dashboards. Please ensure attendance is logged daily and odometer readings are verified after each trip.',
      createdBy: createdUsers['super_admin']._id,
    });
    console.log('✓ Initial announcement published');
  }

  // 7. Initial Vehicle Documents for alerts testing
  const existingDoc = await M.Doc.findOne({ owner: v1._id });
  if (!existingDoc) {
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 25);
    await M.Doc.create({
      ownerType: 'vehicle',
      owner: v1._id,
      name: 'Insurance',
      number: 'INS-2024-998811',
      issueDate: new Date('2023-12-01'),
      expiryDate: nextMonth,
      remarks: 'Comprehensive policy with cashless cover',
    });
    console.log('✓ Sample vehicle insurance document added with upcoming expiry alert');
  }

  console.log('\n=========================================');
  console.log('DATABASE SEEDING COMPLETE!');
  console.log('-----------------------------------------');
  console.log('Default Development Credentials:');
  console.log('• Admin:       username: "name"        | password: "name123"');
  console.log('• Super Admin: username: "superadmin"  | password: "name123"');
  console.log('• Incharge:    username: "incharge"    | password: "name123"');
  console.log('• Driver:      username: "driver"      | password: "name123"');
  console.log('=========================================\n');

  if (exitOnComplete) {
    process.exit(0);
  }
}

if (require.main === module) {
  seed(true).catch((err) => {
    console.error('Seed script error:', err);
    process.exit(1);
  });
}

module.exports = seed;
