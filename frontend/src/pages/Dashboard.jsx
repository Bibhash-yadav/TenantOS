
import { Suspense, lazy, useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  CartesianGrid,
} from 'recharts';

import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Page,
  Stat,
  Badge,
  ProgressBar,
  Skeleton,
  EmptyState,
  fmtDate,
  fmtTime,
  useToast,
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { roleLabel } from '../lib/policy.js';
const SuperDashboard = lazy(() => import('./superadmin/SuperAdmin.jsx').then((m) => ({ default: m.SuperDashboard })));

/* =========================================================
   CONSTANTS
========================================================= */

const COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
  '#8b5cf6',
];

const SL = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'Review',
  done: 'Done',
};

const STATUS_COLORS = [
  '#94a3b8',
  '#38bdf8',
  '#f59e0b',
  '#10b981',
];

const overdue = (t) =>
  t.dueDate &&
  t.status !== 'done' &&
  new Date(t.dueDate) < new Date(new Date().toDateString());

const count = (rows, status) =>
  (rows || []).filter((t) => t.status === status).length;

/* =========================================================
   PREMIUM DESIGN HELPERS
========================================================= */

function Panel({ children, className = '' }) {
  return (
    <div
      className={`group min-w-0 rounded-[26px] border border-white/80 bg-white/75 shadow-[0_8px_35px_rgba(15,23,42,0.045)] backdrop-blur-2xl transition-all duration-300 hover:border-indigo-100 hover:shadow-[0_14px_42px_rgba(79,70,229,0.075)] ${className}`}
    >
      {children}
    </div>
  );
}

function SectionHeading({ title, subtitle, action, to }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
          {title}
        </h2>

        {subtitle && (
          <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>

      {action && to && (
        <Link
          to={to}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2 text-xs font-bold text-indigo-600 transition hover:border-indigo-200 hover:bg-indigo-100/80 active:scale-95"
        >
          {action}
          <Icon name="arrow-up-right" size={14} />
        </Link>
      )}
    </div>
  );
}

function IconBox({ icon, tint = 'indigo', size = 20 }) {
  const styles = {
    indigo: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    rose: 'bg-rose-50 text-rose-600 ring-rose-100',
    sky: 'bg-sky-50 text-sky-600 ring-sky-100',
    violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  };

  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset ${
        styles[tint] || styles.indigo
      }`}
    >
      <Icon name={icon} size={size} />
    </div>
  );
}

function TaskList({ title, rows, to, empty, subtitle }) {
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100/80 px-5 py-4">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          <p className="mt-1 text-xs text-slate-400">
            {subtitle || 'Your latest task updates'}
          </p>
        </div>

        <Link
          to={to}
          className="shrink-0 rounded-xl p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
          aria-label="View all tasks"
        >
          <Icon name="arrow-up-right" size={18} />
        </Link>
      </div>

      <div className="px-5">
        {rows == null ? (
          <div className="space-y-4 py-5">
            <Skeleton lines={4} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon="check-square" title={empty} compact />
        ) : (
          rows.slice(0, 5).map((task) => (
            <Link
              key={task._id}
              to={to}
              className="group flex min-w-0 items-center justify-between gap-3 border-b border-slate-100/80 py-3.5 last:border-0"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-100">
                  <Icon name="clipboard-list" size={18} />
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-700 transition group-hover:text-indigo-600">
                    {task.title}
                  </p>

                  <p className="mt-1 truncate text-xs text-slate-400">
                    {task.assignee?.name || 'Unassigned'}
                    {task.dueDate && ` · Due ${fmtDate(task.dueDate)}`}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {overdue(task) && (
                  <span className="badge badge-red">Overdue</span>
                )}
                <Badge value={task.status} />
              </div>
            </Link>
          ))
        )}
      </div>
    </Panel>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-xl">
      <p className="mb-1 text-xs font-semibold text-slate-400">
        {label}
      </p>
      <p className="text-sm font-bold text-indigo-600">
        {payload[0].value} tasks
      </p>
    </div>
  );
}

function ChartHeader({ icon, title, subtitle, tint = 'indigo' }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
      </div>
      <IconBox icon={icon} tint={tint} size={19} />
    </div>
  );
}

/* =========================================================
   DASHBOARD
========================================================= */

export default function Dashboard() {
  const { user, can, hasModule } = useAuth();
  const toast = useToast();

  const role = user.role;
  const lead = can('tasks.assign');
  const tasksOn = hasModule('tasks');

  const [today, setToday] = useState(null);
  const [balances, setBalances] = useState([]);
  const [ann, setAnn] = useState([]);
  const [rep, setRep] = useState(null);

  const [mine, setMine] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [tracking, setTracking] = useState(null);

  const [projects, setProjects] = useState(null);
  const [teams, setTeams] = useState(null);
  const [sub, setSub] = useState(null);
  const [progress, setProgress] = useState(null);

  /* =====================================================
     LOAD DASHBOARD DATA
  ===================================================== */

  const load = useCallback(() => {
    const silent = () => {};

    if (hasModule('attendance')) {
      api.get('/attendance/today')
        .then((r) => setToday(r.data))
        .catch(silent);
    }

    if (hasModule('leave')) {
      api.get('/leave/balances')
        .then((r) => setBalances(r.data))
        .catch(silent);
    }

    api.get('/announcements')
      .then((r) => setAnn((r.data || []).slice(0, 3)))
      .catch(silent);

    if (can('reports.view') && hasModule('reports')) {
      api.get('/reports/company')
        .then((r) => setRep(r.data))
        .catch(silent);
    }

    if (tasksOn) {
      if (role !== 'company_admin') {
        api.get('/tasks', { params: { view: 'mine' } })
          .then((r) => setMine(r.data))
          .catch(() => setMine([]));
      }

      if (lead && role !== 'company_admin') {
        api.get('/tasks', { params: { view: 'incoming' } })
          .then((r) => setIncoming(r.data))
          .catch(() => setIncoming([]));
      }

      if (lead) {
        api.get('/tasks', { params: { view: 'tracking' } })
          .then((r) => setTracking(r.data))
          .catch(() => setTracking([]));

        api.get('/tasks/team-progress')
          .then((r) => setProgress(r.data))
          .catch(() => setProgress([]));
      }
    }

    api.get('/teams')
      .then((r) => setTeams(r.data.data))
      .catch(() => setTeams([]));

    api.get('/projects')
      .then((r) => setProjects(r.data))
      .catch(() => setProjects([]));

    if (role === 'company_admin') {
      api.get('/subscription')
        .then((r) => setSub(r.data))
        .catch(silent);
    }
  }, [role, lead, tasksOn, can, hasModule]);

  useEffect(() => {
    if (role !== 'super_admin') {
      load();
    }
  }, [role, load]);

  if (role === 'super_admin') {
    return <Suspense fallback={null}><SuperDashboard /></Suspense>;
  }

  /* =====================================================
     ACTIONS & CALCULATIONS
  ===================================================== */

  const punch = async (kind) => {
    try {
      await api.post(`/attendance/${kind}`);
      toast(kind === 'check-in' ? 'Checked in' : 'Checked out');
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const openMine = (mine || []).filter(
    (task) => task.status !== 'done'
  );

  const trackData = Object.keys(SL).map((key) => ({
    name: SL[key],
    count: count(tracking, key),
  }));

  const lateCount = (tracking || []).filter(overdue).length;

  const completed = tracking ? count(tracking, 'done') : 0;
  const totalTracked = tracking?.length || 0;

  const paidBalances = balances.filter(
    (b) => b.leaveType?.paid
  );

  const firstName = user.name?.split(' ')[0] || 'there';

  const subtitle = {
    company_admin: 'Create, assign and track work across your company.',
    hr: 'Distribute incoming tasks and manage teams.',
    team_leader: 'Assign work to your team and watch progress.',
    employee: 'Your tasks, team and day at a glance.',
  }[role] || `Signed in as ${roleLabel(role)}`;

  /* =====================================================
     PAGE
  ===================================================== */

  return (
    <Page
      title={`Welcome back, ${firstName} 🙏`}
      subtitle={subtitle}
    >

      {/* =================================================
          HERO SECTION
      ================================================= */}

      <section className="relative isolate overflow-hidden rounded-[30px] border border-indigo-400/20 bg-gradient-to-br from-[#10172f] via-[#20245a] to-[#4338a8] p-5 text-white shadow-[0_20px_60px_rgba(49,46,129,0.22)] sm:p-7 lg:p-9">

        <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-indigo-400/20 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-36 left-1/3 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" />

        <div className="pointer-events-none absolute right-1/3 top-1/2 h-48 w-48 -translate-y-1/2 rounded-full bg-violet-400/10 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">

          <div className="min-w-0 flex-1">

            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-indigo-100 shadow-inner backdrop-blur-xl">

              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>

              Workspace active
            </div>

            <h2 className="max-w-2xl text-2xl font-bold leading-tight tracking-tight sm:text-3xl lg:text-[38px]">
              Make today

              <span className="block bg-gradient-to-r from-indigo-200 via-white to-sky-200 bg-clip-text text-transparent">
                productive.
              </span>
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-7 text-indigo-100/75 sm:text-base">
              Everything you need to manage projects, collaborate
              with your team, track tasks and keep your organization
              moving forward.
            </p>

            <div className="mt-6 flex flex-wrap gap-2.5">

              {tasksOn && (
                <Link
                  to="/tasks"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-indigo-950 shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-indigo-50 active:scale-95"
                >
                  <Icon name="clipboard-list" size={17} />
                  View tasks
                </Link>
              )}

              <Link
                to="/projects"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xl transition hover:bg-white/20 active:scale-95"
              >
                <Icon name="folder-kanban" size={17} />
                Projects
              </Link>

              <Link
                to="/profile"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xl transition hover:bg-white/20 active:scale-95"
              >
                <Icon name="user-round" size={17} />
                My profile
              </Link>

            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-3 lg:w-[290px] lg:shrink-0">

            <div className="rounded-3xl border border-white/10 bg-white/[0.09] p-4 shadow-inner backdrop-blur-2xl sm:p-5">
              <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-indigo-200">
                <Icon name="briefcase-business" size={21} />
              </div>

              <p className="text-xs font-medium text-indigo-200/75">
                Your role
              </p>

              <p className="mt-1 truncate text-sm font-bold text-white">
                {roleLabel(role)}
              </p>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.09] p-4 shadow-inner backdrop-blur-2xl sm:p-5">
              <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-indigo-200">
                <Icon name="fingerprint" size={21} />
              </div>

              <p className="text-xs font-medium text-indigo-200/75">
                Employee ID
              </p>

              <p className="mt-1 truncate text-sm font-bold text-white">
                {user.employeeId || '—'}
              </p>
            </div>

            <div className="col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-3 backdrop-blur-xl">

              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <Icon name="shield-check" size={18} />
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">
                    Your workspace
                  </p>

                  <p className="mt-0.5 text-[11px] text-indigo-200/70">
                    Secure organization access
                  </p>
                </div>
              </div>

              <Icon
                name="check-circle-2"
                size={19}
                className="shrink-0 text-emerald-300"
              />
            </div>

          </div>
        </div>
      </section>

      {/* =================================================
          SECURITY NOTICE
      ================================================= */}

      {user.mustChangePassword && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 shadow-sm backdrop-blur-xl">

          <IconBox icon="shield-alert" tint="amber" />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-amber-900">
              Update your temporary password
            </p>

            <p className="mt-1 text-xs text-amber-700">
              For your account security, please change your temporary password.
            </p>
          </div>

          <Link
            to="/profile"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-amber-800 underline underline-offset-4"
          >
            Change password
            <Icon name="arrow-up-right" size={13} />
          </Link>
        </div>
      )}

      {/* =================================================
          SUBSCRIPTION NOTICES
      ================================================= */}

      {role === 'company_admin' && sub?.pendingRequest && (
        <Link
          to="/subscription"
          className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 shadow-sm transition hover:bg-amber-100/80"
        >
          <IconBox icon="clock" tint="amber" />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-amber-900">
              {sub.pendingRequest.planName} plan awaiting approval
            </p>

            <p className="mt-1 text-xs text-amber-700">
              Your current plan stays active until payment is verified.
            </p>
          </div>

          <Icon name="chevron-right" size={19} className="shrink-0 text-amber-700" />
        </Link>
      )}

      {role === 'company_admin' &&
        sub?.lastRequest?.status === 'rejected' &&
        !sub.pendingRequest && (
          <Link
            to="/subscription"
            className="flex items-center gap-3 rounded-2xl border border-rose-200/80 bg-rose-50/80 p-4 shadow-sm transition hover:bg-rose-100/80"
          >
            <IconBox icon="alert-circle" tint="rose" />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-rose-900">
                Payment request rejected
              </p>

              <p className="mt-1 text-xs text-rose-700">
                {sub.lastRequest.rejectionReason}
              </p>
            </div>

            <Icon name="chevron-right" size={19} className="shrink-0 text-rose-700" />
          </Link>
        )}

      {/* =================================================
          TASK OVERVIEW
      ================================================= */}

      {tasksOn && (lead || role === 'employee') && (
        <section>

          <SectionHeading
            title="Work overview"
            subtitle="A quick look at your task activity"
            action="Open workspace"
            to="/tasks"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

            {role === 'employee' ? (
              <>
                <Stat
                  label="To do"
                  value={mine ? count(mine, 'todo') : '…'}
                  icon="list-todo"
                  tint="slate"
                  to="/tasks"
                />

                <Stat
                  label="In progress"
                  value={mine ? count(mine, 'in_progress') : '…'}
                  icon="activity"
                  tint="sky"
                  to="/tasks"
                />

                <Stat
                  label="Under review"
                  value={mine ? count(mine, 'review') : '…'}
                  icon="eye"
                  tint="amber"
                  to="/tasks"
                />

                <Stat
                  label="Completed"
                  value={mine ? count(mine, 'done') : '…'}
                  icon="check-circle"
                  tint="emerald"
                  to="/tasks"
                />
              </>
            ) : (
              <>
                {role !== 'company_admin' && (
                  <Stat
                    label={role === 'hr' ? 'Incoming tasks' : 'Received tasks'}
                    value={incoming ? incoming.length : '…'}
                    icon="inbox"
                    tint="indigo"
                    to="/tasks"
                  />
                )}

                <Stat
                  label="Tracked tasks"
                  value={tracking ? tracking.length : '…'}
                  icon="target"
                  tint="sky"
                  to="/tasks"
                />

                <Stat
                  label="Awaiting review"
                  value={tracking ? count(tracking, 'review') : '…'}
                  icon="eye"
                  tint="amber"
                  to="/tasks"
                />

                <Stat
                  label="Overdue"
                  value={tracking ? lateCount : '…'}
                  icon="alert"
                  tint="rose"
                  to="/tasks"
                />

                {role === 'company_admin' && (
                  <Stat
                    label="Completed"
                    value={tracking ? completed : '…'}
                    icon="check-circle"
                    tint="emerald"
                    to="/tasks"
                  />
                )}
              </>
            )}
          </div>
        </section>
      )}

      {/* =================================================
          DAILY OPERATIONS
      ================================================= */}

      <section>

        <SectionHeading
          title="Daily operations"
          subtitle="Your attendance, leave and employee information"
        />

        <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">

          {/* ATTENDANCE */}

          {hasModule('attendance') && (
            <Panel className="p-5">

              <div className="mb-5 flex items-center justify-between gap-3">

                <div className="flex min-w-0 items-center gap-3">
                  <IconBox icon="calendar-check" tint="emerald" size={21} />

                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-800">
                      Attendance
                    </h3>

                    <p className="mt-1 text-xs text-slate-400">
                      Today's activity
                    </p>
                  </div>
                </div>

                {today && <Badge value={today.status} />}
              </div>

              <div className="grid grid-cols-2 gap-3">

                <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
                    <Icon name="log-in" size={14} />
                    Check in
                  </div>

                  <p className="text-lg font-bold tracking-tight text-slate-800">
                    {fmtTime(today?.checkIn)}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
                  <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
                    <Icon name="log-out" size={14} />
                    Check out
                  </div>

                  <p className="text-lg font-bold tracking-tight text-slate-800">
                    {fmtTime(today?.checkOut)}
                  </p>
                </div>

              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">

                <button
                  type="button"
                  className="btn-primary flex min-h-11 items-center justify-center gap-2"
                  disabled={!!today}
                  onClick={() => punch('check-in')}
                >
                  <Icon name="log-in" size={15} />
                  Check in
                </button>

                <button
                  type="button"
                  className="btn-ghost flex min-h-11 items-center justify-center gap-2"
                  disabled={!today || !!today?.checkOut}
                  onClick={() => punch('check-out')}
                >
                  <Icon name="log-out" size={15} />
                  Check out
                </button>

              </div>
            </Panel>
          )}

          {/* LEAVE BALANCE */}

          {hasModule('leave') && (
            <Panel className="p-5">

              <div className="mb-5 flex items-center gap-3">
                <IconBox icon="calendar-days" tint="amber" size={21} />

                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-800">
                    Leave balance
                  </h3>

                  <p className="mt-1 text-xs text-slate-400">
                    Available paid leave
                  </p>
                </div>
              </div>

              <div className="space-y-4">

                {paidBalances.length ? (
                  paidBalances.map((b) => {
                    const remaining = b.allocated - b.used;

                    const percentage = b.allocated
                      ? Math.max(
                          0,
                          Math.min(100, (remaining / b.allocated) * 100)
                        )
                      : 0;

                    return (
                      <div key={b._id}>

                        <div className="mb-2 flex items-center justify-between gap-2">

                          <span className="truncate text-sm font-semibold text-slate-600">
                            {b.leaveType.name}
                          </span>

                          <span className="shrink-0 text-sm font-bold text-slate-800">
                            {remaining} / {b.allocated}
                          </span>

                        </div>

                        <ProgressBar value={percentage} />

                      </div>
                    );
                  })
                ) : (
                  <p className="py-5 text-center text-sm text-slate-400">
                    No paid leave balances available.
                  </p>
                )}

              </div>

              <Link
                to="/leave"
                className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-amber-100 bg-amber-50/70 px-4 py-2.5 text-sm font-bold text-amber-700 transition hover:bg-amber-100/80"
              >
                <Icon name="calendar-plus" size={16} />
                Apply for leave
                <Icon name="arrow-up-right" size={14} />
              </Link>

            </Panel>
          )}

          {/* PROFILE */}

          <Panel className="p-5">

            <div className="mb-5 flex items-center gap-3">
              <IconBox icon="user-round" tint="indigo" size={21} />

              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-800">
                  Employee profile
                </h3>

                <p className="mt-1 text-xs text-slate-400">
                  Your workspace information
                </p>
              </div>
            </div>

            <div className="space-y-3.5 text-sm">

              <div className="flex items-start justify-between gap-3">
                <span className="text-slate-400">Employee ID</span>

                <b className="max-w-[60%] break-words text-right text-slate-700">
                  {user.employeeId || '—'}
                </b>
              </div>

              <div className="flex items-start justify-between gap-3">
                <span className="text-slate-400">Designation</span>

                <b className="max-w-[60%] break-words text-right text-slate-700">
                  {user.designation?.name || roleLabel(role)}
                </b>
              </div>

              <div className="flex items-start justify-between gap-3">
                <span className="text-slate-400">Department</span>

                <b className="max-w-[60%] break-words text-right text-slate-700">
                  {user.department?.name || 'No department'}
                </b>
              </div>

              <div className="border-t border-slate-100 pt-3">

                {role === 'employee' ? (
                  <>
                    <p className="text-xs font-medium text-slate-400">
                      My teams
                    </p>

                    {(user.teams?.length
                      ? user.teams
                      : user.team
                        ? [user.team]
                        : []
                    ).length ? (
                      <div className="mt-2 space-y-2">
                        {(user.teams?.length
                          ? user.teams
                          : [user.team]
                        ).map((team) => (
                          <Link
                            key={team._id}
                            to={`/teams/${team._id}`}
                            className="block rounded-xl bg-slate-50 p-3 transition hover:bg-indigo-50"
                          >
                            <p className="font-bold text-slate-700">
                              {team.name}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              Team Leader: {team.leader?.name || 'Not assigned'}
                            </p>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 font-bold text-slate-700">
                        Not assigned
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-xs font-medium text-slate-400">
                      Reports to
                    </p>

                    <p className="mt-1 font-bold text-slate-700">
                      {user.reportingManager?.name || '—'}
                    </p>
                  </>
                )}

              </div>
            </div>

            <Link
              to="/profile"
              className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-indigo-600 transition hover:text-indigo-800"
            >
              View full profile
              <Icon name="arrow-up-right" size={15} />
            </Link>

          </Panel>

        </div>
      </section>

      {/* =================================================
          TASK MANAGEMENT
      ================================================= */}

      {tasksOn && (
        <section>

          <SectionHeading
            title="Task management"
            subtitle="Track assignments and monitor team performance"
            action="All tasks"
            to="/tasks"
          />

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">

            {role !== 'company_admin' && lead && (
              <TaskList
                title={role === 'hr' ? 'Incoming tasks' : 'Received tasks'}
                rows={incoming}
                to="/tasks"
                empty="No incoming tasks"
              />
            )}

            {role !== 'company_admin' && (
              <TaskList
                title="My open tasks"
                rows={mine == null ? null : openMine}
                to="/tasks"
                empty="You're all caught up!"
              />
            )}

            {role === 'company_admin' && (
              <TaskList
                title="Latest company tasks"
                rows={tracking}
                to="/tasks"
                empty="No tasks yet. Create your first task."
              />
            )}

            {/* TASK CHART */}

            {lead && (
              <Panel className="min-w-0 p-5">

                <ChartHeader
                  icon="chart-column"
                  title="Task progress overview"
                  subtitle="Distribution by status"
                />

                {tracking === null ? (
                  <Skeleton lines={4} />
                ) : (
                  <div className="h-64 min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={trackData}
                        margin={{ top: 10, right: 5, left: -20, bottom: 5 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#e9edf5"
                        />

                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 10, fill: '#94a3b8' }}
                          axisLine={false}
                          tickLine={false}
                        />

                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: '#94a3b8' }}
                          axisLine={false}
                          tickLine={false}
                        />

                        <Tooltip content={<ChartTooltip />} />

                        <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                          {trackData.map((_, i) => (
                            <Cell
                              key={i}
                              fill={STATUS_COLORS[i]}
                            />
                          ))}
                        </Bar>

                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

              </Panel>
            )}

            {/* TEAM WORKLOAD */}

            {lead && (
              <Panel className="min-w-0 p-5">

                <ChartHeader
                  icon="users"
                  title="Team workload"
                  subtitle="Individual completion progress"
                  tint="emerald"
                />

                {progress === null ? (
                  <Skeleton lines={4} />
                ) : progress.length === 0 ? (
                  <EmptyState
                    icon="users"
                    title="No team workload available"
                    compact
                  />
                ) : (
                  <div className="space-y-5">

                    {progress.slice(0, 6).map((p) => {
                      const total =
                        p.todo + p.in_progress + p.review + p.done;

                      const percentage = total
                        ? Math.round((p.done / total) * 100)
                        : 0;

                      return (
                        <div key={p.name}>

                          <div className="mb-2 flex items-center justify-between gap-3">

                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-100 to-violet-100 text-xs font-bold text-indigo-700">
                                {p.name?.charAt(0)?.toUpperCase() || '?'}
                              </div>

                              <span className="truncate text-sm font-bold text-slate-700">
                                {p.name}
                              </span>
                            </div>

                            <span className="shrink-0 rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600">
                              {p.done}/{total}
                            </span>

                          </div>

                          <ProgressBar value={percentage} />

                          <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                            <span>Completion</span>

                            <span className="font-bold text-emerald-600">
                              {percentage}%
                            </span>
                          </div>

                        </div>
                      );
                    })}

                  </div>
                )}

              </Panel>
            )}

          </div>
        </section>
      )}

      {/* =================================================
          TEAM MANAGEMENT
      ================================================= */}

      {(can('teams.manage') ||
        role === 'team_leader' ||
        role === 'company_admin') && (
        <section>

          <SectionHeading
            title="People & teams"
            subtitle="Stay connected with your organization"
            action="View all teams"
            to="/teams"
          />

          <Panel className="overflow-hidden p-5">

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

              <div className="flex min-w-0 items-center gap-3">
                <IconBox icon="users" tint="sky" size={21} />

                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-800">
                    {can('teams.manage') ? 'Team management' : 'Your teams'}
                  </h3>

                  <p className="mt-1 text-xs text-slate-400">
                    {teams?.length ?? '—'} teams available
                  </p>
                </div>
              </div>

              {can('teams.manage') && (
                <Link
                  to="/teams"
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-500/20 transition hover:-translate-y-0.5 active:scale-95"
                >
                  <Icon name="plus" size={15} />
                  Create team
                </Link>
              )}

            </div>

            {teams === null ? (
              <Skeleton lines={3} />
            ) : teams.length === 0 ? (
              <EmptyState
                icon="users"
                title="No teams yet"
                compact
              />
            ) : (
              <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                {teams.slice(0, 6).map((team) => (
                  <Link
                    key={team._id}
                    to={`/teams/${team._id}`}
                    className="group min-w-0 rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50/90 to-white p-4 transition duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-[0_10px_30px_rgba(79,70,229,0.08)]"
                  >

                    <div className="mb-4 flex items-center justify-between">

                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm ring-1 ring-slate-100 transition group-hover:bg-indigo-50">
                        <Icon name="users" size={20} />
                      </div>

                      <Icon
                        name="arrow-up-right"
                        size={18}
                        className="text-slate-300 transition group-hover:text-indigo-600"
                      />

                    </div>

                    <h4 className="truncate text-sm font-bold text-slate-800">
                      {team.name}
                    </h4>

                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50/80 px-2.5 py-1 text-xs font-semibold text-indigo-600">
                      <Icon name="users-round" size={12} />
                      {team.memberCount} members
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-3">

                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[10px] font-bold text-violet-700">
                        {team.leader?.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] font-medium text-slate-400">
                          Team Leader
                        </p>

                        <p className="truncate text-xs font-semibold text-slate-600">
                          {team.leader?.name || 'Not assigned'}
                        </p>
                      </div>

                    </div>

                  </Link>
                ))}

              </div>
            )}

          </Panel>
        </section>
      )}

      {/* =================================================
          PROJECT MANAGEMENT
      ================================================= */}

      <section>

        <SectionHeading
          title="Project management"
          subtitle="Track your projects, milestones and team progress"
          action="All projects"
          to="/projects"
        />

        <Panel className="overflow-hidden p-5">

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

            <div className="flex min-w-0 items-center gap-3">
              <IconBox icon="folder-kanban" tint="violet" size={21} />

              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-800">
                  Active projects
                </h3>

                <p className="mt-1 text-xs text-slate-400">
                  {projects?.length ?? '—'} projects available
                </p>
              </div>
            </div>

            <Link
              to="/projects"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-2 text-xs font-bold text-indigo-600 transition hover:bg-indigo-100"
            >
              <Icon name="folder-open" size={14} />
              Explore projects
            </Link>

          </div>

          {projects === null ? (
            <Skeleton lines={4} />
          ) : projects.length === 0 ? (
            <EmptyState
              icon="folder-kanban"
              title="No projects available"
              compact
            />
          ) : (
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">

              {projects.slice(0, 6).map((project) => (
                <Link
                  key={project._id}
                  to={`/projects/${project._id}`}
                  className="group min-w-0 rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50/90 to-white p-4 transition duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-[0_10px_30px_rgba(79,70,229,0.08)]"
                >

                  <div className="mb-4 flex items-center justify-between gap-3">

                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600 transition group-hover:from-indigo-100 group-hover:to-violet-200">
                      <Icon name="folder-kanban" size={20} />
                    </div>

                    <Badge value={project.status} />

                  </div>

                  <h4 className="truncate text-sm font-bold text-slate-800 transition group-hover:text-indigo-600">
                    {project.name}
                  </h4>

                  <div className="mt-4">

                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        Project progress
                      </span>

                      <span className="text-xs font-bold text-indigo-600">
                        {project.progress || 0}%
                      </span>
                    </div>

                    <ProgressBar
                      value={project.progress}
                      done={project.status === 'completed'}
                    />

                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-3">

                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Icon name="check-circle" size={13} />
                      <span>
                        {project.doneCount}/{project.taskCount} tasks
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Icon name="users" size={13} />
                      <span>
                        {(project.members || []).length} members
                      </span>
                    </div>

                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-indigo-600 opacity-0 transition group-hover:opacity-100">
                    View project
                    <Icon name="arrow-up-right" size={14} />
                  </div>

                </Link>
              ))}

            </div>
          )}

        </Panel>
      </section>

      {/* =================================================
          ANNOUNCEMENTS
      ================================================= */}

      <section>

        <SectionHeading
          title="Company announcements"
          subtitle="The latest updates from your organization"
          action="View all"
          to="/announcements"
        />

        <Panel className="overflow-hidden">

          {ann.length ? (
            <div className="divide-y divide-slate-100/80 px-5">

              {ann.map((announcement, i) => (
                <div
                  key={announcement._id}
                  className="flex min-w-0 gap-3 py-4 sm:gap-4"
                >

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100/70">
                    <Icon
                      name={i === 0 ? 'megaphone' : 'bell'}
                      size={19}
                    />
                  </div>

                  <div className="min-w-0 flex-1">

                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h4 className="min-w-0 text-sm font-bold text-slate-800">
                        {announcement.title}
                      </h4>

                      <span className="shrink-0 text-[11px] font-medium text-slate-400">
                        {fmtDate(announcement.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-6 text-slate-500">
                      {announcement.body?.slice(0, 150)}
                      {announcement.body?.length > 150 ? '...' : ''}
                    </p>

                  </div>

                </div>
              ))}

            </div>
          ) : (
            <div className="p-5">
              <EmptyState
                icon="megaphone"
                title="Nothing new right now"
                compact
              />
            </div>
          )}

        </Panel>
      </section>

      {/* =================================================
          COMPANY ANALYTICS
      ================================================= */}

      {rep && (
        <section>

          <SectionHeading
            title={`Company analytics · ${rep.month}`}
            subtitle="An overview of your organization's performance"
          />

         <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">

            <Stat
              label="Total employees"
              value={rep.totalEmployees}
              icon="users"
              tint="indigo"
            />

            <Stat
              label="Present today"
              value={rep.attendanceToday.present_total}
              icon="user-check"
              tint="emerald"
            />

            <Stat
              label="On leave today"
              value={rep.employeesOnLeaveToday}
              icon="calendar"
              tint="amber"
            />

            <Stat
              label="New joiners"
              value={rep.newJoiners}
              icon="user-plus"
              tint="sky"
            />

          </div>

          <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">

            {/* DEPARTMENT CHART */}

            <Panel className="min-w-0 p-5">

              <ChartHeader
                icon="chart-column"
                title="Employees by department"
                subtitle="Department-wise workforce distribution"
              />

              <div className="h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={rep.departmentWise}
                    margin={{ top: 10, right: 5, left: -20, bottom: 35 }}
                  >

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#e9edf5"
                    />

                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: '#94a3b8' }}
                      interval={0}
                      angle={-25}
                      textAnchor="end"
                      height={65}
                      axisLine={false}
                      tickLine={false}
                    />

                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip />

                    <Bar
                      dataKey="count"
                      fill="#6366f1"
                      radius={[8, 8, 0, 0]}
                    />

                  </BarChart>
                </ResponsiveContainer>
              </div>

            </Panel>

            {/* ATTENDANCE CHART */}

            <Panel className="min-w-0 p-5">

              <ChartHeader
                icon="chart-pie"
                title="Monthly attendance"
                subtitle="Attendance distribution this month"
                tint="emerald"
              />

              <div className="h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>

                    <Pie
                      data={Object.entries(rep.attendanceMonth).map(
                        ([name, value]) => ({ name, value })
                      )}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={85}
                      innerRadius={52}
                      paddingAngle={4}
                      label
                    >
                      {Object.keys(rep.attendanceMonth).map((_, i) => (
                        <Cell
                          key={i}
                          fill={COLORS[i % COLORS.length]}
                        />
                      ))}
                    </Pie>

                    <Tooltip />
                    <Legend />

                  </PieChart>
                </ResponsiveContainer>
              </div>

            </Panel>

          </div>
        </section>
      )}

    </Page>
  );
}
