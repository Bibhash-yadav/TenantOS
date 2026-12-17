import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { tokens } from './api';
import { connectSocket, disconnectSocket } from './socket';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokens.access);
  const [unread, setUnread] = useState(0);
  const [lastNotification, setLast] = useState(null);

  const loadMe = useCallback(async () => {
    try { const { data } = await api.get('/auth/me'); setUser(data); return data; }
    catch { tokens.clear(); setUser(null); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (tokens.access) loadMe(); }, [loadMe]);
  useEffect(() => {
    if (!user) return;
    api.get('/notifications').then((r) => setUnread(r.data.unread)).catch(() => {});
    connectSocket(tokens.access, (n) => { setUnread((u) => u + 1); setLast(n); });
    return disconnectSocket;
  }, [user?._id]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    tokens.set(data.accessToken, data.refreshToken); setUser(data.user); return data.user;
  };
  const logout = async () => {
    try { await api.post('/auth/logout', { refreshToken: tokens.refresh }); } catch {}
    tokens.clear(); setUser(null);
  };
  const can = (perm) => !!user && (user.permissions || []).includes(perm);
  const CORE = ['tasks', 'teams'];   // core features are never plan-gated
  const hasModule = (m) => user?.role === 'super_admin' || CORE.includes(m) || (user?.tenant?.plan?.modules || []).includes(m);

  return <Ctx.Provider value={{ user, loading, login, logout, can, hasModule, reload: loadMe, unread, setUnread, lastNotification }}>{children}</Ctx.Provider>;
}
