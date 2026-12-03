import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, err } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Shield, Car, Lock, User, Phone, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

const Shell = ({ title, sub, children }) => {
  const { settings } = useAuth();
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <Car size={32} />
        </div>
        <h2 className="auth-title">{title || settings.appName}</h2>
        <p className="auth-sub">{sub}</p>
        {children}
      </div>
    </div>
  );
};

export function Login() {
  const { login } = useAuth();
  const [id, setId] = useState('name');
  const [pw, setPw] = useState('name123');
  const [e, setE] = useState('');
  const [loading, setLoading] = useState(false);

  const go = async (ev) => {
    ev.preventDefault();
    setE('');
    setLoading(true);
    try {
      await login(id, pw);
    } catch (x) {
      setE(err(x));
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u, p) => {
    setId(u);
    setPw(p);
  };

  return (
    <Shell sub="Sign in to your Fleet Management account">
      <form onSubmit={go}>
        <div>
          <label>Username or Mobile</label>
          <div style={{ position: 'relative' }}>
            <User
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--t-light)',
              }}
            />
            <input
              style={{ paddingLeft: 38 }}
              placeholder="e.g. name or 9888888888"
              value={id}
              onChange={(x) => setId(x.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label>Password</label>
          <div style={{ position: 'relative' }}>
            <Lock
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--t-light)',
              }}
            />
            <input
              type="password"
              style={{ paddingLeft: 38 }}
              placeholder="••••••••"
              value={pw}
              onChange={(x) => setPw(x.target.value)}
              required
            />
          </div>
        </div>

        {e && (
          <div className="err">
            <AlertCircle size={16} />
            <span>{e}</span>
          </div>
        )}

        <button
          className="btn"
          style={{ width: '100%', marginTop: 20, height: 44 }}
          disabled={loading}
        >
          {loading ? 'Authenticating...' : 'Sign In'}
          {!loading && <ArrowRight size={16} />}
        </button>

        {/* Quick development accounts pill bar */}
        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--b-subtle)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--t-light)', textTransform: 'uppercase', marginBottom: 8, textAlign: 'center' }}>
            Quick Test Accounts (Click to fill)
          </div>
          <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn out sm"
              style={{ fontSize: 11, padding: '4px 8px' }}
              onClick={() => quickFill('name', 'name123')}
            >
              Admin (name)
            </button>
            <button
              type="button"
              className="btn out sm"
              style={{ fontSize: 11, padding: '4px 8px' }}
              onClick={() => quickFill('superadmin', 'name123')}
            >
              Super Admin
            </button>
            <button
              type="button"
              className="btn out sm"
              style={{ fontSize: 11, padding: '4px 8px' }}
              onClick={() => quickFill('incharge', 'name123')}
            >
              Incharge
            </button>
            <button
              type="button"
              className="btn out sm"
              style={{ fontSize: 11, padding: '4px 8px' }}
              onClick={() => quickFill('driver', 'name123')}
            >
              Driver
            </button>
          </div>
        </div>
      </form>

      <div style={{ textAlign: 'center', marginTop: 18, fontSize: 13 }}>
        <span className="muted">Don't have an account? </span>
        <Link to="/register" style={{ color: 'var(--p)', fontWeight: 600, textDecoration: 'none' }}>
          Create an account
        </Link>
      </div>
    </Shell>
  );
}

export function Register() {
  const [f, setF] = useState({ fullName: '', username: '', mobile: '', role: 'driver' });
  const [photo, setPhoto] = useState(null);
  const [e, setE] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  const set = (k) => (x) => setF({ ...f, [k]: x.target.value });

  const go = async (ev) => {
    ev.preventDefault();
    setE('');
    setOk('');
    setLoading(true);

    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    if (photo) fd.append('photo', photo);

    try {
      const { data } = await api.post('/auth/register', fd);
      setOk(data.message || 'Registration submitted! Please wait for Super Admin approval.');
      setTimeout(() => nav('/'), 2500);
    } catch (x) {
      setE(err(x));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell title="Create Account" sub="Register for approval by the Super Admin">
      <form onSubmit={go}>
        <div>
          <label>Full Name *</label>
          <input
            placeholder="e.g. Ramesh Sharma"
            value={f.fullName}
            onChange={set('fullName')}
            required
          />
        </div>

        <div>
          <label>Username (3-30 letters/numbers) *</label>
          <input
            placeholder="e.g. ramesh_driver"
            value={f.username}
            onChange={set('username')}
            required
          />
        </div>

        <div>
          <label>Mobile Number (10 digits) *</label>
          <input
            placeholder="9876543210"
            value={f.mobile}
            onChange={set('mobile')}
            maxLength={10}
            required
          />
        </div>

        <div>
          <label>Requested Role *</label>
          <select value={f.role} onChange={set('role')}>
            <option value="driver">Driver</option>
            <option value="incharge">Incharge</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        <div>
          <label>Profile Photo (optional)</label>
          <input
            type="file"
            accept="image/*"
            capture="user"
            onChange={(x) => setPhoto(x.target.files[0])}
          />
        </div>

        {e && (
          <div className="err">
            <AlertCircle size={16} />
            <span>{e}</span>
          </div>
        )}

        {ok && (
          <div className="success-msg">
            <CheckCircle2 size={16} />
            <span>{ok}</span>
          </div>
        )}

        <button
          className="btn"
          style={{ width: '100%', marginTop: 20, height: 44 }}
          disabled={loading}
        >
          {loading ? 'Submitting...' : 'Submit Registration'}
        </button>
      </form>

      <p style={{ textAlign: 'center', marginTop: 18, fontSize: 13 }}>
        <Link to="/" style={{ color: 'var(--p)', fontWeight: 600, textDecoration: 'none' }}>
          Back to Login
        </Link>
      </p>
    </Shell>
  );
}

export function ChangePassword() {
  const { changePassword, logout, user } = useAuth();
  const [c, setC] = useState('');
  const [n1, setN1] = useState('');
  const [n2, setN2] = useState('');
  const [e, setE] = useState('');
  const [loading, setLoading] = useState(false);

  const go = async (ev) => {
    ev.preventDefault();
    setE('');
    if (n1 !== n2) return setE('Passwords do not match');
    if (n1.length < 8) return setE('Password must be at least 8 characters with letters and numbers');

    setLoading(true);
    try {
      await changePassword(c, n1);
    } catch (x) {
      setE(err(x));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell
      title="Set New Password"
      sub={`Welcome ${user?.fullName || ''}. Please update your initial password to secure your account.`}
    >
      <form onSubmit={go}>
        <div>
          <label>Initial / Current Password</label>
          <input
            type="password"
            value={c}
            onChange={(x) => setC(x.target.value)}
            required
          />
        </div>

        <div>
          <label>New Password (min 8 chars with letters & numbers)</label>
          <input
            type="password"
            value={n1}
            onChange={(x) => setN1(x.target.value)}
            required
          />
        </div>

        <div>
          <label>Confirm New Password</label>
          <input
            type="password"
            value={n2}
            onChange={(x) => setN2(x.target.value)}
            required
          />
        </div>

        {e && (
          <div className="err">
            <AlertCircle size={16} />
            <span>{e}</span>
          </div>
        )}

        <button
          className="btn"
          style={{ width: '100%', marginTop: 20, height: 44 }}
          disabled={loading}
        >
          {loading ? 'Updating...' : 'Update Password'}
        </button>

        <button
          type="button"
          className="btn out"
          style={{ width: '100%', marginTop: 10, height: 40 }}
          onClick={logout}
        >
          Sign Out
        </button>
      </form>
    </Shell>
  );
}
