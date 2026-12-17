
import { useEffect, useMemo, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import {
  Page, Table, Badge, Modal, Field, Stat, ProgressBar, EmptyState,
  Skeleton, useToast, useConfirm, fmtDate, money, toInputDate
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const DAY = 864e5;
const COLS = [['todo', 'To do'], ['in_progress', 'In progress'], ['review', 'In review'], ['done', 'Done']];
const PCOL = { low: 'slate', medium: 'blue', high: 'amber', urgent: 'rose' };
const nm = (x) => x?.name || '—';
const blockedBy = (t, byId) =>
  (t.dependsOn || []).map((d) => byId[d?._id || d]).filter((x) => x && x.status !== 'done');

const panel = 'rounded-2xl border border-white/70 bg-white/75 shadow-[0_8px_30px_rgba(79,70,229,0.07)] backdrop-blur-xl';
const softPanel = 'rounded-2xl border border-indigo-100/70 bg-gradient-to-br from-white/90 to-indigo-50/50 shadow-sm';
const heading = 'text-base font-bold tracking-tight text-slate-800';
const muted = 'text-sm text-slate-500';
const sectionIcon = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20';

/* ---------------- Kanban ---------------- */
export function Kanban({ tasks, reload, onOpen }) {
  const toast = useToast();
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);

  const byId = useMemo(
    () => Object.fromEntries(tasks.map((t) => [t._id, t])),
    [tasks]
  );

  const drop = async (status) => {
    setOver(null);
    const t = tasks.find((x) => x._id === drag);
    setDrag(null);

    if (!t || t.status === status) return;

    if (status === 'review' || status === 'done') {
      toast(
        status === 'review'
          ? 'Open the task and use "Submit work" to send it for review'
          : 'Only the assigner can approve a task as done',
        'err'
      );
      if (status === 'review') onOpen(t);
      return;
    }

    if (t.status === 'review' || t.status === 'done') {
      return toast('This task is already submitted or completed', 'err');
    }

    try {
      await api.put(`/tasks/${t._id}`, { status });
      reload();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const columnStyle = {
    todo: 'from-slate-100/80 to-slate-50/70',
    in_progress: 'from-indigo-100/70 to-blue-50/60',
    review: 'from-amber-100/70 to-orange-50/60',
    done: 'from-emerald-100/70 to-green-50/60'
  };

  const dotStyle = {
    todo: 'bg-slate-400',
    in_progress: 'bg-indigo-500',
    review: 'bg-amber-500',
    done: 'bg-emerald-500'
  };

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {COLS.map(([k, label]) => {
        const list = tasks.filter((t) => t.status === k);

        return (
          <div
            key={k}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(k);
            }}
            onDragLeave={() => setOver((o) => (o === k ? null : o))}
            onDrop={() => drop(k)}
            className={`min-w-0 rounded-2xl border p-3 transition-all duration-200 ${
              over === k
                ? 'border-indigo-400 bg-indigo-50/80 shadow-lg shadow-indigo-500/10'
                : 'border-slate-200/70 bg-white/55'
            }`}
          >
            <div className={`mb-3 flex items-center justify-between rounded-xl bg-gradient-to-r ${columnStyle[k]} px-3 py-3`}>
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${dotStyle[k]}`} />
                <span className="text-sm font-bold text-slate-700">{label}</span>
              </div>
              <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-white/80 px-2 text-xs font-bold text-slate-600 shadow-sm">
                {list.length}
              </span>
            </div>

            <div className="min-h-[100px] space-y-3">
              {list.map((t) => {
                const b = blockedBy(t, byId);

                return (
                  <div
                    key={t._id}
                    draggable
                    onDragStart={() => setDrag(t._id)}
                    onDragEnd={() => {
                      setDrag(null);
                      setOver(null);
                    }}
                    onClick={() => onOpen(t)}
                    onKeyDown={(e) => e.key === 'Enter' && onOpen(t)}
                    role="button"
                    tabIndex={0}
                    className="group cursor-pointer rounded-xl border border-slate-200/70 bg-white p-3 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-500/10 active:cursor-grabbing"
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold leading-5 text-slate-800 group-hover:text-indigo-700">
                        {t.title}
                      </span>
                      <Badge value={t.priority} />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Icon name="user" size={12} />
                        {nm(t.assignee)}
                      </span>
                      {t.dueDate && (
                        <span className="inline-flex items-center gap-1">
                          <Icon name="calendar" size={12} />
                          {fmtDate(t.dueDate)}
                        </span>
                      )}
                      {t.recurrence?.freq && <span>↻ {t.recurrence.freq}</span>}
                    </div>

                    {b.length > 0 && (
                      <div className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-700">
                        <Icon name="link" size={12} inline /> Blocked by {b.map((x) => x.title).join(', ')}
                      </div>
                    )}

                    <div className="mt-3">
                      <ProgressBar
                        value={t.status === 'done' ? 100 : t.progress || 0}
                        done={t.status === 'done'}
                      />
                    </div>
                  </div>
                );
              })}

              {!list.length && (
                <div className="flex min-h-[90px] items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-white/30 text-xs text-slate-400">
                  <span className="flex items-center gap-2">
                    <Icon name="plus" size={13} /> Drop tasks here
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Gantt chart ---------------- */
export function Gantt({ project, tasks }) {
  const rows = tasks.filter((t) => t.dueDate || t.startDate);

  if (!rows.length) {
    return (
      <div className={panel}>
        <EmptyState
          icon="activity"
          title="Nothing to chart yet"
          hint="Give tasks a start date and a deadline to see the project timeline."
        />
      </div>
    );
  }

  const s = (t) => new Date(t.startDate || t.createdAt || t.dueDate).getTime();
  const e = (t) => Math.max(s(t) + DAY, new Date(t.dueDate || t.startDate).getTime());
  const ms = (project.milestones || []).filter((m) => m.dueDate);
  const all = [
    ...rows.flatMap((t) => [s(t), e(t)]),
    ...ms.map((m) => new Date(m.dueDate).getTime()),
    Date.now()
  ];

  const min = Math.min(...all) - 2 * DAY;
  const max = Math.max(...all) + 2 * DAY;
  const span = max - min;
  const W = 1000;
  const RH = 42;
  const x = (t) => ((t - min) / span) * W;
  const idx = Object.fromEntries(rows.map((t, i) => [t._id, i]));
  const ticks = [];

  for (
    let d = new Date(min);
    d.getTime() < max;
    d = new Date(d.getTime() + Math.max(1, Math.round(span / DAY / 8)) * DAY)
  ) {
    ticks.push(new Date(d));
  }

  const color = {
    todo: '#94a3b8',
    in_progress: '#6366f1',
    review: '#f59e0b',
    done: '#10b981'
  };

  return (
    <div className={`${panel} overflow-x-auto !p-0`}>
      <div className="min-w-[760px] p-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className={heading}>Project timeline</h3>
            <p className="text-xs text-slate-500">Task schedules and dependencies</p>
          </div>
          <Badge value={`${rows.length} scheduled tasks`} />
        </div>

        <div className="grid" style={{ gridTemplateColumns: '210px 1fr' }}>
          <div className="border-b border-slate-200/70 px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-400">
            Task
          </div>
          <div className="relative h-10 border-b border-slate-200/70">
            {ticks.map((d, i) => (
              <span
                key={i}
                className="absolute top-3 whitespace-nowrap text-[10px] font-medium text-slate-400"
                style={{ left: `${(x(d.getTime()) / W) * 100}%` }}
              >
                {d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
              </span>
            ))}
          </div>

          <div>
            {rows.map((t) => (
              <div
                key={t._id}
                className="flex items-center truncate border-b border-slate-100/80 px-3 text-sm font-medium text-slate-700"
                style={{ height: RH }}
                title={t.title}
              >
                {t.title}
              </div>
            ))}
          </div>

          <div className="relative" style={{ height: RH * rows.length }}>
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox={`0 0 ${W} ${RH * rows.length}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {ticks.map((d, i) => (
                <line
                  key={i}
                  x1={x(d.getTime())}
                  x2={x(d.getTime())}
                  y1="0"
                  y2={RH * rows.length}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}

              <line
                x1={x(Date.now())}
                x2={x(Date.now())}
                y1="0"
                y2={RH * rows.length}
                stroke="#ef4444"
                strokeWidth="2"
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
              />

              {rows.map((t) =>
                (t.dependsOn || []).map((d) => {
                  const a = idx[d?._id || d];
                  if (a == null) return null;

                  const y1 = a * RH + RH / 2;
                  const y2 = idx[t._id] * RH + RH / 2;
                  const x1 = x(e(rows[a]));
                  const x2 = x(s(t));

                  return (
                    <path
                      key={t._id + d}
                      d={`M${x1} ${y1} C${x1 + 30} ${y1} ${x2 - 30} ${y2} ${x2} ${y2}`}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })
              )}

              {rows.map((t, i) => {
                const w = Math.max(6, x(e(t)) - x(s(t)));
                const pct = t.status === 'done' ? 100 : t.progress || 0;

                return (
                  <g key={t._id}>
                    <rect
                      x={x(s(t))}
                      y={i * RH + 10}
                      width={w}
                      height={22}
                      rx="7"
                      fill={color[t.status]}
                      opacity="0.2"
                    />
                    <rect
                      x={x(s(t))}
                      y={i * RH + 10}
                      width={(w * pct) / 100}
                      height={22}
                      rx="7"
                      fill={color[t.status]}
                    />
                  </g>
                );
              })}

              {ms.map((m) => {
                const cx = x(new Date(m.dueDate).getTime());
                return (
                  <polygon
                    key={m._id}
                    points={`${cx},2 ${cx + 6},10 ${cx},18 ${cx - 6},10`}
                    fill={m.done ? '#10b981' : '#8b5cf6'}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          {COLS.map(([k, l]) => (
            <span key={k} className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-full" style={{ background: color[k] }} />
              {l}
            </span>
          ))}
          <span>◆ Milestone</span>
          <span className="text-amber-600">— Dependency</span>
          <span className="text-rose-500">┆ Today</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Milestones ---------------- */
export function Milestones({ project, canEdit, tasks, reload }) {
  const toast = useToast();
  const [f, setF] = useState(null);
  const confirm = useConfirm();

  const save = async (e) => {
    e.preventDefault();
    try {
      f._id
        ? await api.put(`/projects/${project._id}/milestones/${f._id}`, f)
        : await api.post(`/projects/${project._id}/milestones`, f);
      setF(null);
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const toggle = async (m) => {
    try {
      await api.put(`/projects/${project._id}/milestones/${m._id}`, { done: !m.done });
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const del = async (m) => {
    if (!(await confirm({ title: 'Delete milestone?' }))) return;
    try {
      await api.delete(`/projects/${project._id}/milestones/${m._id}`);
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const ms = project.milestones || [];
  const completed = ms.filter((m) => m.done).length;

  return (
    <div className="space-y-4">
      <div className={`${softPanel} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex items-center gap-3">
          <div className={sectionIcon}><Icon name="flag" size={19} /></div>
          <div>
            <h3 className={heading}>Project milestones</h3>
            <p className={muted}>{completed} of {ms.length} milestones completed</p>
          </div>
        </div>
        {canEdit && (
          <button className="btn-primary" onClick={() => setF({ title: '', dueDate: '' })}>
            <Icon name="plus" size={16} /> Add milestone
          </button>
        )}
      </div>

      {!ms.length ? (
        <div className={panel}>
          <EmptyState icon="flag" title="No milestones yet" hint="Break this project into smaller stages." />
        </div>
      ) : (
        <div className="space-y-3">
          {ms.map((m) => {
            const mt = tasks.filter((t) => t.milestone === m._id);
            const pct = mt.length
              ? Math.round((mt.filter((t) => t.status === 'done').length / mt.length) * 100)
              : m.done ? 100 : 0;

            return (
              <div key={m._id} className={`${panel} flex flex-wrap items-center gap-4 p-4 transition-all hover:shadow-md`}>
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-indigo-600"
                  checked={m.done}
                  disabled={!canEdit}
                  onChange={() => toggle(m)}
                  aria-label="Mark done"
                />
                <div className="min-w-0 flex-1">
                  <div className={`font-semibold ${m.done ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                    {m.title}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Icon name="calendar" size={12} /> Due {fmtDate(m.dueDate)}</span>
                    <span className="flex items-center gap-1"><Icon name="check-square" size={12} /> {mt.length} tasks</span>
                  </div>
                </div>
                <div className="w-full sm:w-32">
                  <ProgressBar value={pct} done={m.done} />
                </div>
                {canEdit && (
                  <div className="flex gap-1">
                    <button className="btn-ghost btn-sm" onClick={() => setF({ ...m, dueDate: toInputDate(m.dueDate) })}>Edit</button>
                    <button className="btn-ghost btn-sm text-rose-500" onClick={() => del(m)}>
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {f && (
        <Modal title={f._id ? 'Edit milestone' : 'New milestone'} onClose={() => setF(null)}>
          <form onSubmit={save} className="space-y-4">
            <Field label="Milestone title">
              <input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </Field>
            <Field label="Due date">
              <input className="input" type="date" value={f.dueDate || ''} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
            </Field>
            <button className="btn-primary w-full">Save milestone</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Budget ---------------- */
export function BudgetPanel({ project, reload }) {
  const toast = useToast();
  const [b, setB] = useState(null);
  const [fin, setFin] = useState(null);
  const [cost, setCost] = useState(null);
  const [link, setLink] = useState(null);

  const load = useCallback(() =>
    api.get(`/projects/${project._id}/budget`)
      .then((r) => {
        setB(r.data);
        setFin({
          budget: r.data.budget,
          hourlyRate: r.data.hourlyRate,
          clientName: r.data.clientName || ''
        });
      })
      .catch(() => {}),
    [project._id]
  );

  useEffect(() => { load(); }, [load]);

  const saveFin = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/projects/${project._id}/finance`, fin);
      toast('Saved');
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const addCost = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/projects/${project._id}/costs`, cost);
      setCost(null);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const mkLink = async () => {
    try {
      const { data } = await api.post(`/projects/${project._id}/client-link`);
      setLink(`${location.origin}${data.path}`);
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const revoke = async () => {
    try {
      await api.delete(`/projects/${project._id}/client-link`);
      setLink(null);
      reload();
      toast('Client link revoked');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  if (!b || !fin) return <Skeleton lines={5} />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total budget" value={money(b.budget)} icon="wallet" />
        <Stat label="Total spent" value={money(b.spent)} sub={`Costs ${money(b.costTotal)} · Labour ${money(b.labourCost)}`} icon="dollar" tint="amber" />
        <Stat label="Remaining" value={b.remaining == null ? '—' : money(b.remaining)} icon="target" tint={b.remaining < 0 ? 'rose' : 'green'} />
        <Stat label="Hours logged" value={b.hours} icon="clock" tint="indigo" />
      </div>

      {b.usedPct != null && (
        <div className={`${panel} p-5`}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className={heading}>Budget utilisation</h3>
              <p className="text-xs text-slate-500">Your project's spending progress</p>
            </div>
            <span className="text-xl font-extrabold text-indigo-600">{b.usedPct}%</span>
          </div>
          <ProgressBar value={Math.min(100, b.usedPct)} />
        </div>
      )}

      <form onSubmit={saveFin} className={`${panel} grid items-end gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4`}>
        <div className="sm:col-span-2 xl:col-span-4">
          <div className="flex items-center gap-3">
            <div className={sectionIcon}><Icon name="sliders" size={18} /></div>
            <div>
              <h3 className={heading}>Financial settings</h3>
              <p className="text-xs text-slate-500">Manage the project budget and client information.</p>
            </div>
          </div>
        </div>
        <Field label="Project budget">
          <input className="input" type="number" min="0" value={fin.budget} onChange={(e) => setFin({ ...fin, budget: e.target.value })} />
        </Field>
        <Field label="Hourly rate">
          <input className="input" type="number" min="0" value={fin.hourlyRate} onChange={(e) => setFin({ ...fin, hourlyRate: e.target.value })} />
        </Field>
        <Field label="Client name">
          <input className="input" value={fin.clientName} onChange={(e) => setFin({ ...fin, clientName: e.target.value })} />
        </Field>
        <button className="btn-primary">Save settings</button>
      </form>

      <div className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div className="flex items-center gap-3">
            <div className={sectionIcon}><Icon name="receipt" size={18} /></div>
            <div>
              <h3 className={heading}>Project expenditure</h3>
              <p className="text-xs text-slate-500">Track project-related costs.</p>
            </div>
          </div>
          <button className="btn-primary btn-sm" onClick={() => setCost({ title: '', amount: '' })}>
            <Icon name="plus" size={14} /> Add cost
          </button>
        </div>
        <div className="p-3 sm:p-4">
          <Table
            rows={b.costs}
            columns={[
              { label: 'Item', key: 'title' },
              { label: 'Date', render: (c) => fmtDate(c.date) },
              { label: 'Amount', render: (c) => <b className="text-slate-800">{money(c.amount)}</b> },
              {
                label: '',
                render: (c) => (
                  <button
                    className="btn-ghost btn-sm text-rose-500"
                    onClick={async () => {
                      try {
                        await api.delete(`/projects/${project._id}/costs/${c._id}`);
                        load();
                      } catch (er) {
                        toast(errMsg(er), 'err');
                      }
                    }}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                )
              }
            ]}
            empty="No costs recorded"
          />
        </div>
      </div>

      {b.byUser.length > 0 && (
        <div className={`${panel} p-5`}>
          <div className="mb-4 flex items-center gap-3">
            <div className={sectionIcon}><Icon name="users" size={18} /></div>
            <div>
              <h3 className={heading}>Team time breakdown</h3>
              <p className="text-xs text-slate-500">Logged hours by team member.</p>
            </div>
          </div>
          <div className="space-y-3">
            {b.byUser.map((u) => (
              <div key={u.user} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50/80 px-3 py-3">
                <span className="text-sm font-medium text-slate-700">{u.user}</span>
                <span className="rounded-lg bg-indigo-50 px-3 py-1 text-sm font-bold text-indigo-700">{u.hours} h</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={`${softPanel} space-y-4 p-5`}>
        <div className="flex items-center gap-3">
          <div className={sectionIcon}><Icon name="globe" size={18} /></div>
          <div>
            <h3 className={heading}>Client portal</h3>
            <p className="text-xs text-slate-500">Share project progress with your client.</p>
          </div>
        </div>
        <p className={muted}>
          Create a read-only progress page containing task titles, status and milestones.
          Anyone with the link can view it. You can revoke access at any time.
        </p>

        {link && (
          <div className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-3">
            <div className="break-all font-mono text-sm text-slate-700">{link}</div>
            <div className="mt-1 text-xs text-amber-700">Copy it now — the link is shown only once.</div>
            <button className="btn-ghost btn-sm mt-2" onClick={() => navigator.clipboard?.writeText(link)}>
              <Icon name="copy" size={13} /> Copy link
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button className="btn-primary btn-sm" onClick={mkLink}>
            <Icon name="link" size={14} />
            {project.clientLinkActive ? 'Generate new link' : 'Create client link'}
          </button>
          {project.clientLinkActive && (
            <button className="btn-ghost btn-sm text-rose-500" onClick={revoke}>Revoke link</button>
          )}
        </div>
      </div>

      {cost && (
        <Modal title="Add project cost" onClose={() => setCost(null)}>
          <form onSubmit={addCost} className="space-y-4">
            <Field label="Description">
              <input className="input" required value={cost.title} onChange={(e) => setCost({ ...cost, title: e.target.value })} />
            </Field>
            <Field label="Amount">
              <input className="input" type="number" min="0.01" step="0.01" required value={cost.amount} onChange={(e) => setCost({ ...cost, amount: e.target.value })} />
            </Field>
            <button className="btn-primary w-full">Add expenditure</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Timesheet ---------------- */
export function Timesheet({ projectId, projects = [] }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);

  const load = useCallback(() =>
    api.get('/timesheets', { params: { project: projectId || undefined } })
      .then((r) => setD(r.data)),
    [projectId]
  );

  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post('/timesheets', {
        ...f,
        project: projectId || f.project,
        minutes: Math.round(+f.hours * 60)
      });
      setF(null);
      load();
      toast('Time logged');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const week = useMemo(() => {
    const since = Date.now() - 7 * DAY;
    return (d?.rows || [])
      .filter((r) => new Date(r.date).getTime() >= since)
      .reduce((s, r) => s + r.minutes, 0);
  }, [d]);

  return (
    <div className="space-y-4">
      <div className={`${softPanel} flex flex-wrap items-center justify-between gap-4 p-4`}>
        <div className="flex items-center gap-3">
          <div className={sectionIcon}><Icon name="clock" size={19} /></div>
          <div>
            <h3 className={heading}>Time tracking</h3>
            <p className="text-xs text-slate-500">Record and review your working hours.</p>
          </div>
        </div>
        <button
          className="btn-primary"
          onClick={() => setF({
            project: projectId || projects[0]?._id || '',
            date: new Date().toISOString().slice(0, 10),
            hours: '',
            note: '',
            billable: true
          })}
        >
          <Icon name="plus" size={16} /> Log time
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`${panel} flex items-center gap-3 p-4`}>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
            <Icon name="calendar" size={20} />
          </div>
          <div>
            <div className="text-xs text-slate-500">Last 7 days</div>
            <div className="text-xl font-extrabold text-slate-800">{(week / 60).toFixed(1)} h</div>
          </div>
        </div>
        <div className={`${panel} flex items-center gap-3 p-4`}>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
            <Icon name="activity" size={20} />
          </div>
          <div>
            <div className="text-xs text-slate-500">Total logged</div>
            <div className="text-xl font-extrabold text-slate-800">{((d?.totalMinutes || 0) / 60).toFixed(1)} h</div>
          </div>
        </div>
      </div>

      <div className={`${panel} overflow-hidden p-3 sm:p-4`}>
        <Table
          rows={d?.rows || []}
          loading={!d}
          columns={[
            { label: 'Date', key: 'date' },
            { label: 'Who', render: (r) => r.user?.name },
            ...(projectId ? [] : [{ label: 'Project', render: (r) => r.project?.name }]),
            { label: 'Task', hideBelow: 'xl', render: (r) => r.task?.title || '—' },
            { label: 'Hours', render: (r) => <b>{(r.minutes / 60).toFixed(2)}</b> },
            { label: 'Note', hideBelow: 'xl', render: (r) => r.note || '—' },
            {
              label: '',
              render: (r) => (
                <button
                  className="btn-ghost btn-sm text-rose-500"
                  onClick={async () => {
                    try {
                      await api.delete(`/timesheets/${r._id}`);
                      load();
                    } catch (er) {
                      toast(errMsg(er), 'err');
                    }
                  }}
                >
                  <Icon name="trash" size={14} />
                </button>
              )
            }
          ]}
          empty="No time logged"
        />
      </div>

      {f && (
        <Modal title="Log working hours" onClose={() => setF(null)}>
          <form onSubmit={save} className="space-y-4">
            {!projectId && (
              <Field label="Project">
                <select className="input" required value={f.project} onChange={(e) => setF({ ...f, project: e.target.value })}>
                  {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <input className="input" type="date" max={new Date().toISOString().slice(0, 10)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
              </Field>
              <Field label="Hours">
                <input className="input" type="number" min="0.1" max="24" step="0.25" required value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
              </Field>
            </div>
            <Field label="What did you work on?">
              <input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" className="accent-indigo-600" checked={f.billable} onChange={(e) => setF({ ...f, billable: e.target.checked })} />
              Billable hours
            </label>
            <button className="btn-primary w-full">Save time entry</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function TimesheetsPage() {
  const [p, setP] = useState([]);

  useEffect(() => {
    api.get('/projects')
      .then((r) => setP(r.data.data || r.data))
      .catch(() => {});
  }, []);

  return (
    <Page title="Timesheets" subtitle="Track your working hours across projects">
      <Timesheet projects={p} />
    </Page>
  );
}

/* ---------------- Project calendar ---------------- */
export function CalendarPage() {
  const [ev, setEv] = useState(null);
  const [m, setM] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    api.get('/projects/calendar').then((r) => setEv(r.data)).catch(() => setEv([]));
  }, []);

  const y = m.getFullYear();
  const mo = m.getMonth();
  const first = new Date(y, mo, 1).getDay();
  const days = new Date(y, mo + 1, 0).getDate();
  const key = (d) => `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const by = (ev || []).reduce((a, e) => {
    (a[e.date] ||= []).push(e);
    return a;
  }, {});

  const tone = {
    task: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    milestone: 'border-violet-200 bg-violet-50 text-violet-700',
    project_end: 'border-rose-200 bg-rose-50 text-rose-700',
    project_start: 'border-emerald-200 bg-emerald-50 text-emerald-700'
  };

  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = new Date().toISOString().slice(0, 10);
  const monthEvents = (ev || []).filter((e) => e.date.startsWith(key(1).slice(0, 7)));

  return (
    <Page
      title="Project calendar"
      subtitle="Task deadlines, milestones and project dates"
      actions={
        <div className="flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/70 p-1 shadow-sm">
          <button className="btn-ghost btn-sm" onClick={() => setM(new Date(y, mo - 1, 1))}>‹</button>
          <span className="min-w-28 text-center text-sm font-bold text-slate-700">
            {m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </span>
          <button className="btn-ghost btn-sm" onClick={() => setM(new Date(y, mo + 1, 1))}>›</button>
        </div>
      }
    >
      {!ev ? (
        <Skeleton lines={6} />
      ) : (
        <>
          <div className={`${panel} hidden overflow-hidden p-3 md:block`}>
            <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold uppercase tracking-wide text-slate-400">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-2">{d}</div>)}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {cells.map((d, i) => (
                <div
                  key={i}
                  className={`min-h-[112px] rounded-xl border p-2 transition-colors ${
                    d && key(d) === today
                      ? 'border-indigo-300 bg-indigo-50/70 shadow-inner'
                      : 'border-slate-100 bg-white/50 hover:border-indigo-100 hover:bg-indigo-50/20'
                  }`}
                >
                  {d && (
                    <>
                      <div className={`mb-2 flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${
                        key(d) === today ? 'bg-indigo-600 text-white' : 'text-slate-500'
                      }`}>
                        {d}
                      </div>
                      <div className="space-y-1">
                        {(by[key(d)] || []).slice(0, 3).map((e, k) => (
                          <div
                            key={k}
                            className={`truncate rounded-lg border px-1.5 py-1 text-[10px] font-medium ${tone[e.type] || 'border-slate-200 bg-slate-50 text-slate-600'}`}
                            title={e.title}
                          >
                            {e.type === 'milestone' ? '◆ ' : ''}{e.title}
                          </div>
                        ))}
                        {(by[key(d)] || []).length > 3 && (
                          <div className="px-1 text-[10px] font-medium text-slate-400">
                            +{by[key(d)].length - 3} more
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            <div className={`${softPanel} p-4`}>
              <div className={heading}>{m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
              <p className="mt-1 text-xs text-slate-500">{monthEvents.length} scheduled event(s)</p>
            </div>

            {monthEvents.map((e, i) => (
              <div key={i} className={`${panel} flex items-center gap-3 p-3`}>
                <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <span className="text-xs font-bold">{new Date(`${e.date}T00:00:00`).getDate()}</span>
                  <span className="text-[9px] uppercase">{new Date(`${e.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short' })}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-800">{e.title}</div>
                  <div className="text-xs text-slate-500">{fmtDate(e.date)}</div>
                </div>
                <span className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${tone[e.type] || 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                  {String(e.type || 'event').replace('_', ' ')}
                </span>
              </div>
            ))}

            {!monthEvents.length && (
              <div className={panel}>
                <EmptyState icon="calendar" title="Nothing this month" />
              </div>
            )}
          </div>
        </>
      )}
    </Page>
  );
}

/* ---------------- Team workload ---------------- */
export function WorkloadPage() {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    api.get('/workload').then((r) => setRows(r.data)).catch(() => setRows([]));
  }, []);

  const max = Math.max(1, ...(rows || []).map((r) => r.load));

  return (
    <Page title="Team workload" subtitle="Open work per person — identify overloaded team members">
      {!rows ? (
        <Skeleton lines={5} />
      ) : !rows.length ? (
        <div className={panel}>
          <EmptyState icon="check-circle" title="No open work" hint="Your team has no pending tasks right now." />
        </div>
      ) : (
        <div className="space-y-3">
          <div className={`${softPanel} flex items-center gap-3 p-4`}>
            <div className={sectionIcon}><Icon name="users" size={19} /></div>
            <div>
              <h3 className={heading}>Workload distribution</h3>
              <p className="text-xs text-slate-500">Compare active work across your team.</p>
            </div>
          </div>

          {rows.map((r) => {
            const pct = (r.load / max) * 100;
            const overloaded = pct > 75 && rows.length > 1;

            return (
              <div key={r.user} className={`${panel} p-4 transition-all hover:shadow-md`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-700">
                      <Icon name="user" size={18} />
                    </div>
                    <div>
                      <div className="font-bold text-slate-800">{r.user}</div>
                      <div className="text-xs text-slate-500">{r.open} open tasks</div>
                    </div>
                  </div>
                  {overloaded && <Badge value="Overloaded" />}
                </div>

                <div className="mb-2 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700">{r.open} open</span>
                  <span className="rounded-lg bg-rose-50 px-2.5 py-1 font-medium text-rose-700">{r.overdue} overdue</span>
                  <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-700">{r.urgent} high priority</span>
                  {r.estimateHours > 0 && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-600">{r.estimateHours} h estimated</span>
                  )}
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      background: pct > 75 ? 'linear-gradient(90deg,#f97316,#ef4444)' : pct > 40 ? 'linear-gradient(90deg,#f59e0b,#fbbf24)' : 'linear-gradient(90deg,#10b981,#34d399)'
                    }}
                  />
                </div>

                {overloaded && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-rose-600">
                    <Icon name="alert" size={13} />
                    Consider redistributing some tasks.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Page>
  );
}

/* ---------------- Public client portal ---------------- */
export function ClientPortal() {
  const { token } = useParams();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    fetch(`/api/public/projects/${token}`)
      .then(async (r) => (
        r.ok
          ? setD(await r.json())
          : setErr((await r.json().catch(() => ({}))).message || 'Link not found')
      ))
      .catch(() => setErr('Could not load'));
  }, [token]);

  if (err) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5">
        <div className={`${panel} w-full max-w-lg p-8 text-center`}>
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <Icon name="alert" size={28} />
          </div>
          <h1 className="text-xl font-extrabold text-slate-800">Link unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">{err}. Ask your contact for a fresh link.</p>
        </div>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-violet-50">
        <div className="text-center">
          <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="text-sm font-medium text-slate-500">Loading project portal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_left,rgba(99,102,241,0.13),transparent_45%),radial-gradient(ellipse_at_bottom_right,rgba(139,92,246,0.12),transparent_45%),#f8fafc] px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
              <Icon name="layers" size={18} />
            </div>
            <span className="font-extrabold tracking-tight text-slate-800">TenantOS</span>
          </div>
          <span className="rounded-full border border-indigo-100 bg-white/70 px-3 py-1.5 text-xs font-semibold text-indigo-700">
            <Icon name="eye" size={12} inline /> Client preview
          </span>
        </header>

        <div className={`${panel} overflow-hidden`}>
          <div className="h-2 bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400" />
          <div className="p-5 sm:p-8">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
              <Icon name="briefcase" size={14} />
              {d.company} · Project status
            </div>

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{d.name}</h1>
                {d.clientName && <p className="mt-1 text-sm text-slate-500">Prepared for {d.clientName}</p>}
              </div>
              <Badge value={d.status} />
            </div>

            {d.description && <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">{d.description}</p>}

            <div className="mt-7 rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 p-4 sm:p-5">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-500">Overall progress</div>
                  <div className="mt-1 text-3xl font-extrabold tracking-tight text-indigo-700">{d.progress}%</div>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div className="font-bold text-slate-700">{d.tasksDone} / {d.tasksTotal}</div>
                  tasks completed
                </div>
              </div>
              <ProgressBar value={d.progress} done={d.progress === 100} />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white/70 p-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Icon name="calendar" size={18} />
                </div>
                <div>
                  <div className="text-xs text-slate-400">Project start</div>
                  <div className="text-sm font-bold text-slate-700">{fmtDate(d.startDate)}</div>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white/70 p-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                  <Icon name="flag" size={18} />
                </div>
                <div>
                  <div className="text-xs text-slate-400">Target completion</div>
                  <div className="text-sm font-bold text-slate-700">{fmtDate(d.endDate)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {d.milestones.length > 0 && (
          <div className={`${panel} p-5 sm:p-6`}>
            <div className="mb-4 flex items-center gap-3">
              <div className={sectionIcon}><Icon name="flag" size={18} /></div>
              <div>
                <h2 className={heading}>Project milestones</h2>
                <p className="text-xs text-slate-500">Important project stages and targets.</p>
              </div>
            </div>
            <div className="space-y-3">
              {d.milestones.map((m, i) => (
                <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white/60 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${m.done ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                      <Icon name={m.done ? 'check' : 'flag'} size={15} />
                    </div>
                    <span className={`truncate text-sm font-semibold ${m.done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{m.title}</span>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">{fmtDate(m.dueDate)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={`${panel} p-5 sm:p-6`}>
          <div className="mb-4 flex items-center gap-3">
            <div className={sectionIcon}><Icon name="check-square" size={18} /></div>
            <div>
              <h2 className={heading}>Project work items</h2>
              <p className="text-xs text-slate-500">Current task status and completion.</p>
            </div>
          </div>

          <div className="space-y-4">
            {d.tasks.map((t, i) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-white/60 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-700">{t.title}</span>
                  <Badge value={t.status} />
                </div>
                <ProgressBar value={t.status === 'done' ? 100 : t.progress || 0} done={t.status === 'done'} />
              </div>
            ))}
            {!d.tasks.length && <EmptyState icon="check-square" title="No work items yet" />}
          </div>
        </div>

        <footer className="py-3 text-center">
          <p className="text-xs text-slate-400">Read-only project view · Powered by TenantOS</p>
        </footer>
      </div>
    </div>
  );
}
