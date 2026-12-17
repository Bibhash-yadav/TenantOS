
import { useEffect, useState, useCallback, useMemo } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import Icon from '../components/Icon.jsx';
import {
  Page, Modal, Badge, Field, Tabs, ProgressBar, EmptyState,
  Spinner, useToast, useConfirm, fmtDate, fmtDateTime
} from '../components/ui.jsx';
import { downloadFile, fmtSize } from '../lib/files.js';
import { roleLabel } from '../lib/policy.js';

const STATUSES = ['todo', 'in_progress', 'review', 'done'];

const SLABEL = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'Under review',
  done: 'Completed',
};

const overdue = (t) =>
  t.dueDate &&
  t.status !== 'done' &&
  new Date(t.dueDate) < new Date(new Date().toDateString());

const MAX_FILES = 5;
const MAX_MB = 5;

const STATUS_TINT = {
  todo: 'from-slate-500 to-slate-600',
  in_progress: 'from-blue-500 to-indigo-600',
  review: 'from-amber-400 to-orange-500',
  done: 'from-emerald-500 to-teal-600',
};

function describe(h) {
  const l = (s) => SLABEL[s] || s;

  switch (h.action) {
    case 'created':
      return `${h.byName} created the task`;
    case 'assigned':
      return `${h.byName} assigned it to ${h.toName}`;
    case 'transferred':
      return `${h.byName} transferred it to ${h.toName}${h.meta?.from ? ` (from ${h.meta.from})` : ''}`;
    case 'status_changed':
      return `${h.byName} moved it from ${l(h.meta?.from)} to ${l(h.meta?.to)}`;
    case 'progress_updated':
      return `${h.byName} updated progress to ${h.meta?.progress}%`;
    case 'edited':
      return `${h.byName} edited ${h.note}`;
    case 'submitted':
      return `${h.byName} submitted the completed work`;
    case 'completed':
      return `${h.byName} approved the work done by ${h.toName}`;
    case 'returned':
      return `${h.byName} returned it to ${h.toName} for changes`;
    default:
      return h.action;
  }
}

function GlassPanel({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl border border-white/70 bg-white/75 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

/* Task overview with four statistics */
function TaskHero({
  total,
  inProgress,
  underReview,
  completed,
  onCreate,
  canCreate,
}) {
  const stats = [
    {
      label: 'Total Tasks',
      value: total,
      icon: 'layers',
      iconBg: 'from-indigo-500 to-violet-600',
      valueColor: 'text-indigo-700',
      glow: 'shadow-indigo-200/70',
    },
    {
      label: 'In Progress',
      value: inProgress,
      icon: 'activity',
      iconBg: 'from-blue-500 to-cyan-500',
      valueColor: 'text-blue-700',
      glow: 'shadow-blue-200/70',
    },
    {
      label: 'Under Review',
      value: underReview,
      icon: 'eye',
      iconBg: 'from-amber-400 to-orange-500',
      valueColor: 'text-amber-700',
      glow: 'shadow-amber-200/70',
    },
    {
      label: 'Completed',
      value: completed,
      icon: 'check-circle',
      iconBg: 'from-emerald-500 to-teal-500',
      valueColor: 'text-emerald-700',
      glow: 'shadow-emerald-200/70',
    },
  ];

  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-white/70 bg-gradient-to-br from-white via-indigo-50/70 to-violet-50/80 p-4 shadow-[0_14px_40px_rgba(79,70,229,0.08)] backdrop-blur-xl sm:p-6">
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-200/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-violet-200/30 blur-3xl" />

      <div className="relative mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-[10px] font-extrabold tracking-[0.14em] text-indigo-600 shadow-sm">
            <Icon name="activity" size={13} />
            WORK OVERVIEW
          </div>

          <h2 className="mt-3 text-lg font-extrabold tracking-tight text-slate-800 sm:text-xl">
            Task progress
          </h2>

          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            A quick view of your current workload.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-200/70 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-200/80"
          >
            <Icon name="plus" size={17} />
            Create task
          </button>
        )}
      </div>

      {/* Always 2 columns and 2 rows */}
      <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="group min-w-0 rounded-2xl border border-white/90 bg-white/85 p-3 shadow-[0_5px_18px_rgba(15,23,42,0.04)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(79,70,229,0.10)] sm:p-5"
          >
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${stat.iconBg} text-white shadow-lg ${stat.glow} transition duration-200 group-hover:scale-105 sm:h-12 sm:w-12 sm:rounded-2xl`}
              >
                <Icon name={stat.icon} size={19} />
              </div>

              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-xs">
                  {stat.label}
                </p>

                <p className={`mt-1 text-2xl font-extrabold tabular-nums ${stat.valueColor} sm:text-3xl`}>
                  {stat.value}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TaskCard({ t, onOpen, showHolder }) {
  const isLate = overdue(t);
  const progress = Number(t.progress) || 0;

  return (
    <button
      type="button"
      onClick={() => onOpen(t)}
      className="group w-full min-w-0 rounded-2xl border border-white/80 bg-white/90 p-3.5 text-left shadow-[0_4px_16px_rgba(15,23,42,0.035)] transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-[0_12px_28px_rgba(79,70,229,0.10)] focus:outline-none focus:ring-2 focus:ring-indigo-400/60 sm:p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 break-words text-sm font-bold leading-snug text-slate-800 transition group-hover:text-indigo-700 sm:text-[15px]">
          {t.title}
        </div>

        <div className="shrink-0">
          <Badge value={t.priority} />
        </div>
      </div>

      <div className="mt-2 flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
        <Icon name="user" size={13} />
        <span className="truncate">
          {t.project?.name ? `${t.project.name} · ` : ''}
          {showHolder
            ? `Held by ${t.assignee?.name || '—'}`
            : `From ${t.assignedBy?.name || t.createdBy?.name || '—'}`}
        </span>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-400">Progress</span>
          <span className="font-bold tabular-nums text-slate-600">
            {progress}%
          </span>
        </div>

        <ProgressBar value={progress} done={t.status === 'done'} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <Badge value={t.status} />

        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
            isLate ? 'text-rose-600' : 'text-slate-400'
          }`}
        >
          <Icon name="calendar" size={12} />
          {t.dueDate
            ? `${isLate ? 'Overdue · ' : 'Due '}${fmtDate(t.dueDate)}`
            : 'No deadline'}
        </span>
      </div>

      {t.attachments?.length > 0 && (
        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-indigo-500">
          <Icon name="paperclip" size={14} />
          {t.attachments.length} attachment
          {t.attachments.length > 1 ? 's' : ''}
        </div>
      )}
    </button>
  );
}

export default function Tasks() {
  const { user, can } = useAuth();
  const toast = useToast();

  const role = user.role;
  const lead = can('tasks.assign');
  const admin = role === 'company_admin';

  const tabs = useMemo(() => {
    const t = [];

    if (lead && !admin) {
      t.push({
        key: 'incoming',
        label:
          role === 'hr'
            ? 'Incoming Tasks'
            : role === 'team_leader'
              ? 'Received Tasks'
              : 'Incoming',
        icon: 'inbox',
      });
    }

    if (!admin) {
      t.push({
        key: 'mine',
        label: 'My Tasks',
        icon: 'check-square',
      });
    }

    if (lead) {
      t.push({
        key: 'tracking',
        label: admin ? 'All Tasks' : 'Tracking',
        icon: 'eye',
      });
    }

    return t;
  }, [role, lead, admin]);

  const [tab, setTab] = useState(tabs[0]?.key || 'mine');
  const [rows, setRows] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');

  const load = useCallback(
    () =>
      api
        .get('/tasks', { params: { view: tab } })
        .then((r) => setRows(r.data))
        .catch((e) => {
          toast(errMsg(e), 'err');
          setRows([]);
        }),
    [tab, toast]
  );

  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  const shown = (rows || []).filter(
    (t) =>
      (!q || t.title.toLowerCase().includes(q.toLowerCase())) &&
      (!status || t.status === status)
  );

  const title = {
    hr: 'Incoming Tasks',
    team_leader: 'Received Tasks',
    employee: 'My Tasks',
    company_admin: 'Task Management',
  }[role] || 'Tasks';

  const sub = {
    company_admin:
      'Create tasks, assign them to HR, Team Leaders or employees, and track progress end to end.',
    hr:
      'Review tasks sent by the Company Admin and distribute them to Team Leaders.',
    team_leader:
      'Assign received tasks to your team members and monitor their progress.',
    employee:
      'Your assigned tasks. Update progress and submit completed work.',
  }[role];

  const total = rows?.length || 0;

  const inProgress = (rows || []).filter(
    (t) => t.status === 'in_progress'
  ).length;

  const underReview = (rows || []).filter(
    (t) => t.status === 'review'
  ).length;

  const completed = (rows || []).filter(
    (t) => t.status === 'done'
  ).length;

  return (
    <Page title={title} subtitle={sub}>
      <div className="space-y-5">

        {/* Workspace search and filters */}
        <GlassPanel className="p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200">
                  <Icon name="search" size={17} />
                </span>

                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    Find your tasks
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {shown.length} {shown.length === 1 ? 'result' : 'results'} matching your filters
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center">
              <div className="relative min-w-0 lg:w-64">
                <Icon
                  name="search"
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  className="input w-full pl-9"
                  placeholder="Search by task title..."
                  aria-label="Search tasks"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>

              <select
                className="input w-full lg:w-44"
                aria-label="Filter by status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Every status</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {SLABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </GlassPanel>

        {/* Workspace tabs */}
        {tabs.length > 1 && (
          <GlassPanel className="overflow-hidden p-2">
            <div className="overflow-x-auto">
              <Tabs
                tabs={tabs.map((t) => ({
                  ...t,
                  count:
                    t.key === tab && rows
                      ? rows.length
                      : undefined,
                }))}
                value={tab}
                onChange={setTab}
              />
            </div>
          </GlassPanel>
        )}

        {/* Four task statistics */}
        <TaskHero
          total={total}
          inProgress={inProgress}
          underReview={underReview}
          completed={completed}
          canCreate={lead}
          onCreate={() => setCreating(true)}
        />

        {/* Task content */}
        {rows == null ? (
          <GlassPanel className="flex min-h-52 items-center justify-center p-8">
            <Spinner label="Loading tasks..." />
          </GlassPanel>
        ) : tab === 'mine' ? (
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STATUSES.map((s) => {
              const items = shown.filter((t) => t.status === s);

              return (
                <section
                  key={s}
                  className="min-w-0 overflow-hidden rounded-2xl border border-white/80 bg-slate-100/65 p-2.5 shadow-sm backdrop-blur-sm sm:p-3"
                  aria-label={SLABEL[s]}
                >
                  <div className="mb-3 flex items-center justify-between gap-2 px-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-br ${STATUS_TINT[s]}`}
                      />

                      <h3 className="truncate text-xs font-bold uppercase tracking-wide text-slate-600">
                        {SLABEL[s]}
                      </h3>
                    </div>

                    <span className="flex h-6 min-w-6 items-center justify-center rounded-lg bg-white px-2 text-xs font-bold text-slate-600 shadow-sm">
                      {items.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {items.length ? (
                      items.map((t) => (
                        <TaskCard
                          key={t._id}
                          t={t}
                          onOpen={(x) => setOpenId(x._id)}
                        />
                      ))
                    ) : (
                      <div className="flex min-h-28 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/45 px-3 py-5 text-center">
                        <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-300 shadow-sm">
                          <Icon name="inbox" size={16} />
                        </div>

                        <p className="text-xs font-medium text-slate-400">
                          No tasks here
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        ) : shown.length ? (
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((t) => (
              <TaskCard
                key={t._id}
                t={t}
                showHolder={tab === 'tracking'}
                onOpen={(x) => setOpenId(x._id)}
              />
            ))}
          </div>
        ) : (
          <GlassPanel className="p-5 sm:p-8">
            <EmptyState
              icon="inbox"
              title={
                tab === 'incoming'
                  ? 'No incoming tasks'
                  : 'No tasks found'
              }
              hint={
                tab === 'incoming'
                  ? 'New tasks assigned to you will show up here.'
                  : 'Try a different filter.'
              }
            />
          </GlassPanel>
        )}

        {openId && (
          <TaskModal
            id={openId}
            onClose={() => setOpenId(null)}
            onChanged={load}
          />
        )}

        {creating && (
          <NewTaskModal
            onClose={() => setCreating(false)}
            onCreated={() => {
              setCreating(false);
              load();
            }}
          />
        )}
      </div>
    </Page>
  );
}

function FilePicker({ files, setFiles }) {
  const toast = useToast();

  const pick = (e) => {
    const list = [...e.target.files];

    if (list.length > MAX_FILES) {
      toast(`Up to ${MAX_FILES} files`, 'err');
      e.target.value = '';
      return;
    }

    if (list.some((f) => f.size > MAX_MB * 1048576)) {
      toast(`Each file must be under ${MAX_MB} MB`, 'err');
      e.target.value = '';
      return;
    }

    setFiles(list);
  };

  return (
    <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-3">
      <input
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
        onChange={pick}
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-3 file:py-2 file:font-semibold file:text-indigo-700 hover:file:bg-indigo-200"
        aria-label="Attach files"
      />

      {files.length > 0 && (
        <ul className="mt-3 space-y-2">
          {files.map((f) => (
            <li
              key={f.name}
              className="flex min-w-0 items-center gap-2 rounded-lg bg-white/80 px-3 py-2 text-xs text-slate-600"
            >
              <Icon
                name="paperclip"
                size={13}
                className="shrink-0 text-indigo-500"
              />

              <span className="min-w-0 flex-1 truncate">
                {f.name}
              </span>

              <span className="shrink-0 text-slate-400">
                ({fmtSize(f.size)})
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 text-xs text-slate-400">
        PDF, PNG, JPG, DOC, DOCX · max {MAX_FILES} files · {MAX_MB} MB each
      </div>
    </div>
  );
}

export function NewTaskModal({ onClose, onCreated, project = '' }) {
  const { user } = useAuth();
  const toast = useToast();

  const [targets, setTargets] = useState(null);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const [f, setF] = useState({
    title: '',
    description: '',
    priority: 'medium',
    dueDate: '',
    assignee: '',
    project,
    startDate: '',
    estimateHours: '',
    freq: '',
    milestone: '',
  });

  const [deps, setDeps] = useState([]);
  const [pj, setPj] = useState(null);
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    setDeps([]);

    if (f.project) {
      api
        .get(`/projects/${f.project}`)
        .then((r) => setPj(r.data))
        .catch(() => setPj(null));
    } else {
      setPj(null);
    }
  }, [f.project]);

  useEffect(() => {
    api
      .get('/projects')
      .then((r) => setProjects(r.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .get('/tasks/assignable')
      .then((r) => setTargets(r.data))
      .catch((e) => {
        toast(errMsg(e), 'err');
        setTargets([]);
      });
  }, []);

  const groups = (targets || []).reduce((a, u) => {
    (a[u.role] ||= []).push(u);
    return a;
  }, {});

  const who = {
    company_admin: 'HR, a Team Leader or an Employee',
    hr: 'a Team Leader',
    team_leader: 'a member of your team',
  }[user.role] || 'someone in your team';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);

    try {
      const fd = new FormData();
      const { estimateHours, freq, ...rest } = f;

      Object.entries(rest).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });

      if (estimateHours) {
        fd.append(
          'estimateMinutes',
          Math.round(+estimateHours * 60)
        );
      }

      if (freq) {
        fd.append('recurrence', JSON.stringify({ freq }));
      }

      deps.forEach((d) => fd.append('dependsOn', d));
      files.forEach((x) => fd.append('files', x));

      await api.post('/tasks', fd);

      toast('Task assigned');
      onCreated();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal wide title="Create & assign task" onClose={onClose}>
      <div className="mb-4 overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-violet-50 to-purple-50 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200">
            <Icon name="plus" size={19} />
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Task details
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Define the work, choose an owner and set expectations.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Title">
            <input
              className="input"
              required
              maxLength={200}
              value={f.title}
              onChange={(e) =>
                setF({ ...f, title: e.target.value })
              }
            />
          </Field>
        </div>

        <div className="md:col-span-2">
          <Field label="Description">
            <textarea
              className="input"
              rows={4}
              maxLength={5000}
              value={f.description}
              onChange={(e) =>
                setF({ ...f, description: e.target.value })
              }
            />
          </Field>
        </div>

        <Field label="Priority">
          <select
            className="input"
            value={f.priority}
            onChange={(e) =>
              setF({ ...f, priority: e.target.value })
            }
          >
            {['low', 'medium', 'high', 'urgent'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>

        <Field label="Deadline">
          <input
            className="input"
            type="date"
            value={f.dueDate}
            onChange={(e) =>
              setF({ ...f, dueDate: e.target.value })
            }
          />
        </Field>

        {projects.length > 0 && (
          <div className="md:col-span-2">
            <Field label="Project (optional)">
              <select
                className="input"
                value={f.project}
                onChange={(e) =>
                  setF({ ...f, project: e.target.value })
                }
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <div className="md:col-span-2">
          <Field
            label="Assign to"
            hint={`You can assign this task to ${who}.`}
          >
            <select
              className="input"
              required
              value={f.assignee}
              onChange={(e) =>
                setF({ ...f, assignee: e.target.value })
              }
              disabled={targets == null}
            >
              <option value="">
                {targets == null
                  ? 'Loading…'
                  : targets.length
                    ? 'Select a person'
                    : 'No one available to assign'}
              </option>

              {Object.entries(groups).map(([r, list]) => (
                <optgroup key={r} label={roleLabel(r)}>
                  {list.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                      {u.team?.name ? ` · ${u.team.name}` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Start date">
          <input
            className="input"
            type="date"
            value={f.startDate}
            onChange={(e) =>
              setF({ ...f, startDate: e.target.value })
            }
          />
        </Field>

        <Field label="Estimate (hours)">
          <input
            className="input"
            type="number"
            min="0"
            step="0.5"
            value={f.estimateHours}
            onChange={(e) =>
              setF({ ...f, estimateHours: e.target.value })
            }
          />
        </Field>

        <Field label="Repeat">
          <select
            className="input"
            value={f.freq}
            onChange={(e) =>
              setF({ ...f, freq: e.target.value })
            }
          >
            <option value="">Does not repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </Field>

        {pj?.project?.milestones?.length > 0 && (
          <Field label="Milestone">
            <select
              className="input"
              value={f.milestone}
              onChange={(e) =>
                setF({ ...f, milestone: e.target.value })
              }
            >
              <option value="">None</option>
              {pj.project.milestones.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.title}
                </option>
              ))}
            </select>
          </Field>
        )}

        {pj?.tasks?.length > 0 && (
          <div className="md:col-span-2">
            <Field label="Depends on (must finish first)">
              <div className="max-h-32 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                {pj.tasks.map((t) => (
                  <label
                    key={t._id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={deps.includes(t._id)}
                      onChange={(e) =>
                        setDeps(
                          e.target.checked
                            ? [...deps, t._id]
                            : deps.filter((x) => x !== t._id)
                        )
                      }
                    />

                    <span className="min-w-0 break-words">
                      {t.title}
                    </span>
                  </label>
                ))}
              </div>
            </Field>
          </div>
        )}

        <div className="md:col-span-2">
          <Field label="Attachments (optional)">
            <FilePicker files={files} setFiles={setFiles} />
          </Field>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 md:col-span-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-ghost justify-center"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            className="btn-primary justify-center"
            disabled={busy}
          >
            <Icon name="send" size={15} />
            {busy ? 'Assigning…' : 'Assign task'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const Meta = ({ label, children }) => (
  <div className="min-w-0 rounded-xl border border-white/80 bg-white/70 p-3">
    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
      {label}
    </div>

    <div className="mt-1 truncate text-sm font-semibold text-slate-700">
      {children || '—'}
    </div>
  </div>
);

export function TaskModal({ id, onClose, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [t, setT] = useState(null);
  const [targets, setTargets] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [pnote, setPnote] = useState('');
  const [note, setNote] = useState('');
  const [files, setFiles] = useState([]);
  const [target, setTarget] = useState('');
  const [tnote, setTnote] = useState('');
  const [rnote, setRnote] = useState('');
  const [comment, setComment] = useState('');

  const load = useCallback(async () => {
    const r = await api.get(`/tasks/${id}`);
    setT(r.data);
    setProgress(r.data.progress);
  }, [id]);

  useEffect(() => {
    load().catch((e) => {
      toast(errMsg(e), 'err');
      onClose();
    });
  }, [load]);

  useEffect(() => {
    if (t?.perms?.canTransfer) {
      api
        .get('/tasks/assignable')
        .then((r) => setTargets(r.data))
        .catch(() => {});
    }
  }, [t?.perms?.canTransfer]);

  const run = async (fn, ok) => {
    setBusy(true);

    try {
      await fn();

      if (ok) toast(ok);

      await load();
      onChanged();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  if (!t) {
    return (
      <Modal title="Task" onClose={onClose}>
        <Spinner label="Loading…" />
      </Modal>
    );
  }

  const p = t.perms;
  const holder = t.assignee;
  const open = ['todo', 'in_progress'].includes(t.status);

  const chain = [
    t.createdBy?.name,
    ...t.history
      .filter((h) => ['assigned', 'transferred'].includes(h.action))
      .map((h) => h.toName),
  ].filter(Boolean);

  const transferTitle =
    user.role === 'hr'
      ? 'Transfer to a Team Leader'
      : user.role === 'team_leader'
        ? 'Assign to a team member'
        : 'Reassign task';

  const submitWork = () =>
    run(async () => {
      const fd = new FormData();
      fd.append('note', note);
      files.forEach((x) => fd.append('files', x));

      await api.post(`/tasks/${t._id}/submit`, fd);

      setNote('');
      setFiles([]);
    }, 'Work submitted for review');

  const doTransfer = () =>
    run(async () => {
      await api.post(`/tasks/${t._id}/transfer`, {
        assignee: target,
        note: tnote,
      });

      setTarget('');
      setTnote('');
    }, 'Task transferred');

  const review = (approve) =>
    run(async () => {
      await api.post(`/tasks/${t._id}/review`, {
        approve,
        note: rnote,
      });

      setRnote('');
    }, approve ? 'Task approved' : 'Task returned for changes');

  const del = async () => {
    if (
      await confirm({
        title: 'Delete task?',
        message:
          'The task, its attachments and history will be removed permanently.',
        danger: true,
        confirmText: 'Delete',
      })
    ) {
      try {
        await api.delete(`/tasks/${t._id}`);

        toast('Task deleted');
        onChanged();
        onClose();
      } catch (e) {
        toast(errMsg(e), 'err');
      }
    }
  };

  return (
    <Modal wide title={t.title} onClose={onClose}>
      <div className="space-y-4">

        {/* Task summary */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-4 text-white sm:p-5">
          <div className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

          <div className="relative">
         <div className="flex flex-wrap items-center gap-2">
  {/* Status */}
  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/20 px-3 py-1.5 text-xs font-bold capitalize text-white shadow-sm backdrop-blur-md">
    <span className="h-1.5 w-1.5 rounded-full bg-white" />
    {SLABEL[t.status] || t.status}
  </span>

  {/* Priority */}
  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/20 px-3 py-1.5 text-xs font-bold capitalize text-white shadow-sm backdrop-blur-md">
    <Icon name="flag" size={12} />
    {t.priority}
  </span>

  {/* Overdue */}
  {overdue(t) && (
    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200/40 bg-rose-500/30 px-3 py-1.5 text-xs font-bold text-white shadow-sm backdrop-blur-md">
      <Icon name="alert-circle" size={12} />
      Overdue
    </span>
  )}
</div>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-indigo-50">
              {t.description || 'No description provided.'}
            </p>
          </div>
        </div>

        {/* Task information */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Created by">{t.createdBy?.name}</Meta>
          <Meta label="Current holder">{holder?.name}</Meta>
          <Meta label="Assigned by">{t.assignedBy?.name}</Meta>
          <Meta label="Deadline">
            {t.dueDate ? fmtDate(t.dueDate) : 'None'}
          </Meta>
        </div>

        {/* Assignment journey */}
        {chain.length > 1 && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-indigo-400">
              Task journey
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {chain.map((n, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  <span className="rounded-lg border border-indigo-100 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm">
                    {n}
                  </span>

                  {i < chain.length - 1 && (
                    <Icon
                      name="chevron"
                      size={14}
                      className="text-indigo-300"
                    />
                  )}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Progress */}
        <GlassPanel className="p-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-600">
              Overall progress
            </span>

            <b className="text-sm tabular-nums text-indigo-600">
              {t.progress}%
            </b>
          </div>

          <ProgressBar
            value={t.progress}
            done={t.status === 'done'}
          />
        </GlassPanel>

        {/* Attachments */}
        {t.attachments.length > 0 && (
          <GlassPanel className="p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon name="paperclip" size={16} />
              </span>
              Attachments
            </h3>

            <div className="flex flex-wrap gap-2">
              {t.attachments.map((f) => (
                <button
                  key={f._id}
                  className="btn-ghost btn-sm max-w-full"
                  onClick={() =>
                    downloadFile(
                      `/tasks/${t._id}/files/${f._id}`,
                      f.originalName
                    ).catch((e) => toast(errMsg(e), 'err'))
                  }
                >
                  <Icon name="download" size={14} />
                  <span className="max-w-44 truncate">
                    {f.originalName}
                  </span>
                  <span className="text-slate-400">
                    {fmtSize(f.size)}
                  </span>
                </button>
              ))}
            </div>
          </GlassPanel>
        )}

        {/* Submitted work */}
        {t.submissions.length > 0 && (
          <GlassPanel className="p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Icon name="check-circle" size={16} />
              </span>
              Submitted work
            </h3>

            {t.submissions.map((s) => (
              <div
                key={s._id}
                className="mb-2 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm last:mb-0"
              >
                <div className="text-xs font-medium text-slate-500">
                  {s.byName} · {fmtDateTime(s.at)}
                </div>

                <div className="mt-2 whitespace-pre-wrap break-words text-slate-700">
                  {s.note}
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  {s.files.map((f) => (
                    <button
                      key={f._id}
                      className="btn-ghost btn-sm"
                      onClick={() =>
                        downloadFile(
                          `/tasks/${t._id}/files/${f._id}`,
                          f.originalName
                        ).catch((e) => toast(errMsg(e), 'err'))
                      }
                    >
                      <Icon name="download" size={14} />
                      {f.originalName}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </GlassPanel>
        )}

        {/* Reviewer note */}
        {t.reviewNote && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">
            <b>Reviewer note:</b> {t.reviewNote}
          </div>
        )}

        {/* Holder actions */}
        {p.isHolder && open && (
          <section className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                <Icon name="activity" size={16} />
              </span>
              Your work
            </h3>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={progress}
                onChange={(e) => setProgress(+e.target.value)}
                className="min-w-0 flex-1 accent-indigo-600"
                aria-label="Progress"
              />

              <b className="w-12 text-right text-sm font-bold text-indigo-700">
                {progress}%
              </b>

              <button
                className="btn-ghost btn-sm shrink-0"
                disabled={
                  busy ||
                  (progress === t.progress && !pnote.trim())
                }
                onClick={() =>
                  run(async () => {
                    await api.put(`/tasks/${t._id}`, {
                      progress,
                      note: pnote.trim() || undefined,
                    });

                    setPnote('');
                  }, 'Progress saved')
                }
              >
                Save
              </button>
            </div>

            <input
              className="input mt-3"
              maxLength={500}
              placeholder="Add a short update for your manager (optional)"
              aria-label="Progress note"
              value={pnote}
              onChange={(e) => setPnote(e.target.value)}
            />

            {t.status === 'todo' && (
              <button
                className="btn-ghost btn-sm mt-3"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      api.put(`/tasks/${t._id}`, {
                        status: 'in_progress',
                      }),
                    'Task started'
                  )
                }
              >
                <Icon name="play" size={14} />
                Start working
              </button>
            )}

            <div className="mt-4 border-t border-indigo-100 pt-4">
              <Field label="Submit completed work">
                <textarea
                  className="input"
                  rows={3}
                  placeholder="Describe what you completed…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>

              <div className="mt-3">
                <FilePicker files={files} setFiles={setFiles} />
              </div>

              <button
                className="btn-success mt-3 w-full justify-center sm:w-auto"
                disabled={busy || (!note.trim() && !files.length)}
                onClick={submitWork}
              >
                <Icon name="send" size={16} />
                Submit for review
              </button>
            </div>
          </section>
        )}

        {/* Transfer */}
        {p.canTransfer && (
          <section className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50/70 to-white p-4">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-600">
                <Icon name="repeat" size={16} />
              </span>
              {transferTitle}
            </h3>

            <p className="mb-3 text-xs leading-relaxed text-slate-500">
              Title, description, deadline, priority and attachments are passed on unchanged.
            </p>

            <div className="grid gap-2 md:grid-cols-2">
              <select
                className="input"
                aria-label="Transfer to"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">
                  {targets.length
                    ? 'Select a person'
                    : 'No one available'}
                </option>

                {targets
                  .filter((u) => u._id !== holder?._id)
                  .map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} · {roleLabel(u.role)}
                      {u.team?.name ? ` · ${u.team.name}` : ''}
                    </option>
                  ))}
              </select>

              <input
                className="input"
                placeholder="Note (optional)"
                value={tnote}
                onChange={(e) => setTnote(e.target.value)}
              />
            </div>

            <button
              className="btn-primary mt-3 justify-center"
              disabled={!target || busy}
              onClick={doTransfer}
            >
              {transferTitle}
            </button>
          </section>
        )}

        {/* Review */}
        {p.canReview && (
          <section className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Icon name="eye" size={16} />
              </span>
              Review submitted work
            </h3>

            <input
              className="input"
              placeholder="Feedback (required when returning)"
              value={rnote}
              onChange={(e) => setRnote(e.target.value)}
            />

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                className="btn-success justify-center"
                disabled={busy}
                onClick={() => review(true)}
              >
                <Icon name="check" size={16} />
                Approve & complete
              </button>

              <button
                className="btn-ghost justify-center"
                disabled={busy || !rnote.trim()}
                onClick={() => review(false)}
              >
                Return for changes
              </button>
            </div>
          </section>
        )}

        {/* Activity history */}
        <GlassPanel className="p-4">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <Icon name="history" size={16} />
            </span>
            Activity history
          </h3>

          <ul className="timeline">
            {[...t.history].reverse().map((h, i) => (
              <li key={i}>
                <div className="text-sm font-medium text-slate-700">
                  {describe(h)}
                </div>

                {h.note && h.action !== 'edited' && (
                  <div className="mt-1 text-xs italic text-slate-500">
                    “{h.note}”
                  </div>
                )}

                <div className="mt-1 text-xs text-slate-400">
                  {fmtDateTime(h.at)}
                </div>
              </li>
            ))}
          </ul>
        </GlassPanel>

        {/* Discussion */}
        <GlassPanel className="p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Icon name="send" size={15} />
            </span>
            Discussion
          </h3>

          <div className="chat rounded-xl bg-slate-50/70 p-3">
            {t.comments.length === 0 && (
              <div className="py-5 text-center text-sm text-slate-400">
                No messages yet. Start the conversation.
              </div>
            )}

            {t.comments.map((c) => {
              const mine =
                String(c.user?._id) === String(user._id);

              return (
                <div
                  key={c._id}
                  className={`bubble ${mine ? 'me' : ''}`}
                >
                  <div className="who">
                    {mine ? 'You' : c.user?.name}
                  </div>

                  <div className="whitespace-pre-wrap break-words">
                    {c.text}
                  </div>

                  <div className="when">
                    {fmtDateTime(c.at)}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();

              if (comment.trim()) {
                run(async () => {
                  await api.post(`/tasks/${t._id}/comments`, {
                    text: comment,
                  });

                  setComment('');
                });
              }
            }}
          >
            <input
              className="input min-w-0 flex-1"
              maxLength={2000}
              placeholder="Write a message…"
              aria-label="Message"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />

            <button
              className="btn-primary shrink-0 justify-center"
              disabled={!comment.trim() || busy}
              aria-label="Send message"
            >
              <Icon name="send" size={16} />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </GlassPanel>

        {/* Delete */}
        {p.canDelete && (
          <div className="border-t border-slate-100 pt-3 text-right">
            <button className="link-btn danger" onClick={del}>
              <Icon name="trash" size={14} />
              Delete task
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
