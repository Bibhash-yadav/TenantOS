
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback
} from 'react';

import api, { tokens } from './api';
import { connectSocket, disconnectSocket } from './socket';
import LoadingScreen from './components/LoadingScreen';

const Ctx = createContext(null);

export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokens.access);
  const [unread, setUnread] = useState(0);
  const [lastNotification, setLast] = useState(null);

  // Load authenticated user
  const loadMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data);
      return data;
    } catch {
      tokens.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialize authentication
  useEffect(() => {
    if (tokens.access) {
      loadMe();
    }
  }, [loadMe]);

  // Notifications and Socket connection
  useEffect(() => {
    if (!user) return;

    api.get('/notifications')
      .then((r) => setUnread(r.data.unread))
      .catch(() => {});

    connectSocket(tokens.access, (n) => {
      setUnread((u) => u + 1);
      setLast(n);
    });

    return disconnectSocket;
  }, [user?._id]);

  // Login
  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', {
      email,
      password
    });

    tokens.set(data.accessToken, data.refreshToken);
    setUser(data.user);

    return data.user;
  };

  // Logout
  const logout = async () => {
    try {
      await api.post('/auth/logout', {
        refreshToken: tokens.refresh
      });
    } catch {}

    tokens.clear();
    setUser(null);
  };

  // Permissions
  const can = (perm) =>
    !!user && (user.permissions || []).includes(perm);

  // Core modules are never plan-gated
  const CORE = ['tasks', 'teams'];

  const hasModule = (m) =>
    user?.role === 'super_admin' ||
    CORE.includes(m) ||
    (user?.tenant?.plan?.modules || []).includes(m);

  return (
    <Ctx.Provider
      value={{
        user,
        loading,
        login,
        logout,
        can,
        hasModule,
        reload: loadMe,
        unread,
        setUnread,
        lastNotification
      }}
    >
      {loading ? <LoadingScreen /> : children}
    </Ctx.Provider>
  );
}
