import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import Icon from './components/Icon.jsx';

// Platform-wide settings from the Super Admin (name, support email, maintenance mode). Public endpoint, no sign-in needed.
const DEFAULT = { platformName: 'TenantOS', supportEmail: '', maintenanceMode: false, maintenanceMessage: '' };
const Ctx = createContext({ ...DEFAULT, blocked: false, reload: () => { } });
export const usePlatform = () => useContext(Ctx);
export const MAINTENANCE_EVENT = 'tos:maintenance';

export function PlatformProvider({ children }) {
  const [info, setInfo] = useState(DEFAULT);
  const [blocked, setBlocked] = useState(false);          // set when the API answers 503 "maintenance" for a signed-in user
  const [msg, setMsg] = useState('');
  const reload = useCallback(() => axios.get((import.meta.env.VITE_API_URL || '') + '/api/platform-info')
    .then((r) => { setInfo({ ...DEFAULT, ...r.data }); if (!r.data.maintenanceMode) setBlocked(false); }).catch(() => { }), []);
  useEffect(() => { reload(); const t = setInterval(reload, 60000); return () => clearInterval(t); }, [reload]);
  useEffect(() => {
    const name = info.platformName || DEFAULT.platformName;
    document.title = `${name} | Smart Workspace Management Platform`;
  }, [info.platformName]);
  useEffect(() => { const h = (e) => { setMsg(e.detail || ''); setBlocked(true); }; window.addEventListener(MAINTENANCE_EVENT, h); return () => window.removeEventListener(MAINTENANCE_EVENT, h); }, []);

  if (blocked) return (
    <Ctx.Provider value={{ ...info, blocked, reload }}>
      <div className="maint-screen" role="alert">
        <div className="maint-card">
          <span className="maint-icon"><Icon name="tool" size={30} /></span>
          <h1>Under maintenance</h1>
          <p>{msg || info.maintenanceMessage || `${info.platformName} is being updated. Please try again shortly.`}</p>
          <div className="maint-actions">
            <button className="btn-primary" onClick={async () => { await reload(); window.location.reload(); }}>Try again</button>
            <button className="btn-ghost" onClick={() => { try { localStorage.removeItem('tos_access'); localStorage.removeItem('tos_refresh'); } catch { } window.location.href = '/login'; }}>Sign out</button>
          </div>
          {info.supportEmail && <p className="maint-sub">Need help? <a href={`mailto:${info.supportEmail}`}>{info.supportEmail}</a></p>}
        </div>
      </div>
    </Ctx.Provider>
  );
  return <Ctx.Provider value={{ ...info, blocked, reload }}>{children}</Ctx.Provider>;
}
