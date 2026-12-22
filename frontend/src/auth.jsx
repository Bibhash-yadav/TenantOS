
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

// Last known profile, so a returning user sees the app immediately instead of waiting for the server
// (a sleeping free-tier backend can take many seconds). It is refreshed in the background and
// removed on sign-out; the server still enforces every permission.
const readCachedUser = () => {
  try {
    if (!tokens.access) return null;
    return JSON.parse(localStorage.getItem('tos_user') || 'null');
  } catch {
    return null;
  }
};

const rememberUser = (value) => {
  try {
    value
      ? localStorage.setItem('tos_user', JSON.stringify(value))
      : localStorage.removeItem('tos_user');
  } catch {}
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readCachedUser);
  const [loading, setLoading] = useState(() => !!tokens.access && !readCachedUser());
  const [unread, setUnread] = useState(0);
  const [lastNotification, setLast] = useState(null);

  // ------------------------------------------------------
  // LOAD AUTHENTICATED USER
  // ------------------------------------------------------

  const loadMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');

      setUser(data);
      rememberUser(data);
      return data;
    } catch (error) {
      if (error?.response?.data?.maintenance) {
        // Preserve session state during maintenance mode.
        setUser(null);
      } else if (!error?.response) {
        // Server unreachable or still waking up: keep the saved session instead of signing the user out.
      } else {
        tokens.clear();
        setUser(null);
      }

      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // ------------------------------------------------------
  // INITIALIZE AUTHENTICATION
  // ------------------------------------------------------

  useEffect(() => {
    if (tokens.access) {
      loadMe();
    } else {
      setLoading(false);
    }
  }, [loadMe]);

  // ------------------------------------------------------
  // NOTIFICATIONS AND SOCKET CONNECTION
  // ------------------------------------------------------

  useEffect(() => {
    if (!user) return;

    api.get('/notifications')
      .then((response) => {
        setUnread(response.data.unread ?? 0);
      })
      .catch(() => {});

    connectSocket(tokens.access, (notification) => {
      setUnread((count) => count + 1);
      setLast(notification);
    });

    return disconnectSocket;
  }, [user?._id]);

  // ------------------------------------------------------
  // LOGIN
  // Supports multiple companies under one email account.
  // ------------------------------------------------------

  const login = async (email, password, tenantCode) => {
    const { data } = await api.post('/auth/login', {
      email,
      password,
      ...(tenantCode ? { tenantCode } : {})
    });

    // Return company selection data when multiple
    // company accounts are available.
    if (data.chooseCompany || data.needCompanyCode) {
      return data;
    }

    tokens.set(data.accessToken, data.refreshToken);

    setUser(data.user);
    rememberUser(data.user);
    setLoading(false);

    return data.user;
  };

  // ------------------------------------------------------
  // LOGOUT
  // ------------------------------------------------------

  const logout = async () => {
    try {
      await api.post('/auth/logout', {
        refreshToken: tokens.refresh
      });
    } catch {}

    disconnectSocket();
    tokens.clear();
    rememberUser(null);

    setUser(null);
    setUnread(0);
    setLast(null);
    setLoading(false);
  };

  // ------------------------------------------------------
  // PERMISSION CHECK
  // ------------------------------------------------------

  const can = (permission) =>
    !!user &&
    (user.permissions || []).includes(permission);

  // ------------------------------------------------------
  // SUBSCRIPTION MODULE ACCESS
  // Core modules are never plan-gated.
  // ------------------------------------------------------

  const CORE = ['tasks', 'teams'];

  const hasModule = (module) =>
    user?.role === 'super_admin' ||
    CORE.includes(module) ||
    (user?.tenant?.plan?.modules || []).includes(module);

  // ------------------------------------------------------
  // AUTH CONTEXT
  // ------------------------------------------------------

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
