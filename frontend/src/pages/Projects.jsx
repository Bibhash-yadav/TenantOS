
import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Kanban, Gantt, Milestones, Timesheet, BudgetPanel } from './ProjectTools.jsx';
import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import Icon from '../components/Icon.jsx';
import {
  Page, Modal, Field, Stat, Tabs, Badge, ProgressBar, Avatar,
  EmptyState, Spinner, useToast, useConfirm, fmtDate, toInputDate
} from '../components/ui.jsx';
import { TaskCard, NewTaskModal, TaskModal } from './Tasks.jsx';

const STATUSES = ['planning', 'active', 'on_hold', 'completed'];

const SLABEL = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed'
};

const idOf = (x) => String(x?._id || x || '');

const overdue = (t) =>
  t.dueDate &&
  t.status !== 'done' &&
  new Date(t.dueDate) < new Date(new Date().toDateString());

const STATUS_STYLE = {
  planning: 'border-violet-200 bg-violet-50 text-violet-700',
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  on_hold: 'border-amber-200 bg-amber-50 text-amber-700',
  completed: 'border-sky-200 bg-sky-50 text-sky-700'
};

const GLASS =
  'rounded-3xl border border-white/70 bg-white/75 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl';

const SOFT =
  'rounded-2xl border border-indigo-100/70 bg-gradient-to-br from-white/90 to-indigo-50/60';

const HERO =
  'relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#312e81] via-[#4f46e5] to-[#7c3aed] text-white shadow-xl shadow-indigo-900/10';

function SectionHeading({ icon, title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
          <Icon name={icon} size={18} />
        </div>
        <div className="min-w-0">
          <h2 className="font-bold tracking-tight text-slate-800">{title}</h2>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function AvatarStack({ people = [], max = 4 }) {
  return (
    <div className="flex items-center pl-1">
      {people.slice(0, max).map((m, i) => (
        <span
          key={idOf(m)}
          className="-ml-2 first:ml-0 rounded-full ring-2 ring-white"
          style={{ zIndex: max - i }}
          title={m.name}
        >
          <Avatar name={m.name} size={30} />
        </span>
      ))}
      {people.length > max && (
        <span className="-ml-2 flex h-[30px] min-w-[30px] items-center justify-center rounded-full bg-indigo-50 px-1.5 text-[10px] font-bold text-indigo-600 ring-2 ring-white">
          +{people.length - max}
        </span>
      )}
    </div>
  );
}

function StatusPill({ status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${STATUS_STYLE[status] || STATUS_STYLE.planning}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {SLABEL[status] || status}
    </span>
  );
}

function PeoplePicker({
  people,
  selected,
  setSelected,
  exclude = [],
  empty = 'No one available'
}) {
  const [q, setQ] = useState('');

  const shown = people.filter((p) =>
    !exclude.includes(p._id) &&
    (!q || `${p.name} ${p.employeeId || ''}`.toLowerCase().includes(q.toLowerCase()))
  );

  const toggle = (id) =>
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : [...s, id]
    );

  return (
    <div className="space-y-3">
      <div className="relative">
        <Icon
          name="search"
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          className="input pl-10"
          placeholder="Search people..."
          aria-label="Search people"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="max-h-64 space-y-1 overflow-auto rounded-2xl border border-indigo-100/70 bg-slate-50/70 p-2">
        {shown.length === 0 ? (
          <div className="p-5 text-center text-sm text-slate-400">{empty}</div>
        ) : (
          shown.map((p) => (
            <label
              key={p._id}
              className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl px-3 transition-all ${
                selected.includes(p._id)
                  ? 'bg-indigo-50 ring-1 ring-indigo-200'
                  : 'hover:bg-white'
              }`}
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-indigo-600"
                checked={selected.includes(p._id)}
                onChange={() => toggle(p._id)}
              />
              <Avatar name={p.name} size={34} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">
                {p.name}
                <span className="ml-2 text-xs font-normal text-slate-400">
                  {p.designation?.name || p.role?.replace('_', ' ')}
                </span>
              </span>
              {selected.includes(p._id) && (
                <Icon name="check-circle" size={17} className="text-indigo-600" />
              )}
            </label>
          ))
        )}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">Selected members</span>
        <span className="rounded-full bg-indigo-50 px-3 py-1 font-bold text-indigo-600">
          {selected.length} selected
        </span>
      </div>
    </div>
  );
}

/* -------------------- Project form -------------------- */

function ProjectForm({ project, directory, lookups, onClose, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();

  const [f, setF] = useState(() => ({
    name: project?.name || '',
    description: project?.description || '',
    status: project?.status || 'planning',
    department: idOf(project?.department),
    team: idOf(project?.team),
    manager: idOf(project?.manager) || (project ? '' : user._id),
    startDate: toInputDate(project?.startDate),
    endDate: toInputDate(project?.endDate)
  }));

  const [members, setMembers] = useState((project?.members || []).map(idOf));
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();

    if (f.startDate && f.endDate && f.endDate < f.startDate) {
      return toast('Deadline cannot be before the start date', 'err');
    }

    setBusy(true);

    try {
      const body = { ...f, members };

      if (project) {
        await api.put(`/projects/${project._id}`, body);
      } else {
        await api.post('/projects', body);
      }

      toast(project ? 'Project updated' : 'Project created');
      onSaved();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal wide title={project ? 'Edit project' : 'Create a new project'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className={`${HERO} p-5`}>
          <div className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-white/10 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-lg backdrop-blur-md">
              <Icon name="folder" size={22} />
            </div>
            <div>
              <div className="font-bold text-white">
                {project ? 'Update project details' : 'Start something great'}
              </div>
              <p className="text-xs text-indigo-100/80">
                Organize your work, team and project timeline.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Project name">
            <input className="input" required maxLength={150} placeholder="Enter project name" value={f.name} onChange={set('name')} />
          </Field>

          <Field label="Project status">
            <select className="input" value={f.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s} value={s}>{SLABEL[s]}</option>)}
            </select>
          </Field>

          <Field label="Project manager">
            <select className="input" value={f.manager} onChange={set('manager')}>
              <option value="">Not assigned</option>
              {directory.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </Field>

          <Field label="Department">
            <select className="input" value={f.department} onChange={set('department')}>
              <option value="">None</option>
              {lookups.departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </Field>

          <Field label="Linked team">
            <select className="input" value={f.team} onChange={set('team')}>
              <option value="">None</option>
              {lookups.teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date">
              <input className="input" type="date" value={f.startDate} onChange={set('startDate')} />
            </Field>
            <Field label="Deadline">
              <input className="input" type="date" value={f.endDate} onChange={set('endDate')} />
            </Field>
          </div>
        </div>

        <Field label="Description">
          <textarea
            className="input"
            rows={3}
            maxLength={3000}
            placeholder="Describe the project and its goals..."
            value={f.description}
            onChange={set('description')}
          />
        </Field>

        <div className={`${SOFT} p-4`}>
          <Field label="Project members" hint="Select the people who will participate in this project.">
            <PeoplePicker people={directory} selected={members} setSelected={setMembers} />
          </Field>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>
            <Icon name="check" size={16} />
            {busy ? 'Saving...' : project ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* -------------------- Lookup data -------------------- */

function useLookups() {
  const [directory, setDirectory] = useState([]);
  const [lookups, setLookups] = useState({ departments: [], teams: [] });

  useEffect(() => {
    api.get('/employees/directory').then((r) => setDirectory(r.data)).catch(() => {});

    Promise.all([
      api.get('/departments', { params: { limit: 200 } }),
      api.get('/teams')
    ])
      .then(([d, t]) => setLookups({
        departments: d.data.data || [],
        teams: t.data.data || []
      }))
      .catch(() => {});
  }, []);

  return { directory, lookups };
}

const isLead = (user, can, p) =>
  user.role === 'company_admin' ||
  can('projects.read_all') ||
  idOf(p.manager) === String(user._id) ||
  idOf(p.createdBy) === String(user._id);

/* ============================== PROJECT LIST ============================== */

export function ProjectList() {
  const { user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');

  const { directory, lookups } = useLookups();

  const load = useCallback(() =>
    api.get('/projects')
      .then((r) => setRows(r.data))
      .catch((e) => {
        toast(errMsg(e), 'err');
        setRows([]);
      }), []);

  useEffect(() => { load(); }, [load]);

  const del = async (p) => {
    if (await confirm({
      title: `Delete "${p.name}"?`,
      message: 'The project and all of its tasks are removed permanently.',
      danger: true,
      confirmText: 'Delete project'
    })) {
      try {
        await api.delete(`/projects/${p._id}`);
        toast('Project deleted');
        load();
      } catch (e) {
        toast(errMsg(e), 'err');
      }
    }
  };

  const shown = (rows || []).filter((p) =>
    (!q || p.name.toLowerCase().includes(q.toLowerCase())) &&
    (!status || p.status === status)
  );

  const stats = useMemo(() => ({
    total: rows?.length ?? '…',
    active: rows ? rows.filter((p) => p.status === 'active').length : '…',
    done: rows ? rows.filter((p) => p.status === 'completed').length : '…',
    late: rows ? rows.filter((p) =>
      p.endDate && p.status !== 'completed' && new Date(p.endDate) < new Date()
    ).length : '…'
  }), [rows]);

  return (
    <Page
      title="Projects"
      subtitle="Plan work, bring your people together and track every milestone."
      actions={
        <>
          <div className="relative w-full sm:w-48">
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search projects..." aria-label="Search projects" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          <select className="input w-full sm:w-40" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{SLABEL[s]}</option>)}
          </select>

          {can('projects.manage') && (
            <button className="btn-primary" onClick={() => setForm({})}>
              <Icon name="plus" size={16} /> New project
            </button>
          )}
        </>
      }
    >
      {/* Dashboard-style welcome banner */}
      <div className={`${HERO} p-5 sm:p-7`}>
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-100 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
              Project workspace
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Turn plans into progress.
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-indigo-100/80">
              Keep your projects organized, collaborate with your team and stay on top of every deadline.
            </p>
          </div>

          <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/20 bg-white/10 shadow-xl backdrop-blur-md sm:h-24 sm:w-24">
            <Icon name="layers" size={42} />
          </div>
        </div>

        <div className="relative z-10 mt-6 flex flex-wrap gap-3 text-xs text-indigo-100/90">
          <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-2">
            <Icon name="folder" size={13} /> Project management
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-2">
            <Icon name="users" size={13} /> Team collaboration
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-2">
            <Icon name="target" size={13} /> Progress tracking
          </span>
        </div>
      </div>

      {/* Dashboard stat cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stat label="Total projects" value={stats.total} icon="folder" tint="indigo" sub="All projects" />
        <Stat label="Active projects" value={stats.active} icon="activity" tint="sky" sub="Currently running" />
        <Stat label="Completed" value={stats.done} icon="check-circle" tint="emerald" sub="Successfully finished" />
        <Stat label="Past deadline" value={stats.late} icon="alert" tint="rose" sub="Needs attention" />
      </div>

      {/* Project list */}
      <div className={`${GLASS} p-4 sm:p-5`}>
        <SectionHeading
          icon="layers"
          title="Your projects"
          subtitle={`${shown.length} project${shown.length === 1 ? '' : 's'} displayed`}
          action={
            <span className="rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-600">
              {rows?.length ?? 0} total
            </span>
          }
        />

        {rows == null ? (
          <div className="py-12"><Spinner label="Loading projects..." /></div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon="folder"
            title={q || status ? 'No matching projects' : 'No projects yet'}
            hint={can('projects.manage') ? 'Create your first project and bring your team together.' : 'You have not been added to a project.'}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => (
              <article
                key={p._id}
                className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white/80 p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-500/10 sm:p-5"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 opacity-80" />

                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20 transition-transform group-hover:scale-105">
                      <Icon name="folder" size={20} />
                    </div>
                    <div className="min-w-0">
                      <Link to={`/projects/${p._id}`} className="block break-words font-bold tracking-tight text-slate-800 transition hover:text-indigo-600">
                        {p.name}
                      </Link>
                      <span className="text-[11px] text-slate-400">Project workspace</span>
                    </div>
                  </div>
                  <StatusPill status={p.status} />
                </div>

                <p className="mt-4 line-clamp-2 min-h-[40px] text-sm leading-5 text-slate-500">
                  {p.description || 'No description added to this project.'}
                </p>

                <div className="mt-4 rounded-2xl bg-gradient-to-br from-indigo-50/90 to-violet-50/80 p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-500">Project progress</span>
                    <span className="font-extrabold text-indigo-600">{p.progress || 0}%</span>
                  </div>
                  <ProgressBar value={p.progress} done={p.status === 'completed'} />
                  <div className="mt-2 flex justify-between text-[10px] text-slate-400">
                    <span>{p.doneCount || 0} tasks completed</span>
                    <span>{p.taskCount || 0} total tasks</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Team members</div>
                    <AvatarStack people={p.members || []} />
                  </div>
                  <div className="text-right">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">Deadline</div>
                    <div className="flex items-center justify-end gap-1 text-xs font-semibold text-slate-600">
                      <Icon name="calendar" size={12} />
                      {p.endDate ? fmtDate(p.endDate) : 'No deadline'}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-400">
                  <Icon name="user" size={13} />
                  <span className="truncate">Manager: {p.manager?.name || 'Not assigned'}</span>
                  {p.team?.name && (
                    <>
                      <span className="text-slate-200">•</span>
                      <span className="truncate">{p.team.name}</span>
                    </>
                  )}
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <Link to={`/projects/${p._id}`} className="btn-primary btn-sm flex-1 justify-center">
                    <Icon name="eye" size={14} /> Open project
                  </Link>

                  {isLead(user, can, p) && (
                    <>
                      <button className="btn-ghost btn-sm" title="Edit project" onClick={() => setForm(p)}>
                        <Icon name="edit" size={14} />
                      </button>
                      <button className="btn-ghost btn-sm text-rose-500 hover:bg-rose-50 hover:text-rose-600" title="Delete project" onClick={() => del(p)}>
                        <Icon name="trash" size={14} />
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {form && (
        <ProjectForm
          project={form._id ? form : null}
          directory={directory}
          lookups={lookups}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); load(); }}
        />
      )}
    </Page>
  );
}

/* ============================== PROJECT DETAIL ============================== */

export function ProjectDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [d, setD] = useState(null);
  const [rep, setRep] = useState(null);
  const [tab, setTab] = useState('overview');

  const [openTask, setOpenTask] = useState(null);
  const [newTask, setNewTask] = useState(false);
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState(false);

  const { directory, lookups } = useLookups();

  const load = useCallback(() =>
    api.get(`/projects/${id}`)
      .then((r) => setD(r.data))
      .catch((e) => {
        toast(errMsg(e), 'err');
        nav('/projects');
      }), [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (tab === 'overview') {
      api.get(`/projects/${id}/report`)
        .then((r) => setRep(r.data))
        .catch(() => {});
    }
  }, [tab, id, d?.tasks?.length]);

  if (!d) {
    return (
      <Page title="Project">
        <div className={GLASS + ' py-12'}>
          <Spinner label="Loading project..." />
        </div>
      </Page>
    );
  }

  const { project: p, tasks, perms } = d;
  const members = p.members || [];
  const done = tasks.filter((t) => t.status === 'done').length;
  const late = tasks.filter(overdue).length;

  const remove = async (m) => {
    if (await confirm({
      title: `Remove ${m.name}?`,
      message: 'They will lose access to this project.',
      danger: true,
      confirmText: 'Remove'
    })) {
      try {
        await api.delete(`/projects/${id}/members/${m._id}`);
        toast('Member removed');
        load();
      } catch (e) {
        toast(errMsg(e), 'err');
      }
    }
  };

  const tabItems = [
    { key: 'overview', label: 'Overview', icon: 'chart' },
    { key: 'tasks', label: 'Tasks', icon: 'check-square', count: tasks.length },
    { key: 'kanban', label: 'Kanban', icon: 'columns' },
    { key: 'gantt', label: 'Gantt', icon: 'activity' },
    { key: 'milestones', label: 'Milestones', icon: 'flag', count: (p.milestones || []).length },
    { key: 'time', label: 'Timesheet', icon: 'clock' },
    ...(perms.canEdit ? [{ key: 'budget', label: 'Budget', icon: 'wallet' }] : []),
    { key: 'members', label: 'Members', icon: 'users', count: members.length }
  ];

  return (
    <Page
      title={p.name}
      subtitle="Manage your project, tasks and team."
      actions={
        <>
          <Link to="/projects" className="btn-ghost">
            <Icon name="chevron" size={14} className="rotate-180" /> Back
          </Link>
          {perms.canEdit && (
            <button className="btn-ghost" onClick={() => setEdit(true)}>
              <Icon name="edit" size={16} /> Edit
            </button>
          )}
          {perms.canAddMembers && (
            <button className="btn-primary" onClick={() => setAdding(true)}>
              <Icon name="user-plus" size={16} /> Add people
            </button>
          )}
        </>
      }
    >
      {/* Dashboard-style project hero */}
      <div className={`${HERO} p-5 sm:p-7`}>
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl" />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-100 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              Project workspace
            </div>
            <h2 className="break-words text-2xl font-extrabold tracking-tight sm:text-3xl">{p.name}</h2>
            <p className="mt-2 text-sm leading-6 text-indigo-100/80">
              {p.description || 'Your team workspace for planning, execution and delivery.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <StatusPill status={p.status} />
              {p.department?.name && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white">
                  {p.department.name}
                </span>
              )}
              {p.team?.name && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white">
                  {p.team.name}
                </span>
              )}
            </div>
          </div>

          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-xl backdrop-blur-md sm:h-20 sm:w-20">
            <Icon name="folder" size={34} />
          </div>
        </div>

        <div className="relative z-10 mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Progress', `${p.progress || 0}%`, 'target'],
            ['Tasks done', `${done}/${tasks.length}`, 'check-circle'],
            ['Overdue', late, 'alert'],
            ['Members', members.length, 'users']
          ].map(([label, value, icon]) => (
            <div key={label} className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md sm:p-4">
              <div className="flex items-center gap-2 text-[11px] font-medium text-indigo-100/80">
                <Icon name={icon} size={14} /> {label}
              </div>
              <div className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">{value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Dashboard-style tab navigation */}
      <div className="rounded-2xl border border-white/70 bg-white/70 p-2 shadow-sm backdrop-blur-xl">
        <Tabs value={tab} onChange={setTab} tabs={tabItems} />
      </div>

      {/* Overview */}
      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${GLASS} p-5 lg:col-span-2`}>
            <SectionHeading icon="info" title="About this project" subtitle="Project information and timeline" />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                ['Status', SLABEL[p.status]],
                ['Manager', p.manager?.name],
                ['Start date', fmtDate(p.startDate)],
                ['Deadline', fmtDate(p.endDate)],
                ['Department', p.department?.name],
                ['Team', p.team?.name]
              ].map(([k, v]) => (
                <div key={k} className="min-w-0 rounded-2xl border border-slate-100 bg-gradient-to-br from-white to-indigo-50/50 p-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</div>
                  <div className="truncate text-sm font-bold text-slate-700">{v || '—'}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-2xl border border-indigo-100/70 bg-gradient-to-br from-indigo-50 to-violet-50 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-800">Overall progress</div>
                  <div className="text-xs text-slate-400">Completion across project tasks</div>
                </div>
                <div className="text-2xl font-extrabold text-indigo-600">{p.progress || 0}%</div>
              </div>
              <ProgressBar value={p.progress} done={p.status === 'completed'} />
            </div>
          </div>

          <div className={`${GLASS} p-5`}>
            <SectionHeading icon="chart" title="Tasks by status" subtitle="Current task distribution" />

            <div className="space-y-4">
              {[
                ['todo', 'To do', 'bg-slate-400'],
                ['in_progress', 'In progress', 'bg-indigo-500'],
                ['review', 'In review', 'bg-amber-500'],
                ['done', 'Completed', 'bg-emerald-500']
              ].map(([s, label, color]) => {
                const n = tasks.filter((t) => t.status === s).length;
                const percentage = tasks.length ? Math.round((n / tasks.length) * 100) : 0;

                return (
                  <div key={s}>
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                        <span className={`h-2.5 w-2.5 rounded-full ${color}`} /> {label}
                      </div>
                      <span className="text-sm font-bold text-slate-700">{n}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${percentage}%` }} />
                    </div>
                    <div className="mt-1 text-right text-[10px] text-slate-400">{percentage}%</div>
                  </div>
                );
              })}
            </div>
          </div>

          {rep?.byAssignee?.length > 0 && (
            <div className={`${GLASS} p-5 lg:col-span-3`}>
              <SectionHeading icon="users" title="Work per person" subtitle="Task completion by team member" />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {rep.byAssignee.map((a) => (
                  <div key={a.name} className="rounded-2xl border border-slate-100 bg-white/70 p-4 transition hover:border-indigo-100 hover:bg-indigo-50/30">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar name={a.name} size={32} />
                        <span className="truncate text-sm font-bold text-slate-700">{a.name}</span>
                      </div>
                      <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-600">{a.done}/{a.total}</span>
                    </div>
                    <ProgressBar value={a.total ? Math.round((a.done / a.total) * 100) : 0} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tasks */}
      {tab === 'tasks' && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading
            icon="check-square"
            title="Project tasks"
            subtitle="Manage and track all project tasks"
            action={perms.canCreateTask && (
              <button className="btn-primary" onClick={() => setNewTask(true)}>
                <Icon name="plus" size={15} /> New task
              </button>
            )}
          />

          {tasks.length === 0 ? (
            <EmptyState icon="check-square" title="No tasks in this project yet" hint={perms.canCreateTask ? 'Create the first task and assign it to your team.' : 'Tasks assigned in this project will show here.'} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {tasks.map((t) => (
                <TaskCard key={t._id} t={t} showHolder onOpen={(x) => setOpenTask(x._id)} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Kanban */}
      {tab === 'kanban' && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading icon="columns" title="Kanban board" subtitle="Visualize your task workflow" />
          <Kanban tasks={tasks} reload={load} onOpen={(x) => setOpenTask(x._id)} />
        </div>
      )}

      {/* Gantt */}
      {tab === 'gantt' && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading icon="activity" title="Project timeline" subtitle="Track tasks across the project schedule" />
          <Gantt project={p} tasks={tasks} />
        </div>
      )}

      {/* Milestones */}
      {tab === 'milestones' && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading icon="flag" title="Milestones" subtitle="Track important project achievements" />
          <Milestones project={p} tasks={tasks} canEdit={perms.canEdit} reload={load} />
        </div>
      )}

      {/* Timesheet */}
      {tab === 'time' && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading icon="clock" title="Timesheet" subtitle="Project time tracking" />
          <Timesheet projectId={id} />
        </div>
      )}

      {/* Budget */}
      {tab === 'budget' && perms.canEdit && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading icon="wallet" title="Project budget" subtitle="Monitor project costs and budget" />
          <BudgetPanel project={p} reload={load} />
        </div>
      )}

      {/* Members */}
      {tab === 'members' && (
        <div className={`${GLASS} p-4 sm:p-5`}>
          <SectionHeading
            icon="users"
            title="Project members"
            subtitle={`${members.length} people in this workspace`}
            action={perms.canAddMembers && (
              <button className="btn-primary btn-sm" onClick={() => setAdding(true)}>
                <Icon name="user-plus" size={14} /> Add people
              </button>
            )}
          />

          {members.length === 0 ? (
            <EmptyState icon="users" title="No project members" hint="Add people to collaborate on this project." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {members.map((m) => (
                <li key={m._id} className="flex flex-wrap items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-indigo-50/40">
                  <Avatar name={m.name} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-700">{m.name}</span>
                      {idOf(p.manager) === m._id && (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-600">Manager</span>
                      )}
                      {m._id === user._id && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-600">You</span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {tasks.filter((t) => idOf(t.assignee) === m._id).length} task(s) in this project
                    </div>
                  </div>
                  {perms.canRemoveMembers && idOf(p.manager) !== m._id && (
                    <button className="btn-ghost btn-sm text-rose-500 hover:bg-rose-50" onClick={() => remove(m)}>
                      <Icon name="x" size={14} /> Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Modals */}
      {edit && (
        <ProjectForm
          project={p}
          directory={directory}
          lookups={lookups}
          onClose={() => setEdit(false)}
          onSaved={() => { setEdit(false); load(); }}
        />
      )}

      {adding && (
        <AddPeople
          projectId={id}
          existing={members.map((m) => m._id)}
          directory={directory}
          onClose={() => setAdding(false)}
          onSaved={() => { setAdding(false); load(); }}
        />
      )}

      {newTask && (
        <NewTaskModal
          project={id}
          onClose={() => setNewTask(false)}
          onCreated={() => { setNewTask(false); load(); }}
        />
      )}

      {openTask && (
        <TaskModal id={openTask} onClose={() => setOpenTask(null)} onChanged={load} />
      )}
    </Page>
  );
}

/* ============================== ADD PEOPLE ============================== */

function AddPeople({ projectId, existing, directory, onClose, onSaved }) {
  const toast = useToast();
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    try {
      await api.post(`/projects/${projectId}/members`, { userIds: sel });
      toast(`${sel.length} added to the project`);
      onSaved();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add people to the project" onClose={onClose}>
      <div className={`${HERO} mb-4 p-4`}>
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/15">
            <Icon name="users" size={18} />
          </div>
          <div>
            <div className="text-sm font-bold">Grow your project team</div>
            <p className="text-xs text-indigo-100/80">Select colleagues to collaborate on this project.</p>
          </div>
        </div>
      </div>

      <PeoplePicker people={directory} selected={sel} setSelected={setSel} exclude={existing} empty="Everyone is already in this project" />

      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!sel.length || busy} onClick={go}>
          <Icon name="user-plus" size={15} />
          {busy ? 'Adding...' : `Add ${sel.length || ''} selected`}
        </button>
      </div>
    </Modal>
  );
}
