import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Resource, { Pill } from '../components/Resource.jsx';
import AuthImg from '../components/AuthImg.jsx';
import Form from '../components/Form.jsx';
import { useAuth } from '../auth.jsx';
import { api, err, dstr, tstr, money } from '../api.js';
import {
  Car,
  User,
  FileText,
  Wrench,
  Fuel as FuelIcon,
  Zap,
  Calendar,
  Radio,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Eye,
  Navigation,
} from 'lucide-react';

export const MGR = ['incharge', 'admin', 'super_admin'];
const useMgr = () => MGR.includes(useAuth().user.role);

const vOpt = { type: 'select', optionsUrl: '/vehicles', labelKey: 'number' };
const dOpt = { type: 'select', optionsUrl: '/drivers', labelKey: 'name' };
const opt = (a) => a.map((x) => ({ value: x, label: x.replace(/_/g, ' ') }));

const sc = (s) =>
  ({
    active: 'green',
    completed: 'green',
    approved: 'green',
    present: 'green',
    pending: 'orange',
    maintenance: 'orange',
    inactive: 'grey',
    cancelled: 'red',
    rejected: 'red',
    absent: 'red',
    assigned: 'orange',
    accepted: 'green',
    ongoing: 'blue',
  }[s] || '');

// ================= 1. VEHICLES MANAGEMENT =================
export function Vehicles() {
  const m = useMgr();
  const { settings } = useAuth();

  return (
    <Resource
      title="Fleet Vehicles"
      url="/vehicles"
      searchable
      canAdd={m}
      canEdit={m}
      canDelete={m}
      addLabel="Add New Vehicle"
      columns={[
        {
          label: 'Photo',
          render: (v) => <AuthImg src={v.imageUrl} size={46} fallbackText={v.number} />,
        },
        {
          label: 'Vehicle Number',
          render: (v) => (
            <div>
              <Link
                to={`/vehicle/${v._id}`}
                style={{ fontWeight: 700, color: 'var(--p)', textDecoration: 'none' }}
              >
                {v.number}
              </Link>
              <div className="muted" style={{ fontSize: 12 }}>
                {v.company || ''} {v.vehicleModel}
              </div>
            </div>
          ),
        },
        {
          label: 'Type & Fuel',
          render: (v) => (
            <div>
              <div>{v.vehicleType || 'Standard'}</div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: v.fuelType === 'Electric' ? 'var(--g)' : 'var(--t-muted)',
                }}
              >
                {v.fuelType}
              </span>
            </div>
          ),
        },
        {
          label: 'Current KM',
          render: (v) => (
            <span style={{ fontWeight: 600 }}>{(v.odometer || 0).toLocaleString()} km</span>
          ),
        },
        {
          label: 'Stepney',
          render: (v) =>
            v.stepney?.available === false ? (
              <Pill t="Not Available" c="red" />
            ) : (
              <span style={{ color: 'var(--g)', fontSize: 13, fontWeight: 600 }}>✓ Available</span>
            ),
        },
        {
          label: 'Status',
          render: (v) => <Pill t={v.status} c={sc(v.status)} />,
        },
      ]}
      actions={(v) => (
        <Link to={`/vehicle/${v._id}`}>
          <button className="btn out sm" title="View vehicle history & activity">
            <Eye size={13} /> Activity
          </button>
        </Link>
      )}
      fields={[
        { key: 'number', label: 'Vehicle Number (e.g. DL01AB1234)', required: true },
        { key: 'company', label: 'Manufacturer / Company (e.g. Toyota, Tata)' },
        { key: 'vehicleModel', label: 'Model (e.g. Innova Crysta, Nexon EV)', required: true },
        {
          key: 'vehicleType',
          label: 'Body Type',
          type: 'select',
          options: opt(settings.vehicleTypes || ['Sedan', 'SUV', 'Van', 'Bus', 'Hatchback']),
        },
        {
          key: 'fuelType',
          label: 'Fuel Type',
          type: 'select',
          required: true,
          options: opt(['Diesel', 'Petrol', 'Electric', 'Hybrid']),
        },
        { key: 'imageUrl', label: 'Vehicle Photo', type: 'file' },
        { key: 'registrationDate', label: 'Registration Date', type: 'date' },
        { key: 'odometer', label: 'Current Odometer (KM)', type: 'number', required: true },
        { key: 'capacity', label: 'Passenger Capacity', type: 'number' },
        { key: 'tankCapacity', label: 'Fuel Tank Capacity (Litres for Diesel/Petrol)', type: 'number' },
        { key: 'batteryKwh', label: 'Battery Capacity (kWh for EV)', type: 'number' },
        { key: 'kwhPer100', label: 'Expected kWh/100km (for EV)', type: 'number' },
        { key: 'chargingEfficiency', label: 'Charging Efficiency % (e.g. 90)', type: 'number' },
        {
          key: 'status',
          label: 'Vehicle Status',
          type: 'select',
          options: opt(['active', 'inactive', 'maintenance']),
        },
        { key: 'notes', label: 'Additional Remarks', type: 'textarea' },
      ]}
    />
  );
}

// ================= 2. DRIVER MANAGEMENT =================
export function Drivers() {
  const [renewModal, setRenewModal] = useState(null);

  const base = [
    { key: 'licenceNumber', label: 'Driving Licence Number', required: true },
    { key: 'licencePhoto', label: 'Licence Document Copy', type: 'file' },
    { key: 'issueDate', label: 'Licence Issue Date', type: 'date' },
    { key: 'expiryDate', label: 'Licence Expiry Date', type: 'date', required: true },
    { key: 'joiningDate', label: 'Joining Date', type: 'date' },
    { key: 'shift', label: 'Default Shift', type: 'select', optionsFrom: 'shifts' },
    { key: 'vehicle', label: 'Assigned Vehicle', ...vOpt },
    { key: 'status', label: 'Status', type: 'select', options: opt(['active', 'inactive']) },
  ];

  const fields = [
    {
      key: 'user',
      label: 'Driver Account (Approved User)',
      type: 'select',
      required: true,
      createOnly: true,
      optionsUrl: '/drivers/candidates',
      labelOf: (u) => `${u.fullName} (@${u.username} · ${u.mobile})`,
    },
    { key: 'photoUrl', label: 'Driver Photo', type: 'file' },
    ...base,
  ];

  const renewAction = (d, reload) => (
    <button
      className="btn out sm"
      title="Renew driving licence"
      onClick={() => setRenewModal({ driver: d, reload })}
    >
      <RotateCcw size={13} /> Renew Licence
    </button>
  );

  return (
    <>
      <Resource
        title="Fleet Drivers"
        url="/drivers"
        searchable
        canAdd
        canEdit
        canDelete
        addLabel="Add Driver"
        fields={fields}
        actions={renewAction}
        columns={[
          {
            label: 'Photo',
            render: (d) => <AuthImg src={d.photoUrl} size={42} round fallbackText={d.name} />,
          },
          {
            label: 'Driver Name',
            render: (d) => (
              <div>
                <b style={{ color: 'var(--t)' }}>{d.name}</b>
                <div className="muted" style={{ fontSize: 12 }}>{d.mobile}</div>
              </div>
            ),
          },
          {
            label: 'Licence Number',
            render: (d) => (
              <div>
                <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{d.licenceNumber}</span>
                {d.licenceHistory?.length > 0 && (
                  <div className="muted" style={{ fontSize: 11 }}>
                    Renewed {d.licenceHistory.length}×
                  </div>
                )}
              </div>
            ),
          },
          {
            label: 'Licence Expiry',
            render: (d) => {
              if (!d.expiryDate) return '-';
              const days = Math.floor((new Date(d.expiryDate) - Date.now()) / 864e5);
              return (
                <div>
                  <div>{dstr(d.expiryDate)}</div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: days < 0 ? 'var(--r)' : days <= 30 ? 'var(--o)' : 'var(--g)',
                    }}
                  >
                    {days < 0 ? `Expired (${-days}d ago)` : `${days} days left`}
                  </span>
                </div>
              );
            },
          },
          {
            label: 'Shift',
            render: (d) => d.shift || '-',
          },
          {
            label: 'Assigned Vehicle',
            render: (d) => d.vehicle?.number || <span className="muted">None</span>,
          },
          {
            label: 'Status',
            render: (d) => <Pill t={d.status} c={sc(d.status)} />,
          },
        ]}
      />

      {/* Renew Licence Modal */}
      {renewModal && (
        <Form
          title={`Renew Licence – ${renewModal.driver.name}`}
          submitLabel="Confirm Licence Renewal"
          fields={[
            {
              key: 'licenceNumber',
              label: 'Updated Licence Number',
              required: true,
            },
            {
              key: 'expiryDate',
              label: 'New Expiry Date',
              type: 'date',
              required: true,
            },
            {
              key: 'licencePhoto',
              label: 'New Licence Document Copy',
              type: 'file',
            },
          ]}
          initial={{
            licenceNumber: renewModal.driver.licenceNumber,
            expiryDate: '',
          }}
          onSubmit={async (val) => {
            await api.post(`/drivers/${renewModal.driver._id}/renew-licence`, val);
            renewModal.reload();
          }}
          onClose={() => setRenewModal(null)}
        />
      )}
    </>
  );
}

// ================= 3. DOCUMENTS MANAGEMENT =================
const DocPage = ({ ownerType }) => {
  const { user } = useAuth();
  const m = useMgr();
  const isVehicle = ownerType === 'vehicle';

  const f = [
    {
      key: 'owner',
      label: isVehicle ? 'Vehicle' : 'Driver',
      required: true,
      createOnly: true,
      ...(isVehicle ? vOpt : dOpt),
    },
    {
      key: 'name',
      label: 'Document Type',
      type: 'select',
      required: true,
      optionsFrom: 'docNames',
    },
    { key: 'number', label: 'Document Registration / Policy Number' },
    { key: 'fileUrl', label: 'Document File (PDF / Image)', type: 'file' },
    { key: 'issueDate', label: 'Issue Date', type: 'date' },
    { key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true },
    { key: 'remarks', label: 'Remarks / Notes' },
  ];

  const renewAction = (d, reload) =>
    m && (
      <button
        className="btn out sm"
        title="Renew document"
        onClick={async () => {
          const exp = prompt('Enter new expiry date (YYYY-MM-DD):');
          if (!exp) return;
          const num = prompt('Enter new document number (optional):', d.number || '') || d.number;
          try {
            await api.post(`/documents/${d._id}/renew`, { expiryDate: exp, number: num });
            reload();
          } catch (x) {
            alert(err(x));
          }
        }}
      >
        <RotateCcw size={13} /> Renew
      </button>
    );

  return (
    <Resource
      title={user.role === 'driver' ? 'My Official Documents' : `${isVehicle ? 'Vehicle' : 'Driver'} Documents`}
      url="/documents"
      params={{ ownerType }}
      canAdd={m}
      canDelete={m}
      addLabel={`Add ${isVehicle ? 'Vehicle' : 'Driver'} Document`}
      fields={f}
      actions={renewAction}
      columns={[
        { label: 'Document Name', key: 'name' },
        {
          label: 'Number / Ref',
          render: (d) => <span style={{ fontFamily: 'monospace' }}>{d.number || '-'}</span>,
        },
        {
          label: 'Document Copy',
          render: (d) =>
            d.fileUrl ? (
              <AuthImg src={d.fileUrl} size={36} fallbackText="DOC" />
            ) : (
              <span className="muted">None</span>
            ),
        },
        { label: 'Issued Date', render: (d) => dstr(d.issueDate) },
        {
          label: 'Expiry Date',
          render: (d) => {
            if (!d.expiryDate) return '-';
            const days = Math.floor((new Date(d.expiryDate) - Date.now()) / 864e5);
            return (
              <Pill
                t={days < 0 ? `Expired (${-days}d ago)` : days <= 30 ? `Expires in ${days}d` : dstr(d.expiryDate)}
                c={days < 0 ? 'red' : days <= 30 ? 'orange' : 'green'}
              />
            );
          },
        },
        {
          label: 'History Versions',
          render: (d) => `${(d.history || []).length} past renewal(s)`,
        },
      ]}
    />
  );
};

export const VehicleDocs = () => <DocPage ownerType="vehicle" />;
export const DriverDocs = () => <DocPage ownerType="driver" />;

// ================= 4. MAINTENANCE MANAGEMENT =================
export const Maintenance = () => (
  <Resource
    title="Vehicle Maintenance & Repairs"
    url="/maintenance"
    canAdd
    canDelete
    addLabel="Log Maintenance"
    columns={[
      { label: 'Date', render: (r) => dstr(r.date) },
      {
        label: 'Vehicle',
        render: (r) => <b style={{ color: 'var(--p)' }}>{r.vehicle?.number}</b>,
      },
      {
        label: 'Type',
        render: (r) => (
          <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>
            {r.kind.replace(/_/g, ' ')}
          </span>
        ),
      },
      {
        label: 'Odometer',
        render: (r) => (r.odometer ? `${r.odometer.toLocaleString()} km` : '-'),
      },
      {
        label: 'Cost',
        render: (r) => <span style={{ fontWeight: 700 }}>{money(r.amount)}</span>,
      },
      { label: 'Service Centre', render: (r) => r.serviceCentre || '-' },
      {
        label: 'Next Due',
        render: (r) =>
          r.nextServiceDate || r.nextServiceKm
            ? `${dstr(r.nextServiceDate)} ${r.nextServiceKm ? `(${r.nextServiceKm.toLocaleString()} km)` : ''}`
            : '-',
      },
    ]}
    fields={[
      { key: 'vehicle', label: 'Vehicle', required: true, ...vOpt },
      {
        key: 'kind',
        label: 'Maintenance / Repair Type',
        type: 'select',
        required: true,
        options: opt([
          'general_service',
          'oil_change',
          'puncture',
          'tyre_replacement',
          'stepney_usage',
          'stepney_repair',
          'battery_replacement',
          'other_repair',
        ]),
      },
      { key: 'date', label: 'Service Date', type: 'date', required: true },
      { key: 'odometer', label: 'Current Odometer (KM)', type: 'number' },
      { key: 'amount', label: 'Amount Paid (₹)', type: 'number', required: true },
      { key: 'serviceCentre', label: 'Service Centre / Workshop Name' },
      { key: 'billUrl', label: 'Bill / Receipt Copy', type: 'file' },
      { key: 'tyrePosition', label: 'Tyre Position (for puncture/tyre change)' },
      { key: 'tyreCondition', label: 'Tyre Condition' },
      { key: 'reason', label: 'Reason / Incident Details' },
      { key: 'nextServiceDate', label: 'Next Recommended Service Date', type: 'date' },
      { key: 'nextServiceKm', label: 'Next Service KM Threshold', type: 'number' },
      { key: 'description', label: 'Work Description & Notes', type: 'textarea' },
    ]}
  />
);

// ================= 5. FUEL MANAGEMENT =================
export function Fuel() {
  const m = useMgr();

  return (
    <Resource
      title="Fuel & Diesel Logs"
      url="/fuel"
      canAdd
      addLabel="Add Fuel Refill"
      columns={[
        { label: 'Date & Time', render: (r) => tstr(r.at) },
        {
          label: 'Vehicle',
          render: (r) => <b style={{ color: 'var(--p)' }}>{r.vehicle?.number}</b>,
        },
        { label: 'Driver', render: (r) => r.driver?.name || '-' },
        { label: 'Litres', render: (r) => <b>{r.litres} L</b> },
        { label: 'Rate (₹/L)', render: (r) => `₹${r.pricePerLitre}` },
        {
          label: 'Total Cost',
          render: (r) => <span style={{ fontWeight: 700, color: 'var(--g)' }}>{money(r.total)}</span>,
        },
        {
          label: 'Odometer',
          render: (r) => (r.odometer ? `${r.odometer.toLocaleString()} km` : '-'),
        },
        { label: 'Fuel Station', render: (r) => r.station || '-' },
      ]}
      fields={[
        { key: 'vehicle', label: 'Vehicle', required: true, ...vOpt },
        ...(m
          ? [
              { key: 'driver', label: 'Driver', ...dOpt },
              {
                key: 'pricePerLitre',
                label: 'Price per Litre Override (₹) [Leave blank to use official rate]',
                type: 'number',
              },
            ]
          : []),
        { key: 'at', label: 'Date & Time (blank = now)', type: 'datetime' },
        { key: 'litres', label: 'Fuel Quantity (Litres)', type: 'number', required: true },
        { key: 'odometer', label: 'Current Odometer (KM)', type: 'number', required: true },
        { key: 'station', label: 'Fuel Station Name / Location' },
        { key: 'receiptUrl', label: 'Fuel Bill Receipt', type: 'file' },
        { key: 'tankStartPct', label: 'Tank % Before Refill (optional)', type: 'number' },
        { key: 'tankEndPct', label: 'Tank % After Refill (optional)', type: 'number' },
      ]}
    />
  );
}

// ================= 6. EV CHARGING MANAGEMENT =================
export function Charging() {
  const m = useMgr();

  return (
    <Resource
      title="EV Charging Sessions"
      url="/charging"
      canAdd
      addLabel="Log EV Charging"
      columns={[
        { label: 'Date & Time', render: (r) => tstr(r.at) },
        {
          label: 'Vehicle',
          render: (r) => <b style={{ color: 'var(--p)' }}>{r.vehicle?.number}</b>,
        },
        { label: 'Driver', render: (r) => r.driver?.name || '-' },
        {
          label: 'Battery Charge',
          render: (r) => (
            <span style={{ fontWeight: 600, color: 'var(--g)' }}>
              {r.startPct}% → {r.endPct}%
            </span>
          ),
        },
        { label: 'Energy Stored', render: (r) => `${r.energyKwh} kWh` },
        { label: 'Energy from Grid', render: (r) => `${r.gridKwh} kWh` },
        {
          label: 'Total Cost',
          render: (r) => <span style={{ fontWeight: 700, color: 'var(--g)' }}>{money(r.cost)}</span>,
        },
        { label: 'Station', render: (r) => r.station || '-' },
      ]}
      fields={[
        { key: 'vehicle', label: 'Vehicle (Electric/Hybrid)', required: true, ...vOpt },
        ...(m ? [{ key: 'driver', label: 'Driver', ...dOpt }] : []),
        { key: 'at', label: 'Session Date & Time (blank = now)', type: 'datetime' },
        { key: 'startPct', label: 'Initial Battery Percentage (%)', type: 'number', required: true },
        { key: 'endPct', label: 'Final Battery Percentage (%)', type: 'number', required: true },
        { key: 'odometer', label: 'Current Odometer (KM)', type: 'number' },
        { key: 'station', label: 'EV Charging Station' },
        { key: 'receiptUrl', label: 'Charging Invoice / Receipt', type: 'file' },
      ]}
    />
  );
}

// ================= 7. LEAVE & WEEKLY OFF =================
export function Leaves() {
  const m = useMgr();

  const decisionActions = (l, reload) =>
    m &&
    l.status === 'pending' && (
      <>
        <button
          className="btn sm"
          onClick={async () => {
            await api.post(`/leaves/${l._id}/decision`, { status: 'approved' });
            reload();
          }}
        >
          Approve
        </button>
        <button
          className="btn red sm"
          onClick={async () => {
            await api.post(`/leaves/${l._id}/decision`, { status: 'rejected' });
            reload();
          }}
        >
          Reject
        </button>
      </>
    );

  return (
    <Resource
      title="Driver Leaves & Weekly Offs"
      url="/leaves"
      canAdd
      addLabel="Apply Leave / Weekly Off"
      actions={decisionActions}
      columns={[
        { label: 'Driver', render: (l) => <b>{l.driver?.name}</b> },
        {
          label: 'Type',
          render: (l) => (
            <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>
              {l.kind.replace('_', ' ')}
            </span>
          ),
        },
        { label: 'From Date', key: 'fromDate' },
        { label: 'To Date', key: 'toDate' },
        { label: 'Reason', render: (l) => l.reason || '-' },
        {
          label: 'Status',
          render: (l) => <Pill t={l.status} c={sc(l.status)} />,
        },
      ]}
      fields={[
        ...(m ? [{ key: 'driver', label: 'Driver', required: true, ...dOpt }] : []),
        {
          key: 'kind',
          label: 'Type',
          type: 'select',
          required: true,
          options: opt(m ? ['weekly_off', 'planned', 'emergency'] : ['planned', 'emergency']),
        },
        { key: 'fromDate', label: 'Start Date (YYYY-MM-DD)', type: 'date', required: true },
        { key: 'toDate', label: 'End Date (YYYY-MM-DD)', type: 'date', required: true },
        { key: 'reason', label: 'Reason' },
      ]}
    />
  );
}

// ================= 8. ANNOUNCEMENTS =================
export function Announcements() {
  const m = useMgr();

  return (
    <Resource
      title="Fleet Announcements"
      url="/announcements"
      canAdd={m}
      canEdit={m}
      canDelete={m}
      addLabel="New Announcement"
      columns={[
        {
          label: 'Title',
          render: (a) => <b>{a.title}</b>,
        },
        { label: 'Message Content', key: 'body' },
        { label: 'Posted Date', render: (a) => dstr(a.createdAt) },
      ]}
      fields={[
        { key: 'title', label: 'Announcement Title', required: true },
        { key: 'body', label: 'Announcement Message Body', type: 'textarea', required: true },
      ]}
    />
  );
}

// ================= 9. TRIP MANAGEMENT =================
export function Trips() {
  const { user } = useAuth();
  const isDriver = user.role === 'driver';
  // Enforce rule: Only Incharge and Super Admin can create/assign trips. Admin cannot.
  const canAssign = ['incharge', 'super_admin'].includes(user.role);

  const act = async (t, a, reload) => {
    const b = {};
    if (a === 'start') {
      const k = prompt('Enter Starting Odometer (KM):', t.vehicle?.odometer || '');
      if (k === null) return;
      b.startKm = Number(k);
    }
    if (a === 'end') {
      const k = prompt(`Enter Ending Odometer (KM) [Must be ≥ ${t.startKm}]:`, t.startKm || '');
      if (k === null) return;
      b.endKm = Number(k);
      b.remarks = prompt('Any trip remarks / notes (optional):') || undefined;
    }
    if (a === 'cancel' || a === 'reject') {
      const r = prompt('Reason for cancellation/rejection:');
      if (r === null) return;
      b.reason = r;
    }

    try {
      await api.post(`/trips/${t._id}/${a}`, b);
      reload();
    } catch (e) {
      alert(`Trip action failed: ${err(e)}`);
    }
  };

  const fields = isDriver
    ? [
        { key: 'vehicle', label: 'Vehicle', required: true, ...vOpt },
        { key: 'from', label: 'Starting Location', required: true },
        { key: 'to', label: 'Destination', required: true },
        { key: 'guestName', label: 'Guest Name', required: true },
        { key: 'guestMobile', label: 'Guest Mobile Number' },
        { key: 'purpose', label: 'Trip Purpose', required: true },
        { key: 'startKm', label: 'Current Starting KM', type: 'number', required: true },
      ]
    : [
        { key: 'vehicle', label: 'Assigned Vehicle', required: true, ...vOpt },
        { key: 'driver', label: 'Assigned Driver', required: true, ...dOpt },
        { key: 'from', label: 'Pickup / Starting Location', required: true },
        { key: 'to', label: 'Drop / Destination', required: true },
        { key: 'guestName', label: 'Guest / Customer Name', required: true },
        { key: 'guestMobile', label: 'Guest Contact Number' },
        { key: 'scheduledAt', label: 'Trip Date & Time', type: 'datetime', required: true },
        { key: 'purpose', label: 'Trip Purpose', required: true },
        { key: 'instructions', label: 'Special Instructions', type: 'textarea' },
      ];

  return (
    <Resource
      title="Trip Management & Assignments"
      url="/trips"
      canAdd={isDriver || canAssign}
      addLabel={isDriver ? 'Start Instant Trip' : 'Assign Trip to Driver'}
      fields={fields}
      actions={(t, reload) => (
        <div className="row" style={{ gap: 4 }}>
          {isDriver && t.status === 'assigned' && (
            <>
              <button className="btn sm" onClick={() => act(t, 'accept', reload)}>
                Accept
              </button>
              <button className="btn red sm" onClick={() => act(t, 'reject', reload)}>
                Reject
              </button>
            </>
          )}

          {isDriver && t.status === 'accepted' && (
            <button className="btn sm" onClick={() => act(t, 'start', reload)}>
              Start Trip
            </button>
          )}

          {isDriver && t.status === 'ongoing' && (
            <button className="btn sm" onClick={() => act(t, 'end', reload)}>
              End Trip
            </button>
          )}

          {(isDriver || canAssign) && ['assigned', 'accepted', 'ongoing'].includes(t.status) && (
            <button className="btn red sm" onClick={() => act(t, 'cancel', reload)}>
              Cancel
            </button>
          )}
        </div>
      )}
      columns={[
        {
          label: 'Schedule / Date',
          render: (t) => tstr(t.startedAt || t.scheduledAt),
        },
        {
          label: 'Route',
          render: (t) => (
            <div>
              <b style={{ color: 'var(--t)' }}>{t.from}</b>
              <span className="muted"> → </span>
              <b style={{ color: 'var(--p)' }}>{t.to}</b>
            </div>
          ),
        },
        {
          label: 'Vehicle',
          render: (t) => (
            <div>
              <b>{t.vehicle?.number}</b>
              <div className="muted" style={{ fontSize: 11 }}>{t.vehicle?.vehicleModel}</div>
            </div>
          ),
        },
        {
          label: 'Driver',
          render: (t) => t.driver?.name || '-',
        },
        {
          label: 'Guest',
          render: (t) => (
            <div>
              <div>{t.guestName}</div>
              {t.guestMobile && <div className="muted" style={{ fontSize: 11 }}>{t.guestMobile}</div>}
            </div>
          ),
        },
        {
          label: 'Total KM',
          render: (t) =>
            t.totalKm != null ? (
              <span style={{ fontWeight: 700, color: 'var(--g)' }}>
                {t.totalKm} km ({t.startKm}→{t.endKm})
              </span>
            ) : t.startKm != null ? (
              `${t.startKm} km (started)`
            ) : (
              '-'
            ),
        },
        {
          label: 'Status',
          render: (t) => <Pill t={t.status} c={sc(t.status)} />,
        },
      ]}
    />
  );
}
