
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
    <div className="page-enter min-w-0 max-w-full space-y-6">
      <div className="page-head min-w-0">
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
          <div className="page-actions min-w-0 max-w-full">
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
        min-w-0 overflow-hidden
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

          <div className="stat-value break-words text-2xl font-extrabold leading-tight tracking-tight text-slate-900">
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
   TABLE ACTION MENU
========================================================= */

export function TableActions({
  items = [],
  label = 'Actions',
  align = 'right',
  disabled = false
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = event => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const availableItems = Array.isArray(items) ? items : [];
  const hasItems = availableItems.some(item => !item.hidden);

  return (
    <div
      ref={rootRef}
      className="relative inline-flex justify-end"
      onClick={event => event.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled || !hasItems}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label} menu`}
        onClick={() => setOpen(value => !value)}
        className="
          inline-flex h-9 items-center justify-center gap-2
          rounded-xl border border-slate-200 bg-white px-3
          text-xs font-bold text-slate-700 shadow-sm
          transition-all duration-200
          hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700
          hover:shadow-md
          focus:outline-none focus:ring-4 focus:ring-indigo-100
          disabled:cursor-not-allowed disabled:opacity-40
        "
      >
        <Icon name="more-horizontal" size={18} />
        <span>{label}</span>
        <Icon
          name="chevron-down"
          size={13}
          className={open ? 'rotate-180 transition-transform' : 'transition-transform'}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`${label} menu`}
          className={`
            absolute top-full z-[80] mt-2 min-w-[205px]
            overflow-hidden rounded-2xl border border-slate-200/80
            bg-white p-1.5
            shadow-[0_18px_50px_rgba(15,23,42,.16)]
            ring-1 ring-black/[0.03]
            ${align === 'left' ? 'left-0' : 'right-0'}
          `}
          style={{ animation: 'tenantActionMenuIn .16s ease-out both' }}
        >
          {availableItems.filter(item => !item.hidden).map((item, index) => {
            if (item.divider) {
              return (
                <div
                  key={item.key || `divider-${index}`}
                  role="separator"
                  className="my-1.5 border-t border-slate-100"
                />
              );
            }

            return (
              <button
                key={item.key || `${item.label}-${index}`}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                className={`
                  group flex w-full items-center gap-3 rounded-xl
                  px-3 py-2.5 text-left text-[13px] font-semibold
                  transition-colors duration-150
                  disabled:cursor-not-allowed disabled:opacity-40
                  ${item.danger
                    ? 'text-rose-600 hover:bg-rose-50'
                    : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'}
                `}
              >
                {item.icon && (
                  <span
                    className={`
                      flex h-8 w-8 shrink-0 items-center justify-center
                      rounded-lg transition-colors
                      ${item.danger
                        ? 'bg-rose-50 text-rose-500 group-hover:bg-rose-100'
                        : 'bg-slate-100 text-slate-500 group-hover:bg-indigo-100 group-hover:text-indigo-600'}
                    `}
                  >
                    <Icon name={item.icon} size={16} />
                  </span>
                )}

                <span className="min-w-0 flex-1 truncate">
                  {item.label}
                </span>

                {item.shortcut && (
                  <span className="text-[10px] font-medium text-slate-400">
                    {item.shortcut}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   RESPONSIVE TABLE HELPERS
========================================================= */

const isActionColumn = column =>
  column?.actions === true ||
  column?.key === 'actions' ||
  column?.key === 'action' ||
  column?.sticky === 'right';

const colCls = column => [
  column.hideBelow === 'xl' && !isActionColumn(column) ? 'col-md-hide' : '',
  column.mobile === false && !isActionColumn(column) ? 'col-sm-hide' : '',
  column.nowrap ? 'nowrap' : '',
  isActionColumn(column) ? 'tenant-table-actions-cell' : ''
].filter(Boolean).join(' ') || undefined;

const getCellValue = (row, column) => {
  if (typeof column.render === 'function') {
    return column.render(row);
  }

  if (!column.key) return '—';

  return column.key
    .split('.')
    .reduce((object, key) => object?.[key], row) ?? '—';
};

const getMobileColumns = columns => (
  columns.filter(column =>
    !isActionColumn(column) &&
    column.mobile !== false
  )
);

const getActionColumn = columns => (
  columns.find(isActionColumn)
);

/* =========================================================
   MOBILE TABLE CARD
========================================================= */

function MobileTableCard({
  row,
  columns,
  actionColumn,
  onRowClick,
  index
}) {
  const visibleColumns = getMobileColumns(columns);
  const primaryColumn = visibleColumns[0];
  const detailColumns = visibleColumns.slice(1);

  const primaryValue = primaryColumn
    ? getCellValue(row, primaryColumn)
    : null;

  const actions = actionColumn
    ? getCellValue(row, actionColumn)
    : null;

  const handleKeyDown = event => {
    if (
      onRowClick &&
      (event.key === 'Enter' || event.key === ' ')
    ) {
      if (
        event.target !== event.currentTarget &&
        event.target.closest?.(
          'button, a, input, select, textarea, [role="button"]'
        )
      ) {
        return;
      }

      event.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <article
      className={`
        group min-w-0 overflow-visible rounded-2xl
        border border-slate-200/80 bg-white
        p-4 shadow-[0_3px_14px_rgba(15,23,42,.035)]
        transition-all duration-200
        ${onRowClick
          ? 'cursor-pointer active:scale-[.99] hover:border-indigo-200 hover:shadow-[0_8px_24px_rgba(79,70,229,.08)]'
          : ''}
      `}
      onClick={() => onRowClick?.(row)}
      onKeyDown={handleKeyDown}
      role={onRowClick ? 'button' : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      aria-label={onRowClick ? 'Open record' : undefined}
      style={{ animation: `toastIn .2s ease ${Math.min(index, 5) * 35}ms both` }}
    >
      {/* Card heading */}
      {primaryColumn && (
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[.12em] text-slate-400">
              {primaryColumn.label}
            </div>

            <div className="min-w-0 break-words text-sm font-extrabold leading-snug text-slate-800">
              {primaryValue}
            </div>
          </div>

          {actionColumn && (
            <div
              className="relative z-10 ml-2 flex max-w-[48%] shrink-0 items-center justify-end"
              onClick={event => event.stopPropagation()}
            >
              {actions}
            </div>
          )}
        </div>
      )}

      {/* Detail fields */}
      {detailColumns.length > 0 && (
        <div className="mt-4 grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-3">
          {detailColumns.map((column, columnIndex) => (
            <div
              key={column.key || column.label || columnIndex}
              className={`
                min-w-0
                ${column.mobileFull ? 'col-span-2' : ''}
              `}
            >
              <div className="mb-1 truncate text-[10px] font-bold uppercase tracking-[.1em] text-slate-400">
                {column.label}
              </div>

              <div className="min-w-0 break-words text-xs font-semibold leading-relaxed text-slate-700">
                {getCellValue(row, column)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Actions-only fallback when there is no primary column */}
      {!primaryColumn && actionColumn && (
        <div
          className="flex justify-end"
          onClick={event => event.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </article>
  );
}

/* =========================================================
   RESPONSIVE TABLE
   Desktop:
   - Full table layout.
   - Horizontal scrolling stays inside the table container.
   - Sticky Actions column.

   Mobile:
   - Converts each row into a clean card.
   - First visible column becomes the card heading.
   - Other columns become detail fields.
   - Actions remain available on every card.
========================================================= */

export const Table = ({
  columns = [],
  rows,
  empty = 'No records',
  emptyHint,
  emptyIcon,
  onRowClick,
  loading
}) => {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];

  const actionColumn = getActionColumn(safeColumns);
  const mobileColumns = getMobileColumns(safeColumns);

  const tableMinWidth = Math.max(
    720,
    safeColumns.reduce(
      (total, column) =>
        total + (
          isActionColumn(column)
            ? Math.max(Number(column.minWidth) || 0, 180)
            : (Number(column.minWidth) || 140)
        ),
      0
    )
  );

  const isLoading = loading || rows == null;

  return (
    <div className="card table-wrap min-w-0 max-w-full overflow-hidden p-0">
      {/* ================================================
          MOBILE CARD VIEW
      ================================================ */}
      <div className="space-y-3 p-3 sm:p-4 md:hidden">
        {isLoading ? (
          Array.from({ length: 4 }, (_, index) => (
            <div
              key={`mobile-loading-${index}`}
              className="rounded-2xl border border-slate-200/80 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-2.5 w-20" />
                  <Skeleton className="h-4 w-36 max-w-full" />
                </div>
                <Skeleton className="h-9 w-16" />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-100 pt-3">
                <div className="space-y-2">
                  <Skeleton className="h-2.5 w-16" />
                  <Skeleton className="h-3.5 w-24" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-2.5 w-16" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
              </div>
            </div>
          ))
        ) : safeRows.length ? (
          safeRows.map((row, index) => (
            <MobileTableCard
              key={row?._id || row?.id || index}
              row={row}
              columns={safeColumns}
              actionColumn={actionColumn}
              onRowClick={onRowClick}
              index={index}
            />
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60">
            <EmptyState
              icon={emptyIcon}
              title={empty}
              hint={emptyHint}
            />
          </div>
        )}
      </div>

      {/* ================================================
          TABLET / DESKTOP TABLE VIEW
      ================================================ */}
      <div
        className="hidden w-full min-w-0 max-w-full overflow-x-auto md:block"
        role="region"
        aria-label="Data table"
        tabIndex={0}
      >
        <table
          className="rtable w-full"
          style={{ minWidth: `${tableMinWidth}px` }}
        >
          <thead>
            <tr>
              {safeColumns.map((column, index) => {
                const action = isActionColumn(column);

                return (
                  <th
                    key={column.key || column.label || index}
                    className={colCls(column)}
                    scope="col"
                    style={{
                      ...(column.width ? { width: column.width } : {}),
                      ...(column.minWidth
                        ? { minWidth: column.minWidth }
                        : {}),
                      ...(action
                        ? {
                            position: 'sticky',
                            right: 0,
                            zIndex: 3,
                            width: Math.max(Number(column.minWidth) || 0, 180),
                            minWidth: Math.max(Number(column.minWidth) || 0, 180),
                            whiteSpace: 'nowrap',
                            background: 'var(--table-head-bg, #f8fafc)',
                            boxShadow: '-8px 0 14px rgba(15, 23, 42, 0.04)'
                          }
                        : {})
                    }}
                  >
                    {column.label}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              [0, 1, 2, 3].map(index => (
                <tr key={`loading-${index}`}>
                  {safeColumns.map((column, cellIndex) => (
                    <td
                      key={column.key || cellIndex}
                      data-label={column.label}
                      className={colCls(column)}
                    >
                      <Skeleton className="h-4 w-24" />
                    </td>
                  ))}
                </tr>
              ))
            ) : safeRows.length ? (
              safeRows.map((row, index) => (
                <tr
                  key={row?._id || row?.id || index}
                  className={onRowClick ? 'clickable' : ''}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={() => onRowClick?.(row)}
                  onKeyDown={event => {
                    if (
                      onRowClick &&
                      (event.key === 'Enter' || event.key === ' ')
                    ) {
                      if (
                        event.target !== event.currentTarget &&
                        event.target.closest?.(
                          'button, a, input, select, textarea, [role="button"]'
                        )
                      ) {
                        return;
                      }

                      event.preventDefault();
                      onRowClick(row);
                    }
                  }}
                >
                  {safeColumns.map((column, cellIndex) => {
                    const action = isActionColumn(column);

                    return (
                      <td
                        key={`${column.key || column.label || 'cell'}-${cellIndex}`}
                        data-label={column.label}
                        className={colCls(column)}
                        onClick={
                          action
                            ? event => event.stopPropagation()
                            : undefined
                        }
                        style={
                          action
                            ? {
                                position: 'sticky',
                                right: 0,
                                zIndex: 2,
                                width: Math.max(Number(column.minWidth) || 0, 180),
                                minWidth: Math.max(Number(column.minWidth) || 0, 180),
                                whiteSpace: 'nowrap',
                                background: 'var(--table-cell-bg, #fff)',
                                boxShadow: '-8px 0 14px rgba(15, 23, 42, 0.035)'
                              }
                            : undefined
                        }
                      >
                        {action ? (
                          <div
                            className="
                              tenant-table-actions-inner
                              flex min-h-10 w-max min-w-full
                              flex-nowrap items-center justify-end gap-2
                              whitespace-nowrap
                            "
                          >
                            {getCellValue(row, column)}
                          </div>
                        ) : (
                          getCellValue(row, column)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr className="empty-row">
                <td colSpan={safeColumns.length || 1} data-label="">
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
};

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
  <div className="tabs glass min-w-0 max-w-full" role="tablist">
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

// Indian rupee amount with lakh/crore grouping, e.g. ₹2,39,999 (platform plans and payments are in INR)
export const rupee = number => (
  number == null
    ? '—'
    : `₹${Number(number).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
);

export const toInputDate = date => (
  date
    ? new Date(date).toISOString().slice(0, 10)
    : ''
);
