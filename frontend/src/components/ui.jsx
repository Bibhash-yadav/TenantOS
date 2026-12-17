
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Icon, { IconTile } from './Icon.jsx';
import { useT } from '../i18n.jsx';

/* =========================================================
   TOAST SYSTEM
========================================================= */

const ToastCtx = createContext(() => {});

export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const timers = useRef(new Map());

  const push = useCallback((message, type = 'ok') => {
    const id = `${Date.now()}-${Math.random()}`;

    setItems(current => [
      ...current.slice(-3),
      { id, message, type }
    ]);

    const timer = setTimeout(() => {
      setItems(current => current.filter(item => item.id !== id));
      timers.current.delete(id);
    }, 4500);

    timers.current.set(id, timer);
  }, []);

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current.clear();
    };
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}

      <div
        className="pointer-events-none fixed inset-x-3 top-3 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:top-5"
        role="status"
        aria-live="polite"
      >
        {items.map(item => (
          <div
            key={item.id}
            style={{ animation: 'toastIn .3s ease both' }}
            className={`
              pointer-events-auto flex w-full max-w-sm items-start gap-3
              rounded-2xl border border-white/30 px-4 py-3.5
              text-sm font-semibold text-white
              shadow-[0_16px_45px_rgba(15,23,42,.18)]
              backdrop-blur-2xl sm:w-auto
              ${item.type === 'err'
                ? 'bg-gradient-to-r from-rose-600 to-red-600'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600'}
            `}
          >
            <span className="mt-0.5 shrink-0">
              <Icon
                name={item.type === 'err' ? 'alert' : 'check-circle'}
                size={19}
              />
            </span>

            <span className="min-w-0 break-words">
              {item.message}
            </span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* =========================================================
   MODAL SYSTEM
========================================================= */

const modalStack = [];

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const id = Symbol('modal');
    modalStack.push(id);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = event => {
      if (
        event.key === 'Escape' &&
        modalStack[modalStack.length - 1] === id
      ) {
        closeRef.current?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    const focusTimer = requestAnimationFrame(() => {
      ref.current?.focus();
    });

    return () => {
      cancelAnimationFrame(focusTimer);

      const index = modalStack.indexOf(id);
      if (index !== -1) modalStack.splice(index, 1);

      document.body.style.overflow =
        modalStack.length > 0 ? 'hidden' : previousOverflow;

      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`
          modal glass-strong outline-none
          ${wide ? 'modal-wide' : ''}
        `}
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="modal-head">
          <div className="flex min-w-0 items-center gap-3">
            <span className="stat-icon tint-indigo !h-10 !w-10 !rounded-xl">
              <Icon name="layers" size={19} />
            </span>

            <div className="min-w-0">
              <h2 className="truncate">{title}</h2>
              <p className="mt-0.5 text-xs font-medium text-slate-400">
                TenantOS Workspace
              </p>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <Icon name="x" size={19} />
          </button>
        </div>

        <div className="modal-content">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* =========================================================
   CONFIRMATION SYSTEM
========================================================= */

const ConfirmCtx = createContext(async () => false);

export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }) {
  const [st, setSt] = useState(null);
  const [val, setVal] = useState('');

  const confirm = useCallback((opts = {}) => {
    return new Promise(resolve => {
      setVal('');
      setSt({ opts, resolve });
    });
  }, []);

  const close = useCallback(result => {
    setSt(current => {
      if (current) current.resolve(result);
      return null;
    });
  }, []);

  const options = st?.opts || {};

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}

      {st && (
        <Modal
          title={options.title || 'Are you sure?'}
          onClose={() => close(false)}
        >
          <div className="flex items-start gap-4">
            <span
              className={`
                stat-icon shrink-0
                ${options.danger ? 'tint-rose' : 'tint-indigo'}
              `}
            >
              <Icon
                name={options.danger ? 'alert' : 'info'}
                size={22}
              />
            </span>

            <div className="min-w-0 flex-1 pt-1 text-sm leading-relaxed text-slate-600">
              {options.message}
            </div>
          </div>

          {options.input && (
            <div className="mt-5">
              <Field label={options.input.label || 'Reason'}>
                <textarea
                  className="input"
                  rows={3}
                  autoFocus
                  placeholder="Enter your reason..."
                  value={val}
                  onChange={event => setVal(event.target.value)}
                />
              </Field>
            </div>
          )}

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => close(false)}
            >
              Cancel
            </button>

            <button
              type="button"
              className={options.danger ? 'btn-danger' : 'btn-primary'}
              disabled={options.input?.required && !val.trim()}
              onClick={() => close(options.input ? val.trim() : true)}
            >
              {options.confirmText || 'Confirm'}
            </button>
          </div>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  );
}

/* =========================================================
   PAGE LAYOUT
========================================================= */

export const Page = ({ title, subtitle, actions, children }) => {
  const { t } = useT();

  return (
    <div className="page-enter min-w-0 space-y-6">
      <div className="page-head">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {t(title)}
          </h1>

          {subtitle && (
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="page-actions">
            {actions}
          </div>
        )}
      </div>

      {children}
    </div>
  );
};

/* =========================================================
   STATUS BADGES
========================================================= */

const colors = {
  active: 'green',
  paid: 'green',
  approved: 'green',
  done: 'green',
  present: 'green',
  completed: 'green',
  cleared: 'green',
  resolved: 'green',
  hired: 'green',

  open: 'blue',
  in_progress: 'blue',
  on_leave: 'blue',
  interview: 'blue',
  medium: 'blue',
  screening: 'blue',

  pending: 'amber',
  pending_approval: 'amber',
  draft: 'amber',
  late: 'amber',
  half_day: 'amber',
  review: 'amber',
  high: 'amber',

  low: 'slate',
  todo: 'slate',
  cancelled: 'slate',
  inactive: 'slate',
  applied: 'slate',

  rejected: 'red',
  suspended: 'red',
  absent: 'red',
  failed: 'red',
  resigned: 'red',
  urgent: 'red',

  offered: 'violet'
};

export const Badge = ({ value, label }) => {
  const color = colors[value] || 'slate';

  return (
    <span className={`badge badge-${color}`}>
      <span className="badge-dot" />
      {String(label ?? value ?? '').replace(/_/g, ' ')}
    </span>
  );
};

/* =========================================================
   STAT CARDS
========================================================= */

const statTones = {
  indigo: 'indigo',
  green: 'green',
  emerald: 'green',
  amber: 'orange',
  rose: 'red',
  red: 'red',
  blue: 'blue',
  sky: 'teal',
  violet: 'purple',
  slate: 'gray'
};

const statGradients = {
  indigo: 'stat-gradient-indigo',
  green: 'stat-gradient-green',
  emerald: 'stat-gradient-green',
  amber: 'stat-gradient-amber',
  rose: 'stat-gradient-rose',
  red: 'stat-gradient-rose',
  blue: 'stat-gradient-blue',
  sky: 'stat-gradient-blue',
  violet: 'stat-gradient-violet',
  slate: 'stat-gradient-slate'
};

export const Stat = ({
  label,
  value,
  sub,
  icon = 'chart',
  tint = 'indigo',
  to
}) => {
  const body = (
    <div
      className={`
        card card-hover stat-card group relative
        overflow-hidden
        ${statGradients[tint] || statGradients.indigo}
        ${to ? 'cursor-pointer' : ''}
      `}
    >
      <div className="stat-decoration stat-decoration-one" />
      <div className="stat-decoration stat-decoration-two" />

      <div className="relative z-10 flex min-w-0 items-center gap-4">
        <div className="stat-icon-wrap shrink-0 transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-105">
          <IconTile
            name={icon}
            size={46}
            tone={statTones[tint] || 'indigo'}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="stat-label mb-1">
            {label}
          </div>

          <div className="stat-value text-2xl font-extrabold leading-tight tracking-tight text-slate-900">
            {value ?? '—'}
          </div>

          {sub && (
            <div className="mt-1 truncate text-xs font-medium text-slate-400">
              {sub}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return to ? (
    <Link to={to} className="block h-full min-w-0">
      {body}
    </Link>
  ) : body;
};

/* =========================================================
   LOADING COMPONENTS
========================================================= */

export const Skeleton = ({
  className = 'h-4 w-full',
  lines = 1
}) => (
  lines > 1 ? (
    <div className="space-y-2">
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          className={`skeleton ${className}`}
        />
      ))}
    </div>
  ) : (
    <div className={`skeleton ${className}`} />
  )
);

export const Spinner = ({ label }) => (
  <div className="flex items-center justify-center gap-3 py-10 text-sm font-medium text-slate-500">
    <span className="spinner" />
    {label}
  </div>
);

/* =========================================================
   EMPTY STATE
========================================================= */

export const EmptyState = ({
  icon = 'inbox',
  title = 'Nothing here yet',
  hint,
  action
}) => (
  <div className="empty-state flex flex-col items-center gap-3 px-4 py-12 text-center">
    <span className="empty-state-icon stat-icon tint-slate">
      <Icon name={icon} size={25} />
    </span>

    <div className="font-bold text-slate-700">
      {title}
    </div>

    {hint && (
      <div className="max-w-sm text-sm leading-relaxed text-slate-400">
        {hint}
      </div>
    )}

    {action && (
      <div className="mt-2">
        {action}
      </div>
    )}
  </div>
);

/* =========================================================
   RESPONSIVE TABLE
========================================================= */

const colCls = column => [
  column.hideBelow === 'xl' ? 'col-md-hide' : '',
  column.mobile === false ? 'col-sm-hide' : '',
  column.nowrap ? 'nowrap' : ''
].filter(Boolean).join(' ') || undefined;

export const Table = ({
  columns,
  rows,
  empty = 'No records',
  emptyHint,
  emptyIcon,
  onRowClick,
  loading
}) => (
  <div className="card table-wrap overflow-hidden p-0">
    <div className="table-scroll">
      <table className="rtable">
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th
                key={index}
                className={colCls(column)}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {loading || rows == null ? (
            [0, 1, 2, 3].map(index => (
              <tr key={index}>
                {columns.map((column, cellIndex) => (
                  <td
                    key={cellIndex}
                    data-label={column.label}
                    className={colCls(column)}
                  >
                    <Skeleton className="h-4 w-24" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length ? (
            rows.map((row, index) => (
              <tr
                key={row._id || index}
                className={onRowClick ? 'clickable' : ''}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={() => onRowClick?.(row)}
                onKeyDown={event => {
                  if (
                    onRowClick &&
                    (event.key === 'Enter' || event.key === ' ')
                  ) {
                    event.preventDefault();
                    onRowClick(row);
                  }
                }}
              >
                {columns.map((column, cellIndex) => (
                  <td
                    key={cellIndex}
                    data-label={column.label}
                    className={colCls(column)}
                  >
                    {column.render
                      ? column.render(row)
                      : column.key?.split('.').reduce(
                          (object, key) => object?.[key],
                          row
                        ) ?? '—'}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr className="empty-row">
              <td colSpan={columns.length} data-label="">
                <EmptyState
                  icon={emptyIcon}
                  title={empty}
                  hint={emptyHint}
                />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
);

/* =========================================================
   FORM FIELD
========================================================= */

export const Field = ({ label, children, hint }) => {
  const { t } = useT();

  return (
    <label className="form-field block min-w-0 text-sm">
      <span className="mb-1.5 block font-semibold text-slate-600">
        {t(label)}
      </span>

      {children}

      {hint && (
        <span className="mt-1.5 block text-xs leading-relaxed text-slate-400">
          {hint}
        </span>
      )}
    </label>
  );
};

/* =========================================================
   TABS
========================================================= */

export const Tabs = ({ tabs, value, onChange }) => (
  <div className="tabs glass" role="tablist">
    {tabs.map(tab => (
      <button
        key={tab.key}
        type="button"
        role="tab"
        aria-selected={value === tab.key}
        className={`tab ${value === tab.key ? 'active' : ''}`}
        onClick={() => onChange(tab.key)}
      >
        {tab.icon && (
          <Icon name={tab.icon} size={16} />
        )}

        <span>{tab.label}</span>

        {tab.count != null && (
          <span className="count">
            {tab.count}
          </span>
        )}
      </button>
    ))}
  </div>
);

/* =========================================================
   PROGRESS BAR
========================================================= */

export const ProgressBar = ({
  value = 0,
  done
}) => {
  const percentage = Math.max(0, Math.min(100, Number(value) || 0));

  return (
    <div
      className={`progress ${done ? 'done' : ''}`}
      role="progressbar"
      aria-valuenow={percentage}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${percentage}%` }} />
    </div>
  );
};

/* =========================================================
   AVATAR
========================================================= */

export const Avatar = ({
  name = '?',
  size = 36
}) => (
  <span
    className="avatar"
    style={{
      width: size,
      height: size,
      fontSize: size * 0.4
    }}
  >
    {String(name).trim().charAt(0).toUpperCase() || '?'}
  </span>
);

/* =========================================================
   DATE & NUMBER HELPERS
========================================================= */

export const fmtDate = date => (
  date
    ? new Date(date).toLocaleDateString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '—'
);

export const fmtDateTime = date => (
  date
    ? new Date(date).toLocaleString(undefined, {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—'
);

export const fmtTime = date => (
  date
    ? new Date(date).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '—'
);

export const money = number => (
  number == null
    ? '—'
    : Number(number).toLocaleString(undefined, {
        maximumFractionDigits: 2
      })
);

export const toInputDate = date => (
  date
    ? new Date(date).toISOString().slice(0, 10)
    : ''
);
