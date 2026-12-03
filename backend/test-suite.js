const BASE_URL = 'http://localhost:5000/api';

let adminToken = '';
let inchargeToken = '';
let driverToken = '';
let superadminToken = '';

async function req(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const body = options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined;
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body,
  });

  const contentType = res.headers.get('content-type') || '';
  let data;
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.arrayBuffer();
  }

  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return { status: res.status, data };
}

async function testAll() {
  console.log('====================================================');
  console.log('STARTING END-TO-END SYSTEM INTEGRATION TESTS');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✓ [PASS] ${name}`);
      passed++;
    } catch (e) {
      console.error(`✗ [FAIL] ${name}:`, e.data?.message || e.message);
      failed++;
    }
  }

  // 1. Health check
  await test('Backend Health and Database Connection', async () => {
    const res = await req('/health');
    if (!res.data.ok || res.data.database !== 'connected') {
      throw new Error('Database not connected');
    }
  });

  // 2. Authentication - Admin account 'name' / 'name123'
  await test('Login with Admin credentials (name / name123)', async () => {
    const res = await req('/auth/login', {
      method: 'POST',
      body: { identifier: 'name', password: 'name123' },
    });
    if (!res.data.accessToken || res.data.user.role !== 'admin') {
      throw new Error('Failed to login as admin');
    }
    adminToken = res.data.accessToken;
  });

  // 3. Authentication - Super Admin, Incharge, Driver
  await test('Login with Super Admin, Incharge, Driver accounts', async () => {
    const sa = await req('/auth/login', {
      method: 'POST',
      body: { identifier: 'superadmin', password: 'name123' },
    });
    superadminToken = sa.data.accessToken;

    const inc = await req('/auth/login', {
      method: 'POST',
      body: { identifier: 'incharge', password: 'name123' },
    });
    inchargeToken = inc.data.accessToken;

    const drv = await req('/auth/login', {
      method: 'POST',
      body: { identifier: 'driver', password: 'name123' },
    });
    driverToken = drv.data.accessToken;
  });

  // 4. Public Settings
  await test('Public Settings endpoint (/api/settings/public)', async () => {
    const res = await req('/settings/public');
    if (!res.data.appName) throw new Error('Settings not returned');
  });

  // 5. Vehicles CRUD
  let testVehicleId = '';
  await test('Vehicle Management - Create, Read, Update, Delete', async () => {
    const uniqueNumber = `TEST${Date.now().toString().slice(-6)}`;
    // Create
    const createRes = await req('/vehicles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        number: uniqueNumber,
        company: 'Hyundai',
        vehicleModel: 'Verna 1.5 Turbo',
        vehicleType: 'Sedan',
        fuelType: 'Petrol',
        odometer: 5000,
        tankCapacity: 45,
        status: 'active',
      },
    });
    testVehicleId = createRes.data._id;
    if (!testVehicleId) throw new Error('Vehicle not created');

    // Read
    const getRes = await req(`/vehicles/${testVehicleId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (getRes.data.number !== uniqueNumber) throw new Error('Vehicle number mismatch');

    // Update
    const putRes = await req(`/vehicles/${testVehicleId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { odometer: 5250, notes: 'First inspection completed' },
    });
    if (putRes.data.odometer !== 5250) throw new Error('Vehicle odometer not updated');

    // Delete (Soft delete)
    await req(`/vehicles/${testVehicleId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
  });

  // 6. Fuel Calculation & Record
  await test('Fuel Calculation: Litres × Price and Odometer Update', async () => {
    const vRes = await req('/vehicles', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const vehicle = vRes.data.items.find((v) => v.fuelType === 'Diesel');
    if (!vehicle) throw new Error('Diesel vehicle not found');

    const fuelRes = await req('/fuel', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        vehicle: vehicle._id,
        litres: 20,
        odometer: vehicle.odometer + 150,
        station: 'Indian Oil Highway',
      },
    });

    if (fuelRes.data.total <= 0) throw new Error('Fuel total was not calculated');
    const vUpdated = await req(`/vehicles/${vehicle._id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (vUpdated.data.odometer < vehicle.odometer + 150) {
      throw new Error('Vehicle odometer was not updated on fuel refill');
    }
  });

  // 7. EV Charging Calculation
  await test('EV Charging Calculation: Battery kWh × Percentage & Cost', async () => {
    const vRes = await req('/vehicles', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const ev = vRes.data.items.find((v) => v.fuelType === 'Electric');
    if (!ev) throw new Error('Electric vehicle not found');

    const chgRes = await req('/charging', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        vehicle: ev._id,
        startPct: 20,
        endPct: 80,
        station: 'Tata Power Fast Charger',
        odometer: ev.odometer + 80,
      },
    });

    if (chgRes.data.energyKwh <= 0 || chgRes.data.cost <= 0) {
      throw new Error('EV energy and charging cost was not calculated correctly');
    }
  });

  // 8. Maintenance & Stepney Tracking
  await test('Maintenance Record: Tyre replacement and Stepney tracking', async () => {
    const vRes = await req('/vehicles', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const vehicle = vRes.data.items[0];

    // Log Stepney usage
    const mRes = await req('/maintenance', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        vehicle: vehicle._id,
        kind: 'stepney_usage',
        date: new Date().toISOString().slice(0, 10),
        amount: 250,
        description: 'Flat tyre replaced with stepney on highway',
      },
    });
    if (!mRes.data._id) throw new Error('Maintenance record failed');

    // Verify vehicle stepney status is now false
    const vUpdated = await req(`/vehicles/${vehicle._id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (vUpdated.data.stepney?.available !== false) {
      throw new Error('Stepney availability did not update to false');
    }

    // Now repair stepney
    await req('/maintenance', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        vehicle: vehicle._id,
        kind: 'stepney_repair',
        date: new Date().toISOString().slice(0, 10),
        amount: 500,
        description: 'Repaired flat tyre and placed back in boot as stepney',
      },
    });

    const vRepaired = await req(`/vehicles/${vehicle._id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (vRepaired.data.stepney?.available !== true) {
      throw new Error('Stepney availability did not restore to true');
    }
  });

  // 9. Trip Assignment & Lifecycle
  await test('Trip Management: Incharge assigns, Driver starts & ends with Total KM calculation', async () => {
    const vRes = await req('/vehicles', {
      headers: { Authorization: `Bearer ${inchargeToken}` },
    });
    const dRes = await req('/drivers', {
      headers: { Authorization: `Bearer ${inchargeToken}` },
    });
    const vehicle = vRes.data.items[0];
    const driver = dRes.data.items[0];

    // Verify Admin cannot assign trip (403 Forbidden)
    try {
      await req('/trips', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          vehicle: vehicle._id,
          driver: driver._id,
          from: 'Hotel Radisson',
          to: 'Airport Terminal 3',
          guestName: 'Mr. David Clark',
          scheduledAt: new Date(Date.now() + 3600000).toISOString(),
          purpose: 'Airport Transfer',
        },
      });
      throw new Error('Admin should not have trip creation permission!');
    } catch (e) {
      if (e.status !== 403) throw e;
    }

    // Incharge assigns trip
    const tripRes = await req('/trips', {
      method: 'POST',
      headers: { Authorization: `Bearer ${inchargeToken}` },
      body: {
        vehicle: vehicle._id,
        driver: driver._id,
        from: 'Hotel Radisson',
        to: 'Airport Terminal 3',
        guestName: 'Mr. David Clark',
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
        purpose: 'Airport Transfer',
      },
    });
    const tripId = tripRes.data._id;
    if (!tripId || tripRes.data.status !== 'assigned') throw new Error('Trip assignment failed');

    // Driver accepts trip
    const acceptRes = await req(`/trips/${tripId}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    if (acceptRes.data.status !== 'accepted') throw new Error('Trip accept failed');

    // Driver starts trip
    const startKm = vehicle.odometer;
    const startRes = await req(`/trips/${tripId}/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${driverToken}` },
      body: { startKm },
    });
    if (startRes.data.status !== 'ongoing') throw new Error('Trip start failed');

    // Driver ends trip
    const endKm = startKm + 42;
    const endRes = await req(`/trips/${tripId}/end`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${driverToken}` },
      body: { endKm, remarks: 'Smooth ride via expressway' },
    });
    if (endRes.data.status !== 'completed' || endRes.data.totalKm !== 42) {
      throw new Error(`Total KM calculation mismatch: expected 42, got ${endRes.data.totalKm}`);
    }
  });

  // 10. Driver Attendance
  await test('Attendance: Driver Check-in and Check-out', async () => {
    try {
      const inRes = await req('/attendance/checkin', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
        body: { shift: 'Day Shift', coords: { lat: 28.6139, lng: 77.2090 } },
      });
      if (inRes.data.status !== 'present') throw new Error('Checkin status mismatch');
    } catch (e) {
      if (!e.data?.message?.includes('already marked')) throw e;
    }

    try {
      await req('/attendance/checkout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driverToken}` },
      });
    } catch (e) {}
  });

  // 11. Fleet Dashboard & Real Database Calculations
  await test('Fleet Dashboard: Aggregated Metrics & Calculations from Database', async () => {
    const dash = await req('/dashboard', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const d = dash.data;
    if (d.fleet.totalVehicles < 3) throw new Error('Vehicles count missing');
    if (d.fleet.totalDrivers < 1) throw new Error('Drivers count missing');
    if (d.totals.km < 42) throw new Error('KM driven did not aggregate trip kilometers');
  });

  // 12. Document Expiry Alerts
  await test('Alerts System: Document Expiry Alerts Fetch', async () => {
    const alertsRes = await req('/alerts', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!Array.isArray(alertsRes.data.items)) throw new Error('Alerts not an array');
  });

  // 13. Reports Generation (Excel & PPTX)
  await test('Reports Engine: Excel and PowerPoint download', async () => {
    const excel = await req('/reports/excel', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (excel.data.byteLength < 1000) throw new Error('Excel report empty');

    const pptx = await req('/reports/pptx', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (pptx.data.byteLength < 1000) throw new Error('PPTX report empty');
  });

  console.log('\n====================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) process.exit(1);
}

testAll().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
