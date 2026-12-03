import axios from 'axios';

export const API = import.meta.env.VITE_API_URL || '';
export const api = axios.create({ baseURL: `${API}/api` });

export const tokens = {
  get: (k) => localStorage.getItem(k),
  set: (a, r) => {
    localStorage.setItem('at', a);
    localStorage.setItem('rt', r);
  },
  clear: () => {
    localStorage.removeItem('at');
    localStorage.removeItem('rt');
  },
};

let onLogout = () => {};
export const setOnLogout = (f) => {
  onLogout = f;
};

api.interceptors.request.use((c) => {
  const a = tokens.get('at');
  if (a) c.headers.Authorization = `Bearer ${a}`;
  return c;
});

let refreshing = null;
api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const o = e.config;
    if (e.response?.status === 401 && !o._r && !o.url.startsWith('/auth/')) {
      o._r = true;
      try {
        refreshing =
          refreshing ||
          axios
            .post(`${API}/api/auth/refresh`, { refreshToken: tokens.get('rt') })
            .then(({ data }) => tokens.set(data.accessToken, data.refreshToken));
        await refreshing;
        refreshing = null;
        return api(o);
      } catch {
        refreshing = null;
        tokens.clear();
        onLogout();
      }
    }
    return Promise.reject(e);
  }
);

export const err = (e) =>
  e.response?.data?.message || e.message || 'An unexpected error occurred';

export const download = async (path, params, name) => {
  const r = await api.get(path, { params, responseType: 'blob' });
  const u = URL.createObjectURL(r.data);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  URL.revokeObjectURL(u);
};

export const money = (n) =>
  n == null || isNaN(n) ? '₹0' : '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const dstr = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '-');
export const tstr = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '-');
export const timeOnly = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-');

// Service methods for convenient usage
export const apiService = {
  // Auth
  login: (identifier, password) => api.post('/auth/login', { identifier, password }),
  register: (formData) => api.post('/auth/register', formData),
  logout: (refreshToken) => api.post('/auth/logout', { refreshToken }),
  getMe: () => api.get('/auth/me'),
  changePassword: (currentPassword, newPassword) => api.post('/auth/change-password', { currentPassword, newPassword }),

  // Dashboard
  getDashboard: (params) => api.get('/dashboard', { params }),
  getDriverDashboard: () => api.get('/dashboard/driver'),

  // Vehicles
  getVehicles: (params) => api.get('/vehicles', { params }),
  getVehicle: (id) => api.get(`/vehicles/${id}`),
  createVehicle: (data) => api.post('/vehicles', data),
  updateVehicle: (id, data) => api.put(`/vehicles/${id}`, data),
  deleteVehicle: (id) => api.delete(`/vehicles/${id}`),
  getVehicleActivity: (id, params) => api.get(`/vehicles/${id}/activity`, { params }),

  // Drivers
  getDrivers: (params) => api.get('/drivers', { params }),
  getDriver: (id) => api.get(`/drivers/${id}`),
  getMyDriver: () => api.get('/drivers/me'),
  getCandidates: () => api.get('/drivers/candidates'),
  createDriver: (data) => api.post('/drivers', data),
  updateDriver: (id, data) => api.put(`/drivers/${id}`, data),
  deleteDriver: (id) => api.delete(`/drivers/${id}`),
  renewLicence: (id, data) => api.post(`/drivers/${id}/renew-licence`, data),

  // Trips
  getTrips: (params) => api.get('/trips', { params }),
  createTrip: (data) => api.post('/trips', data),
  acceptTrip: (id) => api.post(`/trips/${id}/accept`),
  rejectTrip: (id, reason) => api.post(`/trips/${id}/reject`, { reason }),
  startTrip: (id, data) => api.post(`/trips/${id}/start`, data),
  endTrip: (id, data) => api.post(`/trips/${id}/end`, data),
  cancelTrip: (id, reason) => api.post(`/trips/${id}/cancel`, { reason }),

  // Attendance
  getAttendance: (params) => api.get('/attendance', { params }),
  checkIn: (data) => api.post('/attendance/checkin', data),
  checkOut: () => api.post('/attendance/checkout'),
  recordAttendance: (data) => api.post('/attendance', data),

  // Leaves
  getLeaves: (params) => api.get('/leaves', { params }),
  createLeave: (data) => api.post('/leaves', data),
  decideLeave: (id, status) => api.post(`/leaves/${id}/decision`, { status }),

  // Live Tracking
  getTracking: (params) => api.get('/tracking', { params }),
  getRoute: (driverId, params) => api.get(`/tracking/${driverId}/route`, { params }),
  sendLocation: (coords) => api.post('/locations', coords),

  // Fuel & Charging
  getFuel: (params) => api.get('/fuel', { params }),
  createFuel: (data) => api.post('/fuel', data),
  getFuelSummary: (params) => api.get('/fuel/summary', { params }),
  getCharging: (params) => api.get('/charging', { params }),
  createCharging: (data) => api.post('/charging', data),
  getChargingSummary: (params) => api.get('/charging/summary', { params }),
  getExpenses: (params) => api.get('/expenses', { params }),

  // Maintenance
  getMaintenance: (params) => api.get('/maintenance', { params }),
  createMaintenance: (data) => api.post('/maintenance', data),
  deleteMaintenance: (id) => api.delete(`/maintenance/${id}`),

  // Documents & Alerts
  getDocuments: (params) => api.get('/documents', { params }),
  createDocument: (data) => api.post('/documents', data),
  renewDocument: (id, data) => api.post(`/documents/${id}/renew`, data),
  deleteDocument: (id) => api.delete(`/documents/${id}`),
  getAlerts: () => api.get('/alerts'),
  getMyAlerts: () => api.get('/alerts/me'),

  // Leaderboard
  getLeaderboard: (params) => api.get('/leaderboard', { params }),
  getLeaderboardMonths: () => api.get('/leaderboard/months'),

  // Announcements & Notifications
  getAnnouncements: (params) => api.get('/announcements', { params }),
  createAnnouncement: (data) => api.post('/announcements', data),
  deleteAnnouncement: (id) => api.delete(`/announcements/${id}`),
  getNotifications: () => api.get('/notifications'),
  markNotificationsRead: () => api.post('/notifications/read-all'),

  // Users & Settings
  getUsers: (params) => api.get('/users', { params }),
  approveUser: (id) => api.post(`/users/${id}/approve`),
  rejectUser: (id) => api.post(`/users/${id}/reject`),
  resetUserPassword: (id) => api.post(`/users/${id}/reset-password`),
  toggleUserActive: (id, active) => api.patch(`/users/${id}/active`, { active }),
  getSettings: () => api.get('/settings/public'),
  updateSettings: (data) => api.put('/settings', data),
  getPrices: () => api.get('/prices'),
  setPrice: (data) => api.post('/prices', data),

  // File Upload
  uploadFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post('/files', fd);
  },
};
