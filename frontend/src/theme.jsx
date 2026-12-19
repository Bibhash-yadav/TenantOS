import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Icon from './components/Icon.jsx';

// Light / dark theme. Saved per browser; first visit follows the operating system. index.html applies it before first paint (no flash).
const KEY = 'tos_theme';
const Ctx = createContext({ theme: 'light', toggle: () => {}, setTheme: () => {} });
export const useTheme = () => useContext(Ctx);
const initial = () => {
  try { const s = localStorage.getItem(KEY); if (s === 'light' || s === 'dark') return s; } catch {}
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};
export function ThemeProvider({ children }) {
  const [theme, setT] = useState(initial);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#f5f5f7');
  }, [theme]);
  const setTheme = useCallback((t) => { setT(t); try { localStorage.setItem(KEY, t); } catch {} }, []);
  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);
  return <Ctx.Provider value={{ theme, toggle, setTheme }}>{children}</Ctx.Provider>;
}
export function ThemeToggle({ className = '' }) {
  const { theme, toggle } = useTheme(); const dark = theme === 'dark';
  return <button type="button" className={`icon-btn theme-toggle ${className}`} onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-pressed={dark} title={dark ? 'Light mode' : 'Dark mode'}><Icon name={dark ? 'sun' : 'moon'} size={19} /></button>;
}
