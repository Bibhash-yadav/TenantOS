import api from '../api';
// Authenticated download (files are never public URLs)
export async function downloadFile(url, filename) {
  const r = await api.get(url, { responseType: 'blob' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = filename || 'download'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function fetchBlobUrl(url) { const r = await api.get(url, { responseType: 'blob' }); return { url: URL.createObjectURL(r.data), type: r.data.type }; }
export const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
