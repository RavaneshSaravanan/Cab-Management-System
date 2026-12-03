import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Resource, { Pill } from '../components/Resource.jsx';
import Form from '../components/Form.jsx';
import AuthImg from '../components/AuthImg.jsx';
import { StatCard, MetricBarChart, DonutBreakdown } from '../components/Charts.jsx';
import { useAuth } from '../auth.jsx';
import { api, err, dstr, tstr, money, download } from '../api.js';
import {
  Car,
  Users as UsersIcon,
  Compass,
  DollarSign,
  Fuel,
  Zap,
  Wrench,
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  Clock,
  Download,
  Filter,
  CheckCircle,
  MapPin,
  TrendingUp,
  ShieldCheck,
  FileSpreadsheet,
  FileCheck,
} from 'lucide-react';

const RANGES = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['week', 'This Week'],
  ['month', 'This Month'],
  ['prevmonth', 'Previous Month'],
  ['custom', 'Custom Period'],
];

const useRange = () => {
  const [r, setR] = useState('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params =
    r === 'custom'
      ? from && to
        ? { from, to }
        : { range: 'month' }
      : { range: r };

  const ui = (
    <div className="row" style={{ marginBottom: 16, gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Filter size={16} style={{ color: 'var(--t-muted)' }} />
        <select
          style={{ width: 160, height: 38 }}
          value={r}
          onChange={(e) => setR(e.target.value)}
        >
          {RANGES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {r === 'custom' && (
        <div className="row" style={{ gap: 8 }}>
          <input
            type="date"
            style={{ width: 145, height: 38 }}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <span className="muted">to</span>
          <input
            type="date"
            style={{ width: 145, height: 38 }}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      )}
    </div>
  );

  return { params, ui };
};

const Title = ({ children, right }) => (
  <div className="top">
    <h1>{children}</h1>
    {right}
  </div>
);

const useLoad = (path, params, deps = []) => {
  const [d, setD] = useState(null);
  const [e, setE] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(path, { params })
      .then(({ data }) => {
        setD(data);
        setE('');
      })
      .catch((x) => setE(err(x)))
      .finally(() => setLoading(false));
  }, [path, JSON.stringify(params), ...deps]);

  return [d, e, loading];
};

// ================= 1. DASHBOARDS =================
export function Dashboard() {
  const { user } = useAuth();
  return user.role === 'driver' ? <DriverDash /> : <AdminDash />;
}

function AdminDash() {
  const { params, ui } = useRange();
  const [d, e, loading] = useLoad('/dashboard', params);
  const [al] = useLoad('/alerts');
  const f = d?.fleet || {};
  const totals = d?.totals || {};

  const expenseChartData = [
    { label: 'Fuel / Diesel', value: totals.fuelCost || 0, color: 'var(--p)' },
    { label: 'EV Charging', value: totals.chargingCost || 0, color: 'var(--g)' },
    { label: 'Maintenance', value: totals.maintenanceCost || 0, color: 'var(--o)' },
    { label: 'Tyre & Puncture', value: (totals.tyreCost || 0) + (totals.punctureCost || 0), color: 'var(--blue)' },
  ];

  const driverAvailabilityItems = [
    { label: 'Available', value: f.availableDrivers || 0, color: 'var(--g)' },
    { label: 'On Leave', value: f.onLeave || 0, color: 'var(--o)' },
    { label: 'Weekly Off', value: f.onWeeklyOff || 0, color: '#94A3B8' },
    { label: 'Inactive', value: f.inactiveVehicles || 0, color: 'var(--r)' },
  ];

  return (
    <>
      <Title
        right={
          <div className="row">
            <Link to="/reports">
              <button className="btn out sm">
                <Download size={14} /> Reports
              </button>
            </Link>
          </div>
        }
      >
        Fleet Management Dashboard
      </Title>

      {ui}

      {e && <div className="err">{e}</div>}

      {/* KPI Cards Grid */}
      <div className="grid">
        <StatCard
          title="Total Vehicles"
          value={f.totalVehicles}
          icon={Car}
          color="violet"
          subtitle={`${f.activeVehicles || 0} active in fleet`}
        />
        <StatCard
          title="Total Drivers"
          value={f.totalDrivers}
          icon={UsersIcon}
          color="blue"
          subtitle={`${f.availableDrivers || 0} currently available`}
        />
        <StatCard
          title="Total Trips"
          value={f.totalTrips}
          icon={Compass}
          color="green"
          subtitle={`${f.completedTrips || 0} completed · ${f.ongoingTrips || 0} ongoing`}
        />
        <StatCard
          title="Total KM Driven"
          value={totals.km ? `${totals.km.toLocaleString()} km` : '0 km'}
          icon={TrendingUp}
          color="violet"
          subtitle="Total distance logged"
        />
        <StatCard
          title="Total Fleet Cost"
          value={money(totals.total)}
          icon={DollarSign}
          color="green"
          subtitle="Fuel + EV + Service"
        />
        <StatCard
          title="Fuel / Diesel Cost"
          value={money(totals.fuelCost)}
          icon={Fuel}
          color="orange"
          subtitle="Total liquid fuel refilled"
        />
        <StatCard
          title="EV Charging Cost"
          value={money(totals.chargingCost)}
          icon={Zap}
          color="green"
          subtitle="Total electric charging"
        />
        <StatCard
          title="Maintenance Cost"
          value={money(totals.maintenanceCost)}
          icon={Wrench}
          color="red"
          subtitle="Repairs, tyres & service"
        />
      </div>

      {/* Visual Analytics Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, marginBottom: 20 }}>
        <MetricBarChart
          title="Fleet Expenses Breakdown (This Period)"
          data={expenseChartData}
          valFormatter={(v) => money(v)}
        />
        <DonutBreakdown
          title="Driver Availability Status"
          items={driverAvailabilityItems}
        />
      </div>

      {/* Urgent Alerts Widget */}
      {al?.items?.length ? (
        <div className="card" style={{ borderLeft: '4px solid var(--o)' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--t)' }}>
              <AlertTriangle size={18} style={{ color: 'var(--o)' }} />
              Active System & Expiry Alerts ({al.items.length})
            </span>
            <Link to="/alerts" style={{ fontSize: 13, color: 'var(--p)', fontWeight: 600, textDecoration: 'none' }}>
              View All Alerts →
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {al.items.slice(0, 5).map((a, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: a.severity === 'critical' ? 'var(--r-light)' : 'var(--o-light)',
                  border: `1px solid ${a.severity === 'critical' ? 'var(--r-border)' : 'var(--o-border)'}`,
                  fontSize: 13,
                }}
              >
                <span>
                  <b>{a.title}</b> — {a.subject}
                </span>
                <span style={{ fontWeight: 600, color: a.severity === 'critical' ? 'var(--r)' : '#b45309' }}>
                  {a.daysLeft != null
                    ? a.daysLeft < 0
                      ? 'Expired'
                      : a.daysLeft === 0
                      ? 'Expires today'
                      : `${a.daysLeft} days left`
                    : a.kind === 'stepney'
                    ? 'Unavailable'
                    : 'Due'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Vehicle Fleet Status Table */}
      <div className="top" style={{ marginTop: 24 }}>
        <h3>Vehicle Fleet Status & Mileage</h3>
        <Link to="/vehicles">
          <button className="btn out sm">View All Vehicles</button>
        </Link>
      </div>

      <div className="wrap">
        <table>
          <thead>
            <tr>
              <th>Vehicle</th>
              <th>Status</th>
              <th>Current KM</th>
              <th>Period KM</th>
              <th>Fuel (L / ₹)</th>
              <th>Electric (kWh / ₹)</th>
              <th>Maintenance</th>
              <th>Stepney</th>
              <th>Next Service</th>
            </tr>
          </thead>
          <tbody>
            {(d?.vehicles || []).map((v) => (
              <tr key={v.id}>
                <td>
                  <div className="row" style={{ gap: 10 }}>
                    <AuthImg src={v.imageUrl} size={36} fallbackText={v.number} />
                    <div>
                      <Link
                        to={`/vehicle/${v.id}`}
                        style={{ fontWeight: 700, color: 'var(--p)', textDecoration: 'none' }}
                      >
                        {v.number}
                      </Link>
                      <div className="muted" style={{ fontSize: 11 }}>{v.fuelType}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <Pill t={v.status} c={v.status === 'active' ? 'green' : 'orange'} />
                </td>
                <td style={{ fontWeight: 600 }}>{(v.odometer || 0).toLocaleString()} km</td>
                <td>{v.km || 0} km</td>
                <td>
                  {v.fuelLitres || 0} L / {money(v.fuelCost)}
                </td>
                <td>
                  {v.electricityKwh || 0} kWh / {money(v.chargingCost)}
                </td>
                <td style={{ fontWeight: 600 }}>{money(v.maintenanceCost)}</td>
                <td>
                  {v.stepneyAvailable ? (
                    <span style={{ color: 'var(--g)', fontSize: 12, fontWeight: 600 }}>✓ Available</span>
                  ) : (
                    <Pill t="Not Available" c="red" />
                  )}
                </td>
                <td>{v.nextService ? dstr(v.nextService) : '-'}</td>
              </tr>
            ))}
            {!(d?.vehicles || []).length && (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 24 }} className="muted">
                  No vehicle records found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DriverDash() {
  const { settings } = useAuth();
  const [d, e, loading] = useLoad('/dashboard/driver');

  if (e) return <div className="err">{e}</div>;
  if (!d) return null;

  const gc = { live: 'green', stale: 'orange', disabled: 'red', none: 'grey' };

  return (
    <>
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #7C3AED 0%, #9061F9 100%)',
          color: '#FFFFFF',
          padding: 24,
          marginBottom: 20,
        }}
      >
        <div className="row" style={{ gap: 16 }}>
          <AuthImg src={d.driver.photoUrl} size={64} round fallbackText={d.driver.name} />
          <div>
            <div style={{ opacity: 0.85, fontSize: 13 }}>Welcome to {settings.appName}</div>
            <h2 style={{ margin: '2px 0 6px', fontSize: 24 }}>{d.driver.name}</h2>
            <div className="row" style={{ gap: 8 }}>
              <span
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  padding: '3px 10px',
                  borderRadius: 12,
                  fontSize: 12,
                }}
              >
                Shift: {d.driver.shift || 'Not assigned'}
              </span>
              <span
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  padding: '3px 10px',
                  borderRadius: 12,
                  fontSize: 12,
                }}
              >
                GPS: {d.gps.toUpperCase()}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid">
        <StatCard
          title="Today's Attendance"
          value={d.attendance.replace('_', ' ').toUpperCase()}
          color={d.attendance === 'present' ? 'green' : 'orange'}
          subtitle={d.checkedIn ? 'Checked in' : 'Not checked in'}
        />
        <StatCard
          title="Assigned Vehicle"
          value={d.vehicle ? d.vehicle.number : 'None'}
          subtitle={d.vehicle?.vehicleModel || 'Contact Manager'}
          color="violet"
        />
        <StatCard
          title="Completed Trips"
          value={d.completedTrips}
          color="blue"
          subtitle="Trips completed"
        />
        <StatCard
          title="Total KM Driven"
          value={`${d.totalKm || 0} km`}
          color="green"
          subtitle="Distance on record"
        />
        <StatCard
          title="Leaderboard Rank"
          value={d.position ? `#${d.position}` : '-'}
          color="violet"
          subtitle={`Out of ${d.driversCount} drivers`}
        />
      </div>

      {/* Active Ongoing Trip Banner */}
      {d.ongoing && (
        <div className="card" style={{ borderLeft: '4px solid var(--p)', background: 'var(--p-light)' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontWeight: 700, color: 'var(--p)' }}>CURRENT ONGOING TRIP</span>
            <Link to="/trips">
              <button className="btn sm">Complete / End Trip</button>
            </Link>
          </div>
          <h3 style={{ margin: '4px 0 6px', fontSize: 18 }}>
            {d.ongoing.from} → {d.ongoing.to}
          </h3>
          <div className="muted" style={{ fontSize: 13 }}>
            Vehicle: {d.ongoing.vehicle?.number} · Started at {tstr(d.ongoing.startedAt)}
          </div>
        </div>
      )}

      {/* Assigned Trips */}
      {d.assigned?.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Trips Awaiting Your Acceptance</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {d.assigned.map((t) => (
              <div
                key={t._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 12,
                  border: '1px solid var(--b)',
                  borderRadius: 10,
                }}
              >
                <div>
                  <b style={{ color: 'var(--t)' }}>{t.from} → {t.to}</b>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Scheduled: {tstr(t.scheduledAt)} · Vehicle: {t.vehicle?.number}
                  </div>
                </div>
                <Link to="/trips">
                  <button className="btn sm">Review Trip</button>
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Driver Shortcuts */}
      <div className="card">
        <h4 style={{ margin: '0 0 14px' }}>Quick Actions</h4>
        <div className="row" style={{ gap: 10 }}>
          <Link to="/attendance">
            <button className="btn out">
              <Clock size={16} /> Mark Attendance
            </button>
          </Link>
          <Link to="/trips">
            <button className="btn out">
              <Compass size={16} /> My Trips
            </button>
          </Link>
          <Link to="/fuel">
            <button className="btn out">
              <Fuel size={16} /> Add Fuel
            </button>
          </Link>
          <Link to="/charging">
            <button className="btn out">
              <Zap size={16} /> Add EV Charging
            </button>
          </Link>
          <Link to="/driver-docs">
            <button className="btn out">
              <FileCheck size={16} /> My Documents
            </button>
          </Link>
        </div>
      </div>

      {/* Announcements */}
      {d.announcements?.length > 0 && (
        <div className="card">
          <h4 style={{ margin: '0 0 12px' }}>Latest Announcements</h4>
          {d.announcements.map((a) => (
            <div key={a._id} style={{ padding: '8px 0', borderBottom: '1px solid var(--b-subtle)' }}>
              <b>{a.title}</b>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{a.body}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ================= 2. VEHICLE ACTIVITY =================
export function VehicleActivity() {
  const { id } = useParams();
  const { params, ui } = useRange();
  const [d, e] = useLoad(`/vehicles/${id}/activity`, params);
  const [veh] = useLoad(`/vehicles/${id}`);

  const T = ({ t, h, rows }) => (
    <div style={{ marginBottom: 24 }}>
      <h3 style={{ fontSize: 16, marginBottom: 10 }}>{t}</h3>
      <div className="wrap">
        <table>
          <thead>
            <tr>
              {h.map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={h.length} className="muted" style={{ textAlign: 'center', padding: 20 }}>
                  No {t.toLowerCase()} records in this period
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <>
      <Title
        right={
          <Link to="/">
            <button className="btn out sm">← Back to Dashboard</button>
          </Link>
        }
      >
        Vehicle Activity & History {veh ? `– ${veh.number}` : ''}
      </Title>

      {veh && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="row" style={{ gap: 16 }}>
            <AuthImg src={veh.imageUrl} size={64} fallbackText={veh.number} />
            <div>
              <h2 style={{ margin: 0 }}>{veh.number}</h2>
              <div className="muted">
                {veh.company} {veh.vehicleModel} · {veh.fuelType} · Current Odometer: {veh.odometer?.toLocaleString()} km
              </div>
            </div>
          </div>
        </div>
      )}

      {ui}

      {d && (
        <>
          <T
            t="Trips"
            h={['Date', 'Route', 'Driver', 'Status', 'Kilometers']}
            rows={(d.trips || []).map((t) => [
              dstr(t.startedAt || t.createdAt),
              `${t.from} → ${t.to}`,
              t.driver?.name || '-',
              <Pill key={t._id} t={t.status} c={t.status === 'completed' ? 'green' : 'orange'} />,
              t.totalKm != null ? `${t.totalKm} km` : '-',
            ])}
          />

          <T
            t="Fuel Fill History"
            h={['Date', 'Litres', 'Total Cost', 'Odometer']}
            rows={(d.fuel || []).map((f) => [
              tstr(f.at),
              `${f.litres} L`,
              money(f.total),
              f.odometer ? `${f.odometer.toLocaleString()} km` : '-',
            ])}
          />

          <T
            t="EV Charging History"
            h={['Date', 'Battery %', 'Energy Stored', 'Total Cost']}
            rows={(d.charging || []).map((c) => [
              tstr(c.at),
              `${c.startPct}% → ${c.endPct}%`,
              `${c.energyKwh} kWh`,
              money(c.cost),
            ])}
          />

          <T
            t="Maintenance & Service Logs"
            h={['Date', 'Type', 'Amount', 'Description']}
            rows={(d.maintenance || []).map((m) => [
              dstr(m.date),
              <span key={m._id} style={{ textTransform: 'capitalize' }}>
                {m.kind.replace(/_/g, ' ')}
              </span>,
              money(m.amount),
              m.description || '-',
            ])}
          />
        </>
      )}
    </>
  );
}

// ================= 3. ATTENDANCE =================
export function Attendance() {
  const { user, settings } = useAuth();
  const dr = user.role === 'driver';
  const [me, setMe] = useState(null);
  const [n, setN] = useState(0);
  const [shift, setShift] = useState('');

  const loadMe = () =>
    dr &&
    api
      .get('/drivers/me')
      .then(({ data }) => setMe(data))
      .catch(() => {});

  useEffect(() => {
    loadMe();
  }, [n]);

  const call = async (p, b) => {
    try {
      await api.post(p, b);
      setN((prev) => prev + 1);
    } catch (e) {
      alert(`Attendance error: ${err(e)}`);
    }
  };

  const checkin = () => {
    if (!shift) return alert('Please select a shift before checking in.');
    if (!navigator.geolocation) return call('/attendance/checkin', { shift });

    navigator.geolocation.getCurrentPosition(
      (p) => call('/attendance/checkin', { shift, coords: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      () => call('/attendance/checkin', { shift }),
      { timeout: 5000 }
    );
  };

  const a = me?.attendance;

  return (
    <>
      {dr && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3 style={{ marginTop: 0 }}>Today's Duty Status</h3>
          <p className="muted">
            {a
              ? `Status: ${a.status.toUpperCase()} ${a.shift ? '· ' + a.shift : ''} ${
                  a.checkIn ? '· In: ' + tstr(a.checkIn) : ''
                } ${a.checkOut ? '· Out: ' + tstr(a.checkOut) : ''}`
              : 'Attendance has not been marked for today.'}
          </p>

          {!a ? (
            <div className="row">
              <select
                style={{ width: 190 }}
                value={shift}
                onChange={(e) => setShift(e.target.value)}
              >
                <option value="">Select Shift…</option>
                {(settings.shifts || []).map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.start}-{s.end})
                  </option>
                ))}
              </select>
              <button className="btn" onClick={checkin}>
                <Clock size={16} /> Mark Present & Check In
              </button>
            </div>
          ) : a.status === 'present' && !a.checkOut ? (
            <button className="btn out" onClick={() => call('/attendance/checkout')}>
              Check Out for the Day
            </button>
          ) : null}
        </div>
      )}

      <Resource
        key={n}
        title={dr ? 'My Monthly Attendance Record' : 'Driver Attendance'}
        url="/attendance"
        params={{ range: 'month' }}
        canAdd={!dr}
        addLabel="Log / Correct Attendance"
        columns={[
          { label: 'Date', key: 'date' },
          ...(dr ? [] : [{ label: 'Driver', render: (r) => <b>{r.driver?.name}</b> }]),
          { label: 'Shift', key: 'shift' },
          {
            label: 'Status',
            render: (r) => (
              <Pill
                t={r.status}
                c={r.status === 'present' ? 'green' : r.status === 'absent' ? 'red' : 'orange'}
              />
            ),
          },
          { label: 'Check-In', render: (r) => tstr(r.checkIn) },
          { label: 'Check-Out', render: (r) => tstr(r.checkOut) },
          { label: 'Corrections', render: (r) => `${r.corrections?.length || 0} audit log(s)` },
        ]}
        fields={[
          {
            key: 'driver',
            label: 'Driver',
            required: true,
            type: 'select',
            optionsUrl: '/drivers',
            labelKey: 'name',
          },
          { key: 'date', label: 'Date (YYYY-MM-DD)', type: 'date', required: true },
          {
            key: 'status',
            label: 'Attendance Status',
            type: 'select',
            required: true,
            options: ['present', 'absent', 'leave', 'weekly_off'].map((x) => ({ value: x, label: x })),
          },
          { key: 'shift', label: 'Shift', type: 'select', optionsFrom: 'shifts' },
          { key: 'reason', label: 'Correction Reason', required: true },
        ]}
      />
    </>
  );
}

// ================= 4. LIVE TRACKING & AVAILABILITY =================
const ST = {
  on_trip: ['On Trip', ''],
  available: ['Available', 'green'],
  on_leave: ['On Leave', 'orange'],
  weekly_off: ['Weekly Off', 'grey'],
  inactive: ['Inactive', 'grey'],
  not_checked_in: ['Not checked in', 'red'],
};

const GPS = {
  live: ['Live GPS', 'green'],
  stale: ['Stale GPS', 'orange'],
  disabled: ['Location disabled', 'red'],
  none: ['No location yet', 'grey'],
};

export function Tracking({ availability }) {
  const { settings } = useAuth();
  const [items, setItems] = useState([]);
  const [shift, setShift] = useState('');

  const load = useCallback(
    () =>
      api
        .get('/tracking', { params: { shift: shift || undefined } })
        .then(({ data }) => setItems(data.items || []))
        .catch(() => {}),
    [shift]
  );

  useEffect(() => {
    load();
    const t = setInterval(load, 25000);
    return () => clearInterval(t);
  }, [load]);

  const openMap = async (d) => {
    const g = d.gps;
    if (g.lat == null) return alert('No GPS coordinates received for this driver yet.');
    let url = `https://www.google.com/maps/search/?api=1&query=${g.lat},${g.lng}`;

    if (d.trip) {
      try {
        const { data } = await api.get(`/tracking/${d.id}/route`, { params: { trip: d.trip.id } });
        const p = data.points || [];
        if (p.length > 1) {
          const mid = p
            .slice(1, -1)
            .filter((_, i, a) => i % Math.max(1, Math.ceil(a.length / 8)) === 0)
            .slice(0, 8);
          url = `https://www.google.com/maps/dir/?api=1&origin=${p[0].lat},${p[0].lng}&destination=${g.lat},${
            g.lng
          }&waypoints=${mid.map((x) => `${x.lat},${x.lng}`).join('|')}`;
        }
      } catch {}
    }
    window.open(url, '_blank');
  };

  const counts = items.reduce((a, d) => ({ ...a, [d.status]: (a[d.status] || 0) + 1 }), {});

  return (
    <>
      <Title>{availability ? 'Driver Real-Time Availability' : 'Live Driver GPS Tracking'}</Title>

      {/* Shift Filter Pills */}
      <div className="row" style={{ marginBottom: 14 }}>
        <button
          className={`btn sm ${shift === '' ? '' : 'out'}`}
          onClick={() => setShift('')}
        >
          All Shifts ({items.length})
        </button>
        {(settings.shifts || []).map((s) => (
          <button
            key={s.name}
            className={`btn sm ${shift === s.name ? '' : 'out'}`}
            onClick={() => setShift(s.name)}
          >
            {s.name}
          </button>
        ))}
      </div>

      {availability && (
        <div className="row" style={{ marginBottom: 18, gap: 8 }}>
          {Object.entries(ST).map(([k, [l, c]]) => (
            <Pill key={k} t={`${l}: ${counts[k] || 0}`} c={c} />
          ))}
        </div>
      )}

      {/* Driver Cards Grid */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))' }}>
        {items.map((d) => (
          <div
            key={d.id}
            className={`card ${d.bright ? '' : 'faded'}`}
            style={{
              borderColor: d.bright ? 'var(--p)' : 'var(--b)',
              boxShadow: d.bright ? 'var(--shadow-md)' : 'var(--shadow-sm)',
            }}
          >
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="row" style={{ gap: 10 }}>
                <AuthImg src={d.photoUrl} size={44} round fallbackText={d.name} />
                <div>
                  <b style={{ fontSize: 15 }}>{d.name}</b>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {d.vehicle || 'No vehicle'} · {d.shift || 'No shift'}
                  </div>
                </div>
              </div>

              {!availability && d.bright && (
                <button className="btn out sm" onClick={() => openMap(d)}>
                  <MapPin size={13} /> Maps
                </button>
              )}
            </div>

            <div className="row" style={{ gap: 6, marginTop: 10 }}>
              <Pill t={ST[d.status]?.[0] || d.status} c={ST[d.status]?.[1] || ''} />
              {!availability && d.gps && (
                <Pill t={GPS[d.gps.status]?.[0] || d.gps.status} c={GPS[d.gps.status]?.[1] || ''} />
              )}
            </div>

            {d.trip && (
              <div
                style={{
                  marginTop: 10,
                  padding: 8,
                  borderRadius: 6,
                  background: 'var(--p-light)',
                  fontSize: 12,
                }}
              >
                <b>Ongoing Trip:</b> {d.trip.from} → {d.trip.to}
              </div>
            )}

            {!availability && d.gps?.lastAt && (
              <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
                Last update: {tstr(d.gps.lastAt)}
              </div>
            )}
          </div>
        ))}

        {!items.length && (
          <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 32 }}>
            <span className="muted">No drivers registered or matching filter</span>
          </div>
        )}
      </div>
    </>
  );
}

// ================= 5. EXPENSES =================
export function Expenses() {
  const { params, ui } = useRange();
  const [d] = useLoad('/expenses', params);
  const t = d?.totals || {};
  const max = Math.max(...(d?.rows || []).map((r) => r.total), 1);

  return (
    <>
      <Title>Fleet Operating Expenses</Title>
      {ui}

      <div className="grid">
        <StatCard title="Total Operating Cost" value={money(t.total)} color="green" icon={DollarSign} />
        <StatCard title="Total Fuel Expenses" value={money(t.fuelCost)} color="orange" icon={Fuel} />
        <StatCard title="EV Charging Expenses" value={money(t.chargingCost)} color="green" icon={Zap} />
        <StatCard title="Maintenance Expenses" value={money(t.maintenanceCost)} color="red" icon={Wrench} />
        <StatCard title="Average Cost / Trip" value={money(t.avgCostPerTrip)} color="blue" icon={Compass} />
      </div>

      <h3 style={{ marginTop: 24 }}>Vehicle Cost Breakdown</h3>
      {(d?.rows || []).map((r) => (
        <div className="card" key={r.vehicleId}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
            <b>{r.vehicle} ({r.fuelType})</b>
            <b style={{ color: 'var(--p)', fontSize: 16 }}>{money(r.total)}</b>
          </div>
          <div className="bar" style={{ margin: '8px 0' }}>
            <i style={{ width: `${(r.total / max) * 100}%` }} />
          </div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Fuel: {money(r.fuelCost)} · EV: {money(r.chargingCost)} · Maintenance: {money(r.maintenanceCost)} · {r.km} km logged · Fuel/km: {money(r.fuelPerKm)}
          </div>
        </div>
      ))}
    </>
  );
}

// ================= 6. LEADERBOARD =================
export function Leaderboard() {
  const [months, setMonths] = useState([]);
  const [month, setMonth] = useState('');
  const [tab, setTab] = useState('overall');
  const [d, setD] = useState(null);

  useEffect(() => {
    api.get('/leaderboard/months').then(({ data }) => {
      const m = (data.items || []).map((x) => (typeof x === 'string' ? x : x.month));
      setMonths(m);
      setMonth(m[0]);
    });
  }, []);

  useEffect(() => {
    if (month) api.get('/leaderboard', { params: { month } }).then(({ data }) => setD(data));
  }, [month]);

  const rows = d ? [...d.rows].sort((a, b) => a.ranks[tab] - b.ranks[tab]) : [];
  const val = (r) =>
    ({
      overall: `${r.score} pts`,
      trips: `${r.completedTrips} trips`,
      km: `${r.km} km`,
      attendance: `${r.attendanceRate}%`,
      workingDays: `${r.workingDays} days`,
    }[tab]);

  return (
    <>
      <Title
        right={
          <select
            style={{ width: 170 }}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            {months.map((m) => (
              <option key={m} value={m}>
                Month: {m}
              </option>
            ))}
          </select>
        }
      >
        Driver Activity Leaderboard
      </Title>

      <div className="row" style={{ marginBottom: 14 }}>
        {[
          ['overall', 'Overall Performance'],
          ['trips', 'Most Completed Trips'],
          ['km', 'Highest Kilometres'],
          ['attendance', 'Best Attendance Rate'],
          ['workingDays', 'Most Working Days'],
        ].map(([k, l]) => (
          <button
            key={k}
            className={`btn sm ${tab === k ? '' : 'out'}`}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>

      {d?.winner && (
        <div
          className="card"
          style={{
            background: 'linear-gradient(135deg, #7C3AED 0%, #A78BFA 100%)',
            color: '#FFFFFF',
            padding: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <span style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.8, opacity: 0.9 }}>
              🏆 {d.frozen ? 'Monthly Champion' : 'Current Leader'} ({d.month})
            </span>
            <h2 style={{ margin: '4px 0 0', fontSize: 22 }}>{d.winner.name}</h2>
          </div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{d.winner.score} PTS</div>
        </div>
      )}

      <div className="wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Driver</th>
              <th>{tab === 'overall' ? 'Score' : 'Metric Value'}</th>
              <th>Trips Done</th>
              <th>Cancelled</th>
              <th>Distance</th>
              <th>Days Worked</th>
              <th>Day Shift</th>
              <th>Night Shift</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.driver)}>
                <td>
                  <b style={{ color: r.ranks[tab] === 1 ? 'var(--p)' : 'var(--t)' }}>
                    #{r.ranks[tab]}
                  </b>
                </td>
                <td>
                  <div className="row" style={{ gap: 8 }}>
                    <AuthImg src={r.photoUrl} size={34} round fallbackText={r.name} />
                    <b>{r.name}</b>
                  </div>
                </td>
                <td style={{ fontWeight: 700, color: 'var(--p)' }}>{val(r)}</td>
                <td>{r.completedTrips}</td>
                <td>{r.cancelledTrips}</td>
                <td>{r.km} km</td>
                <td>{r.workingDays}</td>
                <td>{r.dayShift}</td>
                <td>{r.nightShift}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ================= 7. NOTIFICATIONS & ALERTS =================
export function Notifications() {
  const [d] = useLoad('/notifications');

  useEffect(() => {
    api.post('/notifications/read-all').catch(() => {});
  }, []);

  return (
    <>
      <Title>Activity Notifications</Title>
      {d?.items?.map((n) => (
        <div
          className="card"
          key={n._id}
          style={{
            borderLeft: `4px solid ${n.read ? 'var(--b)' : 'var(--p)'}`,
            background: n.read ? '#FFFFFF' : 'var(--p-light)',
          }}
        >
          <b>{n.title}</b>
          <div className="muted" style={{ margin: '4px 0 2px' }}>{n.body}</div>
          <div className="muted" style={{ fontSize: 11 }}>{tstr(n.createdAt)}</div>
        </div>
      ))}
      {d && !d.items?.length && (
        <div className="card" style={{ textAlign: 'center', padding: 32 }}>
          <span className="muted">No notifications yet</span>
        </div>
      )}
    </>
  );
}

export function Alerts() {
  const { user } = useAuth();
  const [d] = useLoad(user.role === 'driver' ? '/alerts/me' : '/alerts');

  return (
    <>
      <Title>Document & Service Expiry Alerts</Title>
      {d?.items?.map((a) => (
        <div
          className="card"
          key={a.id + a.level}
          style={{
            borderLeft: `4px solid ${a.severity === 'critical' ? 'var(--r)' : 'var(--o)'}`,
          }}
        >
          <b style={{ color: a.severity === 'critical' ? 'var(--r)' : '#b45309' }}>
            {a.title} · {a.subject}
          </b>
          <div className="muted" style={{ marginTop: 4 }}>
            {a.kind === 'stepney'
              ? 'Stepney tyre is marked as not available on this vehicle.'
              : a.kind === 'service'
              ? `Next scheduled service: ${dstr(a.expiry)} ${a.kmLeft != null ? `(${a.kmLeft} km remaining)` : ''}`
              : `Expiry Date: ${dstr(a.expiry)} · ${
                  a.daysLeft < 0
                    ? `Expired ${-a.daysLeft} day(s) ago`
                    : a.daysLeft === 0
                    ? 'Expires today!'
                    : `Expires in ${a.daysLeft} days`
                }`}
          </div>
        </div>
      ))}
      {d && !d.items?.length && (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <span style={{ color: 'var(--g)', fontWeight: 600 }}>
            ✓ All clear! No upcoming document or service expirations.
          </span>
        </div>
      )}
    </>
  );
}

// ================= 8. EXCEL & PPTX REPORTS =================
export function Reports() {
  const [f, setF] = useState({});
  const [busy, setBusy] = useState('');
  const [vs] = useLoad('/vehicles');
  const [ds] = useLoad('/drivers');
  const { settings } = useAuth();

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const run = async (kind) => {
    setBusy(kind);
    try {
      await download(
        `/reports/${kind}`,
        Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
        `fleet-report-${new Date().toISOString().slice(0, 10)}.${kind === 'excel' ? 'xlsx' : 'pptx'}`
      );
    } catch (e) {
      alert(`Report download error: ${err(e)}`);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <Title>Export Fleet Analytics & Reports</Title>
      <div className="card" style={{ maxWidth: 540 }}>
        <label>Time Period</label>
        <select value={f.range || ''} onChange={set('range')}>
          <option value="">All Time</option>
          {RANGES.filter((r) => r[0] !== 'custom').map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>

        <label>Specific Month (Overrides period above)</label>
        <input type="month" value={f.month || ''} onChange={set('month')} />

        <div className="row" style={{ gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label>From Date</label>
            <input type="date" value={f.from || ''} onChange={set('from')} />
          </div>
          <div style={{ flex: 1 }}>
            <label>To Date</label>
            <input type="date" value={f.to || ''} onChange={set('to')} />
          </div>
        </div>

        <label>Vehicle Filter</label>
        <select value={f.vehicle || ''} onChange={set('vehicle')}>
          <option value="">All Vehicles</option>
          {vs?.items?.map((v) => (
            <option key={v._id} value={v._id}>
              {v.number} ({v.vehicleModel})
            </option>
          ))}
        </select>

        <label>Driver Filter</label>
        <select value={f.driver || ''} onChange={set('driver')}>
          <option value="">All Drivers</option>
          {ds?.items?.map((v) => (
            <option key={v._id} value={v._id}>
              {v.name}
            </option>
          ))}
        </select>

        <label>Shift Filter (for attendance)</label>
        <select value={f.shift || ''} onChange={set('shift')}>
          <option value="">All Shifts</option>
          {(settings.shifts || []).map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>

        <div className="row" style={{ marginTop: 20, gap: 10 }}>
          <button className="btn" disabled={!!busy} onClick={() => run('excel')}>
            <FileSpreadsheet size={16} />
            {busy === 'excel' ? 'Generating Workbook...' : 'Download Excel (13 Sheets)'}
          </button>
          <button className="btn out" disabled={!!busy} onClick={() => run('pptx')}>
            <Download size={16} />
            {busy === 'pptx' ? 'Generating Slides...' : 'Download PowerPoint (PPTX)'}
          </button>
        </div>
      </div>
    </>
  );
}

// ================= 9. USERS & APPROVALS (SUPER ADMIN) =================
export function Users() {
  const [st, setSt] = useState('pending');
  const [n, setN] = useState(0);
  const [d] = useLoad('/users', { status: st, limit: 100 }, [n]);

  const run = async (fn, msg) => {
    try {
      const r = await fn();
      if (r?.data?.temporaryPassword) {
        alert(
          `${msg}\n\nONE-TIME TEMPORARY PASSWORD: ${r.data.temporaryPassword}\n\nPlease share this securely with the user. It will not be shown again.`
        );
      }
      setN((prev) => prev + 1);
    } catch (e) {
      alert(err(e));
    }
  };

  return (
    <>
      <Title>User Management & Approvals</Title>
      <div className="row" style={{ marginBottom: 14 }}>
        {['pending', 'active', 'deactivated', 'rejected'].map((s) => (
          <button
            key={s}
            className={`btn sm ${st === s ? '' : 'out'}`}
            style={{ textTransform: 'capitalize' }}
            onClick={() => setSt(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Username</th>
              <th>Mobile</th>
              <th>Role</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {d?.items?.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="row" style={{ gap: 8 }}>
                    <AuthImg src={u.photoUrl} size={36} round fallbackText={u.fullName} />
                    <b>{u.fullName}</b>
                  </div>
                </td>
                <td>@{u.username}</td>
                <td>{u.mobile}</td>
                <td>
                  <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                    {u.role.replace('_', ' ')}
                  </span>
                </td>
                <td>
                  <Pill t={u.status} c={u.status === 'active' ? 'green' : u.status === 'pending' ? 'orange' : 'red'} />
                </td>
                <td>
                  <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                    {u.status === 'pending' && (
                      <>
                        <button
                          className="btn sm"
                          onClick={() =>
                            run(() => api.post(`/users/${u.id}/approve`), `Approved account for ${u.fullName}`)
                          }
                        >
                          Approve
                        </button>
                        <button
                          className="btn red sm"
                          onClick={() => run(() => api.post(`/users/${u.id}/reject`), `Rejected ${u.fullName}`)}
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {u.status === 'active' && (
                      <>
                        <button
                          className="btn out sm"
                          onClick={() =>
                            run(() => api.post(`/users/${u.id}/reset-password`), `Password reset for ${u.fullName}`)
                          }
                        >
                          Reset Password
                        </button>
                        {u.role !== 'super_admin' && (
                          <button
                            className="btn red sm"
                            onClick={() =>
                              run(() => api.patch(`/users/${u.id}/active`, { active: false }), `Deactivated ${u.fullName}`)
                            }
                          >
                            Deactivate
                          </button>
                        )}
                      </>
                    )}

                    {(u.status === 'deactivated' || u.status === 'rejected') && (
                      <button
                        className="btn sm"
                        onClick={() =>
                          run(
                            () =>
                              u.status === 'rejected'
                                ? api.post(`/users/${u.id}/approve`)
                                : api.patch(`/users/${u.id}/active`, { active: true }),
                            `Reactivated ${u.fullName}`
                          )
                        }
                      >
                        Activate
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!(d?.items || []).length && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 24 }} className="muted">
                  No users found in status "{st}"
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ================= 10. SUPER ADMIN SETTINGS =================
export function Settings() {
  const { settings, saveSettings } = useAuth();
  const [form, setForm] = useState(null);
  const [n, setN] = useState(0);
  const [prices] = useLoad('/prices', {}, [n]);

  const csv = (s) =>
    String(s)
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

  const generalFields = [
    { key: 'appName', label: 'Application Name' },
    { key: 'companyName', label: 'Organization / Company Name' },
    { key: 'primaryColor', label: 'Primary Theme Color (Hex e.g. #7C3AED)' },
    { key: 'secondaryColor', label: 'Secondary Tint Color (Hex e.g. #EDE9FE)' },
    { key: 'textColor', label: 'Base Text Color (Hex e.g. #1F1235)' },
    { key: 'logoUrl', label: 'Company Logo Image', type: 'file' },
  ];

  const rulesFields = [
    { key: 'gpsIntervalSec', label: 'GPS Update Frequency (Seconds, min 15)', type: 'number' },
    { key: 'tripWindowHours', label: 'Trip Conflict Prevention Window (Hours)', type: 'number' },
    { key: 'wTrips', label: 'Leaderboard Weight: Trips Completed', type: 'number' },
    { key: 'wKm', label: 'Leaderboard Weight: Total Distance (KM)', type: 'number' },
    { key: 'wAtt', label: 'Leaderboard Weight: Attendance Percentage', type: 'number' },
    { key: 'wDays', label: 'Leaderboard Weight: Working Days Count', type: 'number' },
    { key: 'shifts', label: 'Configured Shifts (Format: Name=HH:mm-HH:mm, comma separated)' },
    { key: 'docNames', label: 'Document Checklist Names (Comma separated)' },
    { key: 'vehicleTypes', label: 'Vehicle Body Types (Comma separated)' },
  ];

  const initialRules = {
    gpsIntervalSec: settings.gpsIntervalSec,
    tripWindowHours: settings.tripWindowHours,
    wTrips: settings.weights?.trips,
    wKm: settings.weights?.km,
    wAtt: settings.weights?.attendance,
    wDays: settings.weights?.workingDays,
    shifts: (settings.shifts || []).map((s) => `${s.name}=${s.start}-${s.end}`).join(', '),
    docNames: (settings.docNames || []).join(', '),
    vehicleTypes: (settings.vehicleTypes || []).join(', '),
  };

  const saveRules = async (v) => {
    const b = {
      weights: {
        trips: v.wTrips ?? 0,
        km: v.wKm ?? 0,
        attendance: v.wAtt ?? 0,
        workingDays: v.wDays ?? 0,
      },
    };
    if (v.gpsIntervalSec !== undefined) b.gpsIntervalSec = v.gpsIntervalSec;
    if (v.tripWindowHours !== undefined) b.tripWindowHours = v.tripWindowHours;
    if (v.shifts) {
      b.shifts = csv(v.shifts).map((s) => {
        const m = s.match(/^(.+?)=(\d{2}:\d{2})-(\d{2}:\d{2})$/);
        if (!m) throw new Error(`Invalid shift format: "${s}". Must be Name=HH:mm-HH:mm`);
        return { name: m[1], start: m[2], end: m[3] };
      });
    }
    if (v.docNames) b.docNames = csv(v.docNames);
    if (v.vehicleTypes) b.vehicleTypes = csv(v.vehicleTypes);

    const res = await api.put('/settings', b);
    saveSettings(res.data);
  };

  return (
    <>
      <Title>Super Admin Configuration & Settings</Title>
      <div className="row" style={{ marginBottom: 20, gap: 10 }}>
        <button className="btn" onClick={() => setForm('g')}>
          Branding & Theme Colors
        </button>
        <button className="btn" onClick={() => setForm('r')}>
          Business Rules, Shifts & Weights
        </button>
        <button className="btn out" onClick={() => setForm('p')}>
          + Set Fuel / Power Price
        </button>
      </div>

      <h3>Official Fuel & Electricity Price History</h3>
      <div className="wrap">
        <table>
          <thead>
            <tr>
              <th>Resource Type</th>
              <th>Official Rate</th>
              <th>Effective Starting From</th>
            </tr>
          </thead>
          <tbody>
            {prices?.items?.map((p) => (
              <tr key={p._id}>
                <td>
                  <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{p.kind}</span>
                </td>
                <td>
                  <b>₹{p.price}</b>
                  {p.kind === 'electricity' ? '/kWh' : '/Litre'}
                </td>
                <td>{dstr(p.effectiveFrom)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form === 'g' && (
        <Form
          title="Branding & System Colors"
          fields={generalFields}
          initial={settings}
          onSubmit={async (v) => saveSettings((await api.put('/settings', v)).data)}
          onClose={() => setForm(null)}
        />
      )}

      {form === 'r' && (
        <Form
          title="System Rules, Shift Timings & Weights"
          fields={rulesFields}
          initial={initialRules}
          onSubmit={saveRules}
          onClose={() => setForm(null)}
        />
      )}

      {form === 'p' && (
        <Form
          title="Set Official Resource Price"
          submitLabel="Record Price Rate"
          fields={[
            {
              key: 'kind',
              label: 'Energy Type',
              type: 'select',
              required: true,
              options: ['diesel', 'petrol', 'electricity'].map((x) => ({ value: x, label: x })),
            },
            { key: 'price', label: 'Rate (₹)', type: 'number', required: true },
            { key: 'effectiveFrom', label: 'Effective Date & Time (blank = now)', type: 'datetime' },
          ]}
          onSubmit={async (v) => {
            await api.post('/prices', v);
            setN((prev) => prev + 1);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}
