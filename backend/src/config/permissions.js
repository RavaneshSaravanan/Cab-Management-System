// Central RBAC map. Super Admin can do everything listed for any role.
const ROLES = ['driver', 'incharge', 'admin', 'super_admin'];
const MGR = ['incharge', 'admin', 'super_admin'];
const P = {
  'users.manage': ['super_admin'], 'settings.manage': ['super_admin'],
  'drivers.manage': MGR, 'vehicles.manage': MGR, 'maintenance.manage': MGR, 'announce.manage': MGR,
  'trips.create': ['incharge', 'super_admin'],   // Admin can NOT create/assign trips
  'trips.monitor': MGR, 'reports.view': MGR, 'tracking.view': MGR, 'leaderboard.view': [...MGR, 'driver'],
};
const can = (role, perm) => (P[perm] || []).includes(role);
module.exports = { ROLES, PERMISSIONS: P, can };
