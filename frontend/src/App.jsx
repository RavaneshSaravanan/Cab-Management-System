import React, { useState, useEffect } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, Link } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { api } from './api.js';
import { Login, Register, ChangePassword } from './pages/Auth.jsx';
import * as M from './pages/Modules.jsx';
import * as I from './pages/Insights.jsx';
import AuthImg from './components/AuthImg.jsx';
import {
  LayoutDashboard,
  Compass,
  MapPin,
  Activity,
  Clock,
  Calendar,
  Users,
  Car,
  FileText,
  FileCheck,
  Fuel,
  Zap,
  Wrench,
  DollarSign,
  Award,
  FileSpreadsheet,
  AlertTriangle,
  Radio,
  Bell,
  ShieldCheck,
  Settings as SettingsIcon,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

const ALL = ['driver', 'incharge', 'admin', 'super_admin'];
const MG = M.MGR;
const SA = ['super_admin'];

const NAV_ITEMS = [
  { section: 'Overview' },
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, comp: I.Dashboard, roles: ALL },
  { path: '/tracking', label: 'Live Tracking', icon: MapPin, comp: () => <I.Tracking />, roles: MG },
  { path: '/availability', label: 'Availability', icon: Activity, comp: () => <I.Tracking availability />, roles: MG },

  { section: 'Operations' },
  { path: '/trips', label: 'Trips', icon: Compass, comp: M.Trips, roles: ALL },
  { path: '/attendance', label: 'Attendance', icon: Clock, comp: I.Attendance, roles: ALL },
  { path: '/leaves', label: 'Leave & Offs', icon: Calendar, comp: M.Leaves, roles: ALL },

  { section: 'Fleet & Personnel' },
  { path: '/vehicles', label: 'Vehicles', icon: Car, comp: M.Vehicles, roles: ALL },
  { path: '/drivers', label: 'Drivers', icon: Users, comp: M.Drivers, roles: MG },
  { path: '/vehicle-docs', label: 'Vehicle Docs', icon: FileText, comp: M.VehicleDocs, roles: MG },
  { path: '/driver-docs', label: 'Driver Docs', icon: FileCheck, comp: M.DriverDocs, roles: ALL },

  { section: 'Energy & Repairs' },
  { path: '/fuel', label: 'Fuel Records', icon: Fuel, comp: M.Fuel, roles: ALL },
  { path: '/charging', label: 'EV Charging', icon: Zap, comp: M.Charging, roles: ALL },
  { path: '/maintenance', label: 'Maintenance', icon: Wrench, comp: M.Maintenance, roles: MG },
  { path: '/expenses', label: 'Expenses', icon: DollarSign, comp: I.Expenses, roles: MG },

  { section: 'Reports & Feed' },
  { path: '/leaderboard', label: 'Leaderboard', icon: Award, comp: I.Leaderboard, roles: ALL },
  { path: '/reports', label: 'Reports', icon: FileSpreadsheet, comp: I.Reports, roles: MG },
  { path: '/alerts', label: 'Alerts', icon: AlertTriangle, comp: I.Alerts, roles: ALL },
  { path: '/announcements', label: 'Announcements', icon: Radio, comp: M.Announcements, roles: ALL },
  { path: '/notifications', label: 'Notifications', icon: Bell, comp: I.Notifications, roles: ALL },

  { section: 'Administration' },
  { path: '/users', label: 'Users & Approvals', icon: ShieldCheck, comp: I.Users, roles: SA },
  { path: '/settings', label: 'Settings', icon: SettingsIcon, comp: I.Settings, roles: SA },
];

export default function App() {
  const { user, loading, logout, settings } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();

  useEffect(() => {
    if (user) {
      api
        .get('/notifications')
        .then(({ data }) => setUnreadCount(data.unread || 0))
        .catch(() => {});
    }
  }, [user, location.pathname]);

  if (loading) {
    return (
      <div className="auth-page">
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              width: 50,
              height: 50,
              border: '4px solid var(--p-border)',
              borderTopColor: 'var(--p)',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto 16px',
            }}
          />
          <h3 style={{ color: 'var(--p)', margin: 0 }}>Starting Fleet System...</h3>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  if (user.mustChangePassword) {
    return <ChangePassword />;
  }

  const allowedItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
  const activeItem = NAV_ITEMS.find((item) => item.path === location.pathname);
  const currentTitle = activeItem ? activeItem.label : 'Fleet Manager';

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <aside className={`app-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <Car size={22} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="sidebar-brand">{settings.appName || 'Fleet Manager'}</div>
            <div style={{ fontSize: 11, color: 'var(--t-muted)' }}>
              {settings.companyName || 'Enterprise Edition'}
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {allowedItems.map((item, idx) => {
            if (item.section) {
              return (
                <div key={idx} className="sidebar-section-title">
                  {item.section}
                </div>
              );
            }
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.path === '/notifications' && unreadCount > 0 && (
                  <span
                    style={{
                      marginLeft: 'auto',
                      background: 'var(--p)',
                      color: '#FFFFFF',
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 10,
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-snippet">
            <AuthImg src={user.photoUrl} size={34} round fallbackText={user.fullName} />
            <div className="user-info">
              <div className="user-name">{user.fullName}</div>
              <div className="user-role-badge">{user.role.replace('_', ' ')}</div>
            </div>
          </div>
          <button
            className="icon-btn"
            title="Log Out"
            onClick={(e) => {
              e.preventDefault();
              logout();
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main App Content Area */}
      <div className="app-main">
        {/* Top Navbar */}
        <header className="app-navbar">
          <div className="navbar-left">
            <button
              className="icon-btn"
              style={{ display: 'none' }}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <h1 className="navbar-title">{currentTitle}</h1>
          </div>

          <div className="navbar-right">
            {/* Quick role badge */}
            <span
              className="pill"
              style={{
                textTransform: 'capitalize',
                background: 'var(--p-light)',
                color: 'var(--p)',
                fontWeight: 700,
              }}
            >
              {user.role.replace('_', ' ')}
            </span>

            {/* Notification Bell */}
            <Link to="/notifications" style={{ textDecoration: 'none' }}>
              <div className="icon-btn" title="Notifications">
                <Bell size={18} />
                {unreadCount > 0 && <span className="icon-badge">{unreadCount}</span>}
              </div>
            </Link>

            {/* Quick Logout button in Navbar */}
            <button
              className="btn out sm"
              style={{ gap: 6 }}
              onClick={() => logout()}
            >
              <LogOut size={13} />
              <span>Log out</span>
            </button>
          </div>
        </header>

        {/* Page View Routes */}
        <main className="page-content">
          <Routes>
            {allowedItems
              .filter((item) => item.comp)
              .map((item) => (
                <Route key={item.path} path={item.path} element={<item.comp />} />
              ))}
            <Route
              path="/vehicle/:id"
              element={MG.includes(user.role) ? <I.VehicleActivity /> : <Navigate to="/" />}
            />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
