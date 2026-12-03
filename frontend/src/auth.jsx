import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, tokens, setOnLogout } from './api.js';
const Ctx = createContext(null); export const useAuth = () => useContext(Ctx);
const applyTheme = (s) => { const r = document.documentElement.style; if (s.primaryColor) r.setProperty('--p', s.primaryColor); if (s.secondaryColor) r.setProperty('--s', s.secondaryColor); if (s.textColor) r.setProperty('--t', s.textColor); document.title = s.appName || 'Fleet Manager'; };
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); const [settings, setSettings] = useState({ appName: 'Fleet Manager', shifts: [], docNames: [], vehicleTypes: [] }); const [loading, setLoading] = useState(true);
  useEffect(() => {
    setOnLogout(() => setUser(null));
    (async () => {
      try { const { data } = await api.get('/settings/public'); setSettings(data); applyTheme(data); } catch {}
      try { if (tokens.get('at')) setUser((await api.get('/auth/me')).data.user); } catch { tokens.clear(); }
      setLoading(false);
    })();
  }, []);
  const login = async (identifier, password) => { const { data } = await api.post('/auth/login', { identifier, password }); tokens.set(data.accessToken, data.refreshToken); setUser(data.user); };
  const changePassword = async (currentPassword, newPassword) => { const { data } = await api.post('/auth/change-password', { currentPassword, newPassword }); tokens.set(data.accessToken, data.refreshToken); setUser(data.user); };
  const logout = async () => { try { await api.post('/auth/logout', { refreshToken: tokens.get('rt') }); } catch {} tokens.clear(); setUser(null); };
  const saveSettings = (s) => { setSettings(s); applyTheme(s); };
  return <Ctx.Provider value={{ user, settings, saveSettings, loading, login, logout, changePassword }}>{children}</Ctx.Provider>;
}
