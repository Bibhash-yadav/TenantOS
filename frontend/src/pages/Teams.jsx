
import { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import Icon from '../components/Icon.jsx';
import {
  Page,
  Modal,
  Field,
  EmptyState,
  Spinner,
  Avatar,
  Badge,
  useToast,
  useConfirm,
  fmtDateTime,
} from '../components/ui.jsx';
import { canResetUI } from '../lib/policy.js';

const MIN = 2;

const HIST = {
  created: 'created the team',
  updated: 'updated the team',
  member_added: 'added a member',
  member_removed: 'removed a member',
  leader_assigned: 'assigned a Team Leader',
  leader_changed: 'changed the Team Leader',
  leader_removed: 'removed the Team Leader',
};

function GlassPanel({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl border border-white/70 bg-white/80 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

function TeamHero({ title, subtitle, actions }) {
  return (
    <section className="relative isolate mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-5 text-white shadow-[0_18px_45px_rgba(79,70,229,0.22)] sm:p-7 lg:p-8">
      <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 right-1/3 h-56 w-56 rounded-full bg-fuchsia-300/20 blur-3xl" />
      <div className="pointer-events-none absolute right-8 top-8 hidden h-28 w-28 rounded-full border border-white/10 sm:block" />
      <div className="pointer-events-none absolute right-16 top-16 hidden h-28 w-28 rounded-full border border-white/10 sm:block" />

      <div className="pointer-events-none absolute bottom-0 right-0 hidden translate-x-8 translate-y-8 opacity-[0.08] sm:block">
        <Icon name="users" size={190} />
      </div>

      <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="min-w-0">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-indigo-50 backdrop-blur-md">
            <Icon name="users" size={14} />
            PEOPLE & COLLABORATION
          </div>

          <h2 className="break-words text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
            {title}
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-indigo-100 sm:text-base">
            {subtitle}
          </p>
        </div>

        {actions && (
          <div className="relative flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}

function StatCard({ icon, label, value, description, tint = 'indigo' }) {
  const styles = {
    indigo: 'bg-indigo-50 text-indigo-600',
    violet: 'bg-violet-50 text-violet-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
  };

  return (
    <GlassPanel className="group p-4 transition duration-200 hover:-translate-y-1 hover:shadow-[0_16px_35px_rgba(79,70,229,0.10)] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-2xl ${styles[tint]} transition duration-200 group-hover:scale-105`}
        >
          <Icon name={icon} size={20} />
        </div>
        <span className="text-[10px] font-bold tracking-wider text-slate-400">
          {label}
        </span>
      </div>

      <div className="mt-4 text-2xl font-bold tabular-nums tracking-tight text-slate-800">
        {value}
      </div>

      <p className="mt-1 text-xs text-slate-400">{description}</p>
    </GlassPanel>
  );
}

function TeamForm({ team, onClose, onSaved }) {
  const toast = useToast();

  const [depts, setDepts] = useState([]);
  const [leaders, setLeaders] = useState(null);
  const [emps, setEmps] = useState(null);

  const [f, setF] = useState({
    name: team?.name || '',
    description: team?.description || '',
    department: team?.department?._id || '',
    leader: team?.leader?._id || '',
  });

  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    api.get('/departments')
      .then((r) => setDepts(r.data.data || r.data))
      .catch(() => {});

    api.get('/employees', {
      params: {
        role: 'team_leader',
        status: 'active',
        limit: 500,
      },
    })
      .then((r) => setLeaders(r.data.data))
      .catch(() => setLeaders([]));

    if (!team) {
      api.get('/employees', {
        params: {
          role: 'employee',
          status: 'active',
          limit: 500,
        },
      })
        .then((r) => setEmps(r.data.data))
        .catch(() => setEmps([]));
    }
  }, []);

  const toggle = (id) => {
    setSel((s) =>
      s.includes(id)
        ? s.filter((x) => x !== id)
        : [...s, id]
    );
  };

  const shown = (emps || []).filter((u) =>
    !q || u.name.toLowerCase().includes(q.toLowerCase())
  );

  const submit = async (e) => {
    e.preventDefault();

    if (!team && sel.length < MIN) {
      return toast(`Select at least ${MIN} employees`, 'err');
    }

    setBusy(true);

    try {
      const body = {
        ...f,
        department: f.department || undefined,
        leader: f.leader || undefined,
      };

      if (team) {
        await api.put(`/teams/${team._id}`, {
          name: f.name,
          description: f.description,
          department: f.department || null,
        });
      } else {
        await api.post('/teams', {
          ...body,
          members: sel,
        });
      }

      toast(team ? 'Team updated' : 'Team created');
      onSaved();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      wide
      title={team ? 'Edit team details' : 'Create a new team'}
      onClose={onClose}
    >
      <div className="mb-5 rounded-2xl border border-indigo-100/70 bg-gradient-to-r from-indigo-50 via-violet-50 to-purple-50 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200">
            <Icon name="users" size={20} />
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-800">
              {team ? 'Update your workspace group' : 'Bring people together'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {team
                ? 'Update the details and department.'
                : 'Organize employees and assign a Team Leader.'}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <Field label="Team name">
          <input
            className="input"
            required
            minLength={2}
            maxLength={100}
            placeholder="e.g. Development Team"
            value={f.name}
            onChange={(e) =>
              setF({ ...f, name: e.target.value })
            }
          />
        </Field>

        <Field label="Department">
          <select
            className="input"
            value={f.department}
            onChange={(e) =>
              setF({ ...f, department: e.target.value })
            }
          >
            <option value="">None</option>
            {depts.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="md:col-span-2">
          <Field label="Description">
            <textarea
              className="input"
              rows={3}
              maxLength={1000}
              placeholder="Describe the group's responsibilities..."
              value={f.description}
              onChange={(e) =>
                setF({ ...f, description: e.target.value })
              }
            />
          </Field>
        </div>

        {!team && (
          <>
            <div className="md:col-span-2">
              <Field
                label="Team Leader"
                hint="Only active users with the Team Leader role from your company are listed."
              >
                <select
                  className="input"
                  value={f.leader}
                  onChange={(e) =>
                    setF({ ...f, leader: e.target.value })
                  }
                  disabled={leaders == null}
                >
                  <option value="">
                    {leaders == null ? 'Loading…' : 'Assign later'}
                  </option>

                  {(leaders || []).map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="md:col-span-2">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-700">
                    Select employees
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Choose people to include in this group.
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    sel.length >= MIN
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-amber-50 text-amber-600'
                  }`}
                >
                  {sel.length} selected · min {MIN}
                </span>
              </div>

              <div className="relative mb-2">
                <Icon
                  name="search"
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  className="input pl-9"
                  placeholder="Search employees..."
                  aria-label="Search employees"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>

              <div className="max-h-56 space-y-1 overflow-auto rounded-xl border border-slate-100 bg-slate-50/70 p-2">
                {emps == null ? (
                  <Spinner label="Loading employees…" />
                ) : shown.length === 0 ? (
                  <div className="p-5 text-center text-sm text-slate-400">
                    No employees available
                  </div>
                ) : (
                  shown.map((u) => (
                    <label
                      key={u._id}
                      className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-2 transition hover:bg-white"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-indigo-600"
                        checked={sel.includes(u._id)}
                        onChange={() => toggle(u._id)}
                      />

                      <Avatar name={u.name} size={30} />

                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
                        {u.name}
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          {u.employeeId}
                        </span>
                      </span>

                      {(u.teams || []).length > 0 && (
                        <span
                          className="chip shrink-0"
                          title={(u.teams || []).map((t) => t.name).join(', ')}
                        >
                          in {u.teams.length} group
                          {u.teams.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </label>
                  ))
                )}
              </div>
            </div>
          </>
        )}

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
            <Icon name="check" size={15} />
            {busy
              ? 'Saving…'
              : team
                ? 'Save changes'
                : 'Create team'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TeamList() {
  const { user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const manage = can('teams.manage') || can('org.manage');

  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');

  const load = useCallback(() => {
    return api.get('/teams')
      .then((r) => setRows(r.data.data))
      .catch((e) => {
        toast(errMsg(e), 'err');
        setRows([]);
      });
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const del = async (t) => {
    if (
      await confirm({
        title: `Delete "${t.name}"?`,
        message: 'Members stay in the company but are removed from this team.',
        danger: true,
        confirmText: 'Delete team',
      })
    ) {
      try {
        await api.delete(`/teams/${t._id}`);
        toast('Team deleted');
        load();
      } catch (e) {
        toast(errMsg(e), 'err');
      }
    }
  };

  const shown = (rows || []).filter((t) =>
    !q || t.name.toLowerCase().includes(q.toLowerCase())
  );

  const totalMembers = (rows || []).reduce(
    (sum, t) => sum + (t.memberCount || 0),
    0
  );

  const withLeader = (rows || []).filter((t) => t.leader).length;

  const heroTitle = manage
    ? 'Bring people together'
    : user.role === 'team_leader'
      ? 'Your teams, connected'
      : 'Your team workspace';

  const heroSubtitle = manage
    ? 'Create groups, coordinate departments and keep everyone moving in the same direction.'
    : 'Find your groups, connect with colleagues and stay up to date with your team.';

  return (
    <Page
      title="Team Management"
      subtitle="Your people, groups and collaboration workspace."
    >
      <div className="space-y-5">
        <TeamHero
          title={heroTitle}
          subtitle={heroSubtitle}
          actions={
            manage && (
              <button
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 shadow-lg transition hover:-translate-y-0.5 hover:bg-indigo-50"
                onClick={() => setForm({})}
              >
                <Icon name="plus" size={16} />
                Create team
              </button>
            )
          }
        />

        {rows != null && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard
              icon="users"
              label="GROUPS"
              value={rows.length}
              description="Total teams"
              tint="indigo"
            />

            <StatCard
              icon="user"
              label="PEOPLE"
              value={totalMembers}
              description="Team memberships"
              tint="violet"
            />

            <div className="col-span-2 sm:col-span-1">
              <StatCard
                icon="award"
                label="LEADERSHIP"
                value={withLeader}
                description="Groups with a leader"
                tint="emerald"
              />
            </div>
          </div>
        )}

        <GlassPanel className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800">
                Explore your teams
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                View members, leadership and department information.
              </p>
            </div>

            {rows?.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Icon
                  name="search"
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  className="input pl-9"
                  placeholder="Search by team name..."
                  aria-label="Search teams"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
            )}
          </div>
        </GlassPanel>

        {rows == null ? (
          <GlassPanel className="flex min-h-48 items-center justify-center p-8">
            <Spinner label="Loading teams…" />
          </GlassPanel>
        ) : shown.length === 0 ? (
          <GlassPanel className="p-6 sm:p-10">
            <EmptyState
              icon="users"
              title={q ? 'No matching teams' : 'No teams yet'}
              hint={
                manage
                  ? 'Create your first team to start organising work.'
                  : 'You have not been added to a team.'
              }
            />
          </GlassPanel>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((t) => (
              <div
                key={t._id}
                className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/85 p-4 shadow-[0_5px_22px_rgba(15,23,42,0.045)] transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-[0_16px_35px_rgba(79,70,229,0.11)] sm:p-5"
              >
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-500" />

                <div className="flex items-start justify-between gap-3 pt-1">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200/60 transition group-hover:scale-105">
                      <Icon name="users" size={20} />
                    </div>

                    <div className="min-w-0">
                      <Link
                        to={`/teams/${t._id}`}
                        className="block break-words text-base font-bold text-slate-800 transition hover:text-indigo-600"
                      >
                        {t.name}
                      </Link>

                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {t.department?.name || 'General department'}
                      </p>
                    </div>
                  </div>

                  <span className="shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-600">
                    {t.memberCount || 0}{' '}
                    <span className="font-medium">members</span>
                  </span>
                </div>

                <p className="mt-4 line-clamp-2 min-h-10 text-sm leading-relaxed text-slate-500">
                  {t.description || 'No description provided for this team.'}
                </p>

                <div className="mt-4 rounded-xl bg-slate-50/80 p-3">
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Leadership
                  </div>

                  {t.leader ? (
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={t.leader.name} size={32} />

                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-700">
                          {t.leader.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          Assigned leader
                        </div>
                      </div>

                      <span className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                        <Icon name="check" size={14} />
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600">
                      <Icon name="alert" size={14} />
                      No leader assigned
                    </span>
                  )}
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <Link
                    to={`/teams/${t._id}`}
                    className="btn-primary btn-sm flex-1 justify-center"
                  >
                    <Icon name="eye" size={14} />
                    View details
                  </Link>

                  {manage && (
                    <>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => setForm(t)}
                        title="Edit team"
                        aria-label={`Edit ${t.name}`}
                      >
                        <Icon name="edit" size={14} />
                      </button>

                      <button
                        className="btn-ghost btn-sm text-rose-500 hover:bg-rose-50"
                        onClick={() => del(t)}
                        title="Delete team"
                        aria-label={`Delete ${t.name}`}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {form && (
          <TeamForm
            team={form._id ? form : null}
            onClose={() => setForm(null)}
            onSaved={() => {
              setForm(null);
              load();
            }}
          />
        )}
      </div>
    </Page>
  );
}

export function TeamDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [leaderOpen, setLeaderOpen] = useState(false);
  const [pw, setPw] = useState(null);

  const load = useCallback(() => {
    return api.get(`/teams/${id}/detail`)
      .then((r) => setD(r.data))
      .catch((e) => {
        toast(errMsg(e), 'err');
        nav('/teams');
      });
  }, [id, nav, toast]);

  useEffect(() => {
    load();
  }, [load]);

  if (!d) {
    return (
      <Page
        title="Team overview"
        subtitle="Loading your workspace information."
      >
        <GlassPanel className="flex min-h-48 items-center justify-center p-8">
          <Spinner label="Loading team…" />
        </GlassPanel>
      </Page>
    );
  }

  const { team, members, canManage } = d;
  const tlOn = !!user.tenant?.settings?.allowTeamLeaderPasswordReset;

  const act = async (fn, ok) => {
    try {
      await fn();

      if (ok) toast(ok);

      await load();
      return true;
    } catch (e) {
      toast(errMsg(e), 'err');
      return false;
    }
  };

  const remove = async (m) => {
    if (
      await confirm({
        title: `Remove ${m.name}?`,
        message:
          members.length <= MIN
            ? `The team will have fewer than ${MIN} members.`
            : 'They will no longer be part of this team.',
        danger: true,
        confirmText: 'Remove',
      })
    ) {
      await act(async () => {
        const r = await api.delete(
          `/teams/${id}/members/${m._id}`
        );

        if (r.data.warning) {
          toast(r.data.warning, 'err');
        }
      }, 'Member removed');
    }
  };

  const reset = async (m) => {
    if (
      !(await confirm({
        title: `Reset password for ${m.name}?`,
        message:
          'A temporary password is generated and all their sessions are signed out.',
        confirmText: 'Reset password',
      }))
    ) {
      return;
    }

    try {
      const r = await api.post(
        `/employees/${m._id}/reset-password`
      );

      setPw({
        name: m.name,
        pw: r.data.temporaryPassword,
      });
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Team overview"
      subtitle="People, leadership and activity information."
    >
      <div className="space-y-5">
        <TeamHero
          title={team.name}
          subtitle={
            team.description ||
            'Coordinate your people, review members and keep work moving together.'
          }
          actions={
            <>
              <Link
                to="/teams"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <Icon
                  name="chevron"
                  size={14}
                  className="rotate-180"
                />
                Back
              </Link>

              {canManage && (
                <>
                  <button
                    className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                    onClick={() => setEdit(true)}
                  >
                    <Icon name="edit" size={15} />
                    Edit
                  </button>

                  <button
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-sm font-bold text-indigo-700 shadow-lg transition hover:bg-indigo-50"
                    onClick={() => setAdding(true)}
                  >
                    <Icon name="user-plus" size={15} />
                    Add members
                  </button>
                </>
              )}
            </>
          }
        />

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <GlassPanel className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Icon name="award" size={19} />
              </div>

              <span className="text-[10px] font-bold tracking-wider text-slate-400">
                LEADERSHIP
              </span>
            </div>

            <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Team Leader
            </div>

            {team.leader ? (
              <div className="mt-2 flex min-w-0 items-center gap-3">
                <Avatar name={team.leader.name} size={38} />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-slate-800">
                    {team.leader.name}
                  </div>
                  <div className="truncate text-xs text-slate-400">
                    {team.leader.email}
                  </div>
                </div>

                <Badge value="Active" />
              </div>
            ) : (
              <div className="mt-2 text-sm font-semibold text-amber-600">
                Not assigned
              </div>
            )}

            {canManage && (
              <button
                className="btn-ghost btn-sm mt-4 w-full justify-center"
                onClick={() => setLeaderOpen(true)}
              >
                <Icon name="award" size={14} />
                {team.leader ? 'Change leader' : 'Assign leader'}
              </button>
            )}
          </GlassPanel>

          <GlassPanel className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Icon name="building" size={19} />
              </div>

              <span className="text-[10px] font-bold tracking-wider text-slate-400">
                ORGANIZATION
              </span>
            </div>

            <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Department
            </div>

            <div className="mt-2 break-words text-lg font-bold text-slate-800">
              {team.department?.name || '—'}
            </div>

            <p className="mt-1 text-xs text-slate-400">
              Department assigned to this group
            </p>
          </GlassPanel>

          <GlassPanel className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Icon name="users" size={19} />
              </div>

              <span className="text-[10px] font-bold tracking-wider text-slate-400">
                TEAM SIZE
              </span>
            </div>

            <div className="mt-4 text-2xl font-bold tabular-nums text-slate-800">
              {members.length}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              Current team members
            </div>

            {members.length < MIN && (
              <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-600">
                <Icon name="alert" size={14} />
                Below the recommended minimum of {MIN}
              </div>
            )}
          </GlassPanel>
        </div>

        <GlassPanel className="overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon name="users" size={17} />
                </span>
                People in this group
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Employees currently assigned here.
              </p>
            </div>

            <span className="self-start rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-600 sm:self-auto">
              {members.length} members
            </span>
          </div>

          {members.length === 0 ? (
            <div className="p-6 sm:p-10">
              <EmptyState
                icon="users"
                title="No members"
                hint="Add employees to this team."
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100/80 px-4 sm:px-5">
              {members.map((m) => (
                <li
                  key={m._id}
                  className="flex min-w-0 flex-wrap items-center gap-3 py-4"
                >
                  <Avatar name={m.name} size={42} />

                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-slate-800">
                        {m.name}
                      </span>

                      {team.leader?._id === m._id && (
                        <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-600">
                          TEAM LEADER
                        </span>
                      )}
                    </div>

                    <div className="mt-1 truncate text-xs text-slate-400">
                      {m.designation?.name || 'Employee'} · {m.email}
                    </div>

                    {(m.teams || []).filter((t) => t._id !== id).length >
                      0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.teams
                          .filter((t) => t._id !== id)
                          .map((t) => (
                            <Link
                              key={t._id}
                              to={`/teams/${t._id}`}
                              className="rounded-lg bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-600 transition hover:bg-indigo-100"
                            >
                              Also in {t.name}
                            </Link>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canResetUI(user, m, tlOn) && (
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => reset(m)}
                      >
                        <Icon name="key" size={14} />
                        <span className="hidden sm:inline">
                          Reset password
                        </span>
                      </button>
                    )}

                    {canManage && (
                      <button
                        className="btn-ghost btn-sm text-rose-500 hover:bg-rose-50"
                        onClick={() => remove(m)}
                      >
                        <Icon name="x" size={14} />
                        <span className="hidden sm:inline">Remove</span>
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        {team.history && team.history.length > 0 && (
          <GlassPanel className="p-4 sm:p-5">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-800">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Icon name="history" size={17} />
              </span>
              Recent activity
            </h2>

            <ul className="timeline">
              {[...team.history].reverse().map((h, i) => (
                <li key={i}>
                  <div className="text-sm text-slate-700">
                    <b>{h.byName}</b> {HIST[h.action] || h.action}
                    {h.userName ? (
                      <>
                        {' — '}
                        <b>{h.userName}</b>
                      </>
                    ) : null}
                    {h.note ? (
                      <span className="text-slate-500">
                        {' '}({h.note})
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-1 text-xs text-slate-400">
                    {fmtDateTime(h.at)}
                  </div>
                </li>
              ))}
            </ul>
          </GlassPanel>
        )}

        {edit && (
          <TeamForm
            team={team}
            onClose={() => setEdit(false)}
            onSaved={() => {
              setEdit(false);
              load();
            }}
          />
        )}

        {adding && (
          <AddMembers
            teamId={id}
            existing={members.map((m) => m._id)}
            onClose={() => setAdding(false)}
            onSaved={() => {
              setAdding(false);
              load();
            }}
          />
        )}

        {leaderOpen && (
          <LeaderModal
            team={team}
            onClose={() => setLeaderOpen(false)}
            onSave={async (leaderId) => {
              const success = await act(
                () => api.put(`/teams/${id}/leader`, { leaderId }),
                'Team Leader updated'
              );

              if (success) {
                setLeaderOpen(false);
              }
            }}
          />
        )}

        {pw && (
          <Modal
            title="Temporary password"
            onClose={() => setPw(null)}
          >
            <div className="mb-4 flex items-center gap-3 rounded-xl bg-emerald-50 p-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                <Icon name="check-circle" size={20} />
              </div>

              <div>
                <div className="text-sm font-bold text-emerald-800">
                  Password reset successful
                </div>
                <div className="text-xs text-emerald-600">
                  For {pw.name}
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-600">
              New password (shown once):
            </p>

            <code className="mt-2 block select-all break-all rounded-xl bg-slate-900 p-4 text-center text-lg font-bold tracking-wide text-white">
              {pw.pw}
            </code>

            <p className="mt-3 text-xs text-slate-500">
              They must change it at next login.
            </p>
          </Modal>
        )}
      </div>
    </Page>
  );
}

function AddMembers({ teamId, existing, onClose, onSaved }) {
  const toast = useToast();

  const [emps, setEmps] = useState(null);
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/employees', {
      params: {
        role: 'employee',
        status: 'active',
        limit: 500,
      },
    })
      .then((r) =>
        setEmps(
          r.data.data.filter((u) => !existing.includes(u._id))
        )
      )
      .catch(() => setEmps([]));
  }, []);

  const go = async () => {
    if (!sel.length) return;

    setBusy(true);

    try {
      await api.post(`/teams/${teamId}/members`, {
        userIds: sel,
      });

      toast('Members added');
      onSaved();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add people" onClose={onClose}>
      <div className="mb-4 rounded-xl border border-indigo-100/70 bg-gradient-to-r from-indigo-50 to-violet-50 p-3">
        <div className="flex items-center gap-2">
          <Icon
            name="user-plus"
            size={18}
            className="text-indigo-600"
          />

          <div>
            <div className="text-sm font-bold text-slate-800">
              Grow your group
            </div>
            <div className="text-xs text-slate-500">
              Select active employees to add.
            </div>
          </div>
        </div>
      </div>

      <div className="max-h-72 space-y-1 overflow-auto rounded-xl border border-slate-100 bg-slate-50/70 p-2">
        {emps == null ? (
          <Spinner label="Loading…" />
        ) : emps.length === 0 ? (
          <div className="p-5 text-center text-sm text-slate-400">
            Everyone is already in this team
          </div>
        ) : (
          emps.map((u) => (
            <label
              key={u._id}
              className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-2 transition hover:bg-white"
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-indigo-600"
                checked={sel.includes(u._id)}
                onChange={() =>
                  setSel((s) =>
                    s.includes(u._id)
                      ? s.filter((x) => x !== u._id)
                      : [...s, u._id]
                  )
                }
              />

              <Avatar name={u.name} size={30} />

              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
                {u.name}
              </span>

              {(u.teams || []).length > 0 && (
                <span className="chip shrink-0">
                  also in {u.teams.map((t) => t.name).join(', ')}
                </span>
              )}
            </label>
          ))
        )}
      </div>

      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <button
          className="btn-ghost justify-center"
          onClick={onClose}
        >
          Cancel
        </button>

        <button
          className="btn-primary justify-center"
          disabled={!sel.length || busy}
          onClick={go}
        >
          <Icon name="user-plus" size={15} />
          {busy ? 'Adding…' : `Add ${sel.length || ''} selected`}
        </button>
      </div>
    </Modal>
  );
}

function LeaderModal({ team, onClose, onSave }) {
  const [leaders, setLeaders] = useState(null);
  const [v, setV] = useState(team.leader?._id || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/employees', {
      params: {
        role: 'team_leader',
        status: 'active',
        limit: 500,
      },
    })
      .then((r) => setLeaders(r.data.data))
      .catch(() => setLeaders([]));
  }, []);

  const submit = async () => {
    setBusy(true);

    try {
      await onSave(v || null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={team.leader ? 'Change team leader' : 'Assign team leader'}
      onClose={onClose}
    >
      <div className="mb-4 rounded-xl border border-violet-100 bg-gradient-to-r from-violet-50 to-indigo-50 p-3">
        <div className="flex items-center gap-2">
          <Icon
            name="award"
            size={18}
            className="text-violet-600"
          />

          <div className="text-sm font-semibold text-violet-800">
            Leadership assignment
          </div>
        </div>

        <p className="mt-1 text-xs text-violet-600">
          Choose an active Team Leader from your company.
        </p>
      </div>

      <Field
        label="Team Leader"
        hint="Only active Team Leaders of your company can be assigned."
      >
        <select
          className="input"
          value={v}
          onChange={(e) => setV(e.target.value)}
          disabled={leaders == null}
        >
          <option value="">
            {leaders == null
              ? 'Loading…'
              : team.leader
                ? 'Remove leader'
                : 'Select a Team Leader'}
          </option>

          {(leaders || []).map((u) => (
            <option key={u._id} value={u._id}>
              {u.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <button
          className="btn-ghost justify-center"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>

        <button
          className="btn-primary justify-center"
          disabled={
            leaders == null ||
            busy ||
            v === (team.leader?._id || '')
          }
          onClick={submit}
        >
          <Icon name="check" size={15} />
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </Modal>
  );
}

export default TeamList;
