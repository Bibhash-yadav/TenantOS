import { useEffect, useState } from 'react';
import Icon from './components/Icon.jsx';
import { useT } from './i18n.jsx';

export function registerSW() {
  if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
// Shows an "Install app" button when the browser offers installation (Chrome/Edge/Android).
export function InstallButton() {
  const [ev, setEv] = useState(null); const { t } = useT();
  useEffect(() => { const h = (e) => { e.preventDefault(); setEv(e); }; window.addEventListener('beforeinstallprompt', h); return () => window.removeEventListener('beforeinstallprompt', h); }, []);
  if (!ev) return null;
  return <button className="btn-ghost btn-sm" onClick={async () => { ev.prompt(); await ev.userChoice.catch(() => {}); setEv(null); }}><Icon name="download" size={16} /><span className="hidden md:inline">{t('Install app')}</span></button>;
}
