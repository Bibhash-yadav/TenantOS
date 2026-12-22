import axios from 'axios';

const api = axios.create({ baseURL: (import.meta.env.VITE_API_URL || '') + '/api' });
const store = {
  get access() { return localStorage.getItem('tos_access'); },
  get refresh() { return localStorage.getItem('tos_refresh'); },
  set(a, r) { localStorage.setItem('tos_access', a); localStorage.setItem('tos_refresh', r); },
  clear() { localStorage.removeItem('tos_access'); localStorage.removeItem('tos_refresh'); localStorage.removeItem('tos_user'); },
};
export const tokens = store;

api.interceptors.request.use((cfg) => { if (store.access) cfg.headers.Authorization = `Bearer ${store.access}`; return cfg; });

let refreshing = null;
api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const orig = err.config;
    if (err.response?.status === 401 && !orig._retry && store.refresh && !orig.url.includes('/auth/')) {
      orig._retry = true;
      try {
        refreshing = refreshing || axios.post((import.meta.env.VITE_API_URL || '') + '/api/auth/refresh', { refreshToken: store.refresh }).finally(() => { refreshing = null; });
        const { data } = await refreshing;
        store.set(data.accessToken, data.refreshToken);
        orig.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(orig);
      } catch { store.clear(); window.location.href = '/login'; }
    }
    return Promise.reject(err);
  }
);
export const errMsg = (e) => {
  const d = e?.response?.data;
  if (!e?.response || (e.response.status >= 500 && !d?.message))
    return 'Cannot reach the API server. Make sure MongoDB is running and the backend is started (cd backend && npm run dev), then refresh.';
  if (d?.details?.[0]?.message) return `${d.message}: ${d.details[0].path} ${d.details[0].message}`;
  return d?.message || e.message || 'Something went wrong';
};
export default api;
