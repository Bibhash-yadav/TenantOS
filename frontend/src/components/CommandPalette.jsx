import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Icon, { IconTile } from './Icon.jsx';

// Ctrl/Cmd + K quick navigation across everything in the user's sidebar.
export default function CommandPalette({ sections, open, onClose }) {
  const nav = useNavigate(); const [q, setQ] = useState(''); const [idx, setIdx] = useState(0); const input = useRef(null);
  const items = useMemo(() => sections.flatMap((s) => s.items.map((i) => ({ ...i, group: s.title || 'General' }))), [sections]);
  const shown = useMemo(() => items.filter((i) => !q || `${i.label} ${i.group}`.toLowerCase().includes(q.toLowerCase())).slice(0, 9), [items, q]);
  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);
  useEffect(() => { setIdx(0); }, [q]);
  if (!open) return null;
  const go = (it) => { if (it) { nav(it.to); onClose(); } };
  const key = (e) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') go(shown[idx]);
  };
  return createPortal(
    <div className="modal-backdrop palette-backdrop" onMouseDown={onClose}>
      <div className="palette glass-strong" role="dialog" aria-modal="true" aria-label="Quick navigation" onMouseDown={(e) => e.stopPropagation()} onKeyDown={key}>
        <div className="palette-input"><Icon name="search" size={18} /><input ref={input} placeholder="Jump to a page…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search pages" /><kbd>Esc</kbd></div>
        <ul className="palette-list" role="listbox">
          {shown.length === 0 && <li className="p-4 text-center text-sm text-slate-400">No matching pages</li>}
          {shown.map((it, i) => (
            <li key={it.to} role="option" aria-selected={i === idx}><button className={`palette-item ${i === idx ? 'active' : ''}`} onMouseEnter={() => setIdx(i)} onClick={() => go(it)}>
              <IconTile name={it.icon} size={26} /><span className="flex-1 text-left">{it.label}</span><span className="text-xs text-slate-400">{it.group}</span></button></li>
          ))}
        </ul>
      </div>
    </div>, document.body);
}
