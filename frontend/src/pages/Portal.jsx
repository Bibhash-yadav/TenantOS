
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid, Legend
} from 'recharts';
import api, { errMsg } from '../api';
import {
  Page, Stat, Table, Badge, Tabs, ProgressBar, Skeleton,
  Field, Modal, useToast, fmtDate, money
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { downloadFile } from '../lib/files.js';
import { useT, LangSwitch } from '../i18n.jsx';

const hrs = (m) => `${Math.floor((m || 0) / 60)}h ${(m || 0) % 60}m`;

const panel = 'card relative overflow-hidden rounded-2xl border border-white/70 bg-white/75 shadow-sm backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg';
const sectionTitle = 'mb-4 flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-800';
const muted = 'text-sm text-slate-500';

function SectionHeading({ icon, children, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h3 className={sectionTitle}>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon name={icon} size={17} />
        </span>
        {children}
      </h3>
      {action}
    </div>
  );
}

function EmptyMessage({ children }) {
  return (
    <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
      <Icon name="inbox" size={23} className="text-slate-400" />
      <p className={muted}>{children}</p>
    </div>
  );
}

/* ---------------- Employee self-service portal ---------------- */
export function Portal() {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('home');
  const [corr, setCorr] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api.get('/portal/me')
      .then((r) => setD(r.data))
      .catch((e) => toast(errMsg(e), 'err'));
  }, []);

  if (!d) return <Page title="My Portal"><Skeleton lines={6} /></Page>;

  const p = d.profile, a = d.attendance, t = d.tasks;

  const submitCorr = async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries(
      Object.entries(corr).filter(([k, v]) => k !== 'note' && v)
    );
    try {
      await api.post('/helpdesk', {
        subject: 'Profile correction',
        category: 'profile_correction',
        description: corr.note,
        changes: JSON.stringify(changes)
      });
      toast('Correction request sent to HR');
      setCorr(null);
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const tabs = [
    { key: 'home', label: 'Overview', icon: 'grid' },
    { key: 'pay', label: 'Payslips & tax', icon: 'dollar' },
    { key: 'att', label: 'Attendance & leave', icon: 'clock' },
    { key: 'docs', label: 'Documents', icon: 'file' },
    { key: 'tasks', label: 'My tasks', icon: 'check-square' }
  ];

  return (
    <Page
      title="My Portal"
      // subtitle={`${p.name} · ${p.designation?.name || ''} ${p.department?.name ? '· ' + p.department.name : ''}`}
      actions={
        <button
          className="btn-primary"
          onClick={() => setCorr({ name: '', phone: '', address: '', note: '' })}
        >
          <Icon name="edit" size={16} />
          Request profile correction
        </button>
      }
    >
      <div className="relative mb-5 overflow-hidden rounded-3xl border border-white/20 bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-5 text-white shadow-xl shadow-indigo-200/50 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-violet-300/20 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-100">
              <Icon name="sparkles" size={15} />
              Employee workspace
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, {p.name?.split(' ')[0]}!
            </h2>
            <p className="mt-2 max-w-lg text-sm text-indigo-100">
              Your personal workspace for attendance, tasks, payroll and professional growth.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 text-xl font-bold">
              {p.name?.charAt(0)?.toUpperCase()}
            </div>
            <div>
              <p className="font-bold">{p.name}</p>
              <p className="text-xs text-indigo-100">{p.designation?.name || 'Employee'}</p>
              {p.department?.name && <p className="text-xs text-indigo-200">{p.department.name}</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-5 overflow-hidden rounded-2xl border border-white/70 bg-white/70 p-2 shadow-sm backdrop-blur-xl">
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
      </div>

      {tab === 'home' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Present this month" value={a.present + a.late} sub={`${a.late} late`} icon="clock" tint="green" to="/attendance" />
            <Stat label="Open tasks" value={t.todo + t.inProgress + t.review} sub={`${t.overdue} overdue`} icon="check-square" tint="indigo" to="/tasks" />
            <Stat label="Reward points" value={d.rewardPoints} icon="gift" tint="amber" to="/recognition" />
            <Stat label="Open tickets" value={d.openTickets.length} icon="lifebuoy" tint="blue" to="/helpdesk" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={panel + ' p-5'}>
              <SectionHeading icon="calendar">Leave balance</SectionHeading>
              {d.leave.balances.length ? d.leave.balances.map((b) => (
                <div key={b.type} className="mb-4 last:mb-0">
                  <div className="mb-2 flex justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-700">{b.type}</span>
                    <span className="font-bold tabular-nums text-indigo-600">{b.remaining} / {b.allocated} days</span>
                  </div>
                  <ProgressBar value={b.allocated ? Math.round((b.used / b.allocated) * 100) : 0} />
                </div>
              )) : <EmptyMessage>No leave balances yet.</EmptyMessage>}
            </div>

            <div className={panel + ' p-5'}>
              <SectionHeading icon="target">My goals</SectionHeading>
              {d.goals.length ? d.goals.map((g) => (
                <div key={g._id} className="mb-4 last:mb-0">
                  <div className="mb-2 flex justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-700">{g.title}</span>
                    <span className="font-bold text-indigo-600">{g.progress}%</span>
                  </div>
                  <ProgressBar value={g.progress} />
                </div>
              )) : <EmptyMessage>No active goals.</EmptyMessage>}
            </div>

            <div className={panel + ' p-5'}>
              <SectionHeading icon="book">Learning & development</SectionHeading>
              {d.learning.length ? d.learning.map((l) => (
                <div key={l._id} className="mb-4 last:mb-0">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-700">{l.course}</span>
                    <Badge value={l.status} />
                  </div>
                  <ProgressBar value={l.progress} done={l.status === 'completed'} />
                </div>
              )) : (
                <EmptyMessage>
                  No courses assigned. <Link className="font-semibold text-indigo-600" to="/learning">Browse courses</Link>
                </EmptyMessage>
              )}
            </div>

            <div className={panel + ' p-5'}>
              <SectionHeading icon="briefcase">My assets</SectionHeading>
              {d.assets.length ? d.assets.map((x) => (
                <div key={x._id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 text-sm last:border-0">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Icon name="monitor" size={16} />
                    </span>
                    <span className="font-semibold text-slate-700">{x.name}</span>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">{x.tag}</span>
                </div>
              )) : <EmptyMessage>No assets assigned.</EmptyMessage>}
            </div>
          </div>
        </div>
      )}

      {tab === 'pay' && (
        <div className="space-y-5">
          {d.ctc && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Stat label="Basic salary" value={money(d.ctc.basic)} icon="dollar" tint="indigo" />
              <Stat label="Allowances" value={money(d.ctc.allowances)} icon="plus" tint="green" />
              <Stat label="Deductions" value={money(d.ctc.deductions)} icon="alert" tint="rose" />
            </div>
          )}

          <div className={panel + ' p-4 sm:p-5'}>
            <SectionHeading icon="receipt">Payslips</SectionHeading>
            <Table
              rows={d.payslips}
              columns={[
                { label: 'Month', key: 'month' },
                { label: 'Gross', render: (r) => money(r.gross) },
                { label: 'Net', render: (r) => <b className="font-bold text-emerald-600">{money(r.net)}</b> },
                { label: 'Paid on', render: (r) => fmtDate(r.paidOn) },
                { label: '', render: (r) => (
                  <button className="btn-ghost btn-sm" onClick={() => downloadFile(`/payroll/${r._id}/pdf`, `payslip-${r.month}.pdf`)}>
                    <Icon name="download" size={14} /> PDF
                  </button>
                )}
              ]}
              empty="No paid payslips yet"
            />
          </div>

          <div className={panel + ' p-4 sm:p-5'}>
            <SectionHeading icon="file">Tax documents</SectionHeading>
            <Table
              rows={d.taxDocuments}
              columns={[
                { label: 'Title', key: 'title' },
                { label: 'Category', render: (r) => <Badge value="info" label={r.category} /> },
                { label: 'Added', render: (r) => fmtDate(r.createdAt) },
                { label: '', render: (r) => (
                  <button className="btn-ghost btn-sm" onClick={() => downloadFile(`/documents/${r._id}/download`, r.file?.originalName)}>
                    <Icon name="download" size={14} /> Download
                  </button>
                )}
              ]}
              empty="No tax documents. HR uploads Form 16 / tax statements under category 'tax'."
            />
          </div>
        </div>
      )}

      {tab === 'att' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Present" value={a.present} icon="check" tint="green" />
            <Stat label="Late" value={a.late} icon="clock" tint="amber" />
            <Stat label="Hours worked" value={hrs(a.workMinutes)} icon="activity" tint="indigo" />
            <Stat label="Overtime" value={hrs(a.overtimeMinutes)} icon="zap" tint="blue" />
          </div>

          <div className={panel + ' p-5'}>
            <SectionHeading icon="calendar">{a.month} attendance calendar</SectionHeading>
            <div className="mb-4 flex flex-wrap gap-3 text-xs font-medium text-slate-500">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Present</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Late</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Half day</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Other</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {a.days.map((x) => (
                <span
                  key={x.date}
                  title={`${x.date} · ${x.status} · ${x.mode}`}
                  className={`flex h-10 min-w-10 items-center justify-center rounded-xl border px-2 text-sm font-bold shadow-sm transition hover:-translate-y-0.5 ${
                    x.status === 'present' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' :
                    x.status === 'late' ? 'border-amber-100 bg-amber-50 text-amber-700' :
                    x.status === 'half_day' ? 'border-blue-100 bg-blue-50 text-blue-700' :
                    'border-slate-200 bg-slate-100 text-slate-500'
                  }`}
                >
                  {x.date.slice(8)}
                </span>
              ))}
              {!a.days.length && <EmptyMessage>No attendance yet this month.</EmptyMessage>}
            </div>
          </div>

          <div className={panel + ' p-4 sm:p-5'}>
            <SectionHeading icon="calendar">Recent leave</SectionHeading>
            <Table
              rows={d.leave.recent}
              columns={[
                { label: 'Type', render: (r) => r.leaveType?.name },
                { label: 'From', key: 'from' },
                { label: 'To', key: 'to' },
                { label: 'Days', key: 'days' },
                { label: 'Status', render: (r) => <Badge value={r.status} /> }
              ]}
              empty="No leave requests"
            />
          </div>
        </div>
      )}

      {tab === 'docs' && (
        <div className={panel + ' p-4 sm:p-5'}>
          <SectionHeading icon="folder">My documents</SectionHeading>
          <Table
            rows={d.documents}
            columns={[
              { label: 'Title', key: 'title' },
              { label: 'Category', render: (r) => <Badge value="info" label={r.category} /> },
              { label: 'Added', render: (r) => fmtDate(r.createdAt) },
              { label: '', render: (r) => (
                <button className="btn-ghost btn-sm" onClick={() => downloadFile(`/documents/${r._id}/download`, r.file?.originalName)}>
                  <Icon name="download" size={14} /> Download
                </button>
              )}
            ]}
            empty="No documents"
            emptyHint="Upload or view more in Documents."
          />
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ['To do', t.todo],
              ['In progress', t.inProgress],
              ['In review', t.review],
              ['Done', t.done],
              ['Overdue', t.overdue]
            ].map(([l, v]) => (
              <Stat key={l} label={l} value={v} icon="check-square" tint={l === 'Overdue' ? 'rose' : 'indigo'} />
            ))}
          </div>

          <div className={panel + ' p-4 sm:p-5'}>
            <SectionHeading icon="check-square">Upcoming tasks</SectionHeading>
            <Table
              rows={t.upcoming}
              columns={[
                { label: 'Task', key: 'title' },
                { label: 'Priority', render: (r) => <Badge value={r.priority} /> },
                { label: 'Due', render: (r) => fmtDate(r.dueDate) },
                { label: 'Progress', render: (r) => <div className="w-32"><ProgressBar value={r.progress} /></div> }
              ]}
              empty="Nothing pending"
            />
          </div>
        </div>
      )}

      {corr && (
        <Modal title="Request profile correction" onClose={() => setCorr(null)}>
          <form onSubmit={submitCorr} className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-sm text-indigo-700">
              <Icon name="info" size={15} /> Fill only the fields that need correcting. HR reviews and applies the change.
            </div>
            <Field label="Name">
              <input className="input" placeholder={p.name} value={corr.name} onChange={(e) => setCorr({ ...corr, name: e.target.value })} />
            </Field>
            <Field label="Phone">
              <input className="input" placeholder={p.phone || ''} value={corr.phone} onChange={(e) => setCorr({ ...corr, phone: e.target.value })} />
            </Field>
            <Field label="Address">
              <textarea className="input" rows={2} value={corr.address} onChange={(e) => setCorr({ ...corr, address: e.target.value })} />
            </Field>
            <Field label="Reason / note">
              <textarea className="input" rows={2} value={corr.note} onChange={(e) => setCorr({ ...corr, note: e.target.value })} />
            </Field>
            <button className="btn-primary w-full" disabled={!corr.name && !corr.phone && !corr.address}>
              <Icon name="send" size={16} /> Send to HR
            </button>
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* ---------------- Advanced HR analytics ---------------- */
export function Analytics() {
  const [d, setD] = useState(null);
  const [months, setMonths] = useState(6);
  const [rep, setRep] = useState(null);
  const toast = useToast();

  useEffect(() => {
    setD(null);
    api.get('/reports/analytics', { params: { months } })
      .then((r) => setD(r.data))
      .catch((e) => toast(errMsg(e), 'err'));
  }, [months]);

  const gen = async () => {
    try {
      const { data } = await api.post('/ai/generate', { kind: 'hr_report' });
      setRep(data.text);
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  if (!d) return <Page title="Analytics"><Skeleton lines={8} /></Page>;

  const last = d.attendanceTrend.at(-1), pay = d.payrollTrend.at(-1);

  const chartTooltip = {
    contentStyle: {
      borderRadius: 14,
      border: '1px solid #e2e8f0',
      boxShadow: '0 8px 30px rgba(15,23,42,.10)',
      background: 'rgba(255,255,255,.95)'
    }
  };

  const chartCard = 'card min-w-0 overflow-hidden rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur-xl sm:p-5';

  return (
    <Page
      title="Analytics"
      subtitle="Productivity, attendance, performance, turnover and payroll"
      actions={
        <>
          <select className="input w-36" value={months} onChange={(e) => setMonths(+e.target.value)}>
            {[3, 6, 12].map((n) => <option key={n} value={n}>Last {n} months</option>)}
          </select>
          <button className="btn-primary" onClick={gen}>
            <Icon name="sparkles" size={16} /> Generate report
          </button>
        </>
      }
    >
      <div className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-800 p-5 text-white shadow-xl shadow-indigo-200/50 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-200">
              <Icon name="activity" size={16} /> Workforce intelligence
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">HR Analytics Overview</h2>
            <p className="mt-2 text-sm text-slate-300">Understand your workforce performance through real-time insights.</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-lg">
            <p className="text-xs font-medium text-indigo-200">Reporting period</p>
            <p className="mt-1 text-xl font-bold">{months} months</p>
          </div>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active employees" value={d.headcount.active} icon="users" tint="indigo" />
        <Stat label="Attendance rate" value={`${last?.attendanceRate ?? 0}%`} sub={`${last?.lateRate ?? 0}% late`} icon="clock" tint="green" />
        <Stat label="Turnover (12m)" value={`${d.turnover.rate}%`} sub={`${d.turnover.exits12m} exits`} icon="logout" tint="rose" />
        <Stat label="Payroll this month" value={money(pay?.gross)} icon="dollar" tint="amber" />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <div className="card rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-white p-5 shadow-sm">
          <SectionHeading icon="sparkles">Monthly insights</SectionHeading>
          <ul className="space-y-3">
            {d.insights.map((i, k) => (
              <li key={k} className="flex gap-3 text-sm leading-relaxed text-slate-700">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                  <Icon name="check" size={13} />
                </span>
                {i}
              </li>
            ))}
          </ul>
        </div>

        {rep && (
          <div className="card rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-5 shadow-sm">
            <SectionHeading icon="file">AI generated report</SectionHeading>
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{rep}</div>
          </div>
        )}
      </div>

      <div className="mb-5 grid min-w-0 gap-4 lg:grid-cols-2">
        <div className={chartCard}>
          <SectionHeading icon="activity">Attendance trend (%)</SectionHeading>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d.attendanceTrend} margin={{ top: 8, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip {...chartTooltip} />
                <Legend />
                <Line type="monotone" dataKey="attendanceRate" name="Attendance %" stroke="#6366f1" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="lateRate" name="Late %" stroke="#f59e0b" strokeWidth={3} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={chartCard}>
          <SectionHeading icon="dollar">Payroll expenditure</SectionHeading>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.payrollTrend} margin={{ top: 8, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip {...chartTooltip} />
                <Legend />
                <Bar dataKey="net" name="Net" fill="#6366f1" radius={[5, 5, 0, 0]} />
                <Bar dataKey="overtime" name="Overtime" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                <Bar dataKey="bonus" name="Bonus & incentives" fill="#10b981" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={chartCard}>
          <SectionHeading icon="check-square">Productivity: tasks completed</SectionHeading>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.productivity} margin={{ top: 8, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip {...chartTooltip} />
                <Bar dataKey="tasksCompleted" name="Tasks completed" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={chartCard}>
          <SectionHeading icon="building">Department performance</SectionHeading>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.departments} margin={{ top: 8, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-12} textAnchor="end" height={48} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip {...chartTooltip} />
                <Legend />
                <Bar dataKey="completionRate" name="Task completion %" fill="#6366f1" radius={[5, 5, 0, 0]} />
                <Bar dataKey="onTimeRate" name="On-time %" fill="#10b981" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className={panel + ' p-4 sm:p-5'}>
        <SectionHeading icon="layers">Department performance details</SectionHeading>
        <Table
          rows={d.departments}
          columns={[
            { label: 'Department', key: 'name' },
            { label: 'Headcount', key: 'headcount' },
            { label: 'Tasks', key: 'tasks' },
            { label: 'Completion', render: (r) => <span className="font-semibold text-indigo-600">{r.completionRate}%</span> },
            { label: 'On time', render: (r) => <span className="font-semibold text-emerald-600">{r.onTimeRate}%</span> },
            { label: 'Avg rating', render: (r) => r.avgRating ?? '—' }
          ]}
          empty="No departments yet"
        />
      </div>
    </Page>
  );
}

/* ---------------- Preferences: language, notification channels, push ---------------- */
export function Preferences() {
  const [p, setP] = useState(null);
  const toast = useToast();
  const { t } = useT();

  useEffect(() => {
    api.get('/me/preferences').then((r) => setP(r.data));
  }, []);

  const save = async (patch) => {
    const next = {
      ...p,
      ...patch,
      notificationPrefs: {
        ...p.notificationPrefs,
        ...(patch.notificationPrefs || {})
      }
    };
    setP(next);
    try {
      await api.put('/me/preferences', {
        language: next.language,
        notificationPrefs: next.notificationPrefs
      });
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const enablePush = async () => {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window))
        return toast('Push is not supported in this browser', 'err');

      if (!p.vapidPublicKey)
        return toast('Push is not configured on the server (VAPID keys missing)', 'err');

      if ((await Notification.requestPermission()) !== 'granted')
        return toast('Permission denied', 'err');

      const reg = await navigator.serviceWorker.ready;
      const b64 = p.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0))
      });

      await api.post('/me/push/subscribe', { subscription: sub.toJSON() });
      toast('Push notifications enabled');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  if (!p) return <Page title="Preferences"><Skeleton lines={4} /></Page>;

  const Row = ({ k, label, hint, off }) => (
    <label className={`flex items-center justify-between gap-4 rounded-xl border border-transparent px-3 py-3 transition hover:border-indigo-100 hover:bg-indigo-50/50 ${off ? 'opacity-60' : 'cursor-pointer'}`}>
      <span className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon name={k === 'email' ? 'mail' : k === 'push' ? 'bell' : k === 'reminders' ? 'clock' : 'message'} size={17} />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-slate-800">{label}</span>
          <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
        </span>
      </span>
      <input
        type="checkbox"
        className="h-5 w-5 shrink-0 cursor-pointer accent-indigo-600"
        disabled={off}
        checked={p.notificationPrefs?.[k] !== false}
        onChange={(e) => save({ notificationPrefs: { [k]: e.target.checked } })}
      />
    </label>
  );

  return (
    <Page title="Preferences" subtitle="Manage your language and notification experience">
      <div className="mb-5 relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-5 text-white shadow-xl shadow-indigo-200/50 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-lg backdrop-blur">
            <Icon name="sliders" size={26} />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">Personalize your workspace</h2>
            <p className="mt-1 text-sm text-indigo-100">Choose your language and control how TenantOS keeps you informed.</p>
          </div>
        </div>
      </div>

      <div className="grid max-w-5xl gap-5 lg:grid-cols-2">
        <div className={panel + ' p-5'}>
          <SectionHeading icon="globe"> {t('Language')} </SectionHeading>
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
            <LangSwitch onChange={(l) => save({ language: l })} />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            English, हिन्दी and ಕನ್ನಡ. Navigation, page titles and form labels are translated; other text falls back to English.
          </p>
        </div>

        <div className={panel + ' p-5'}>
          <SectionHeading icon="bell">Smart notifications</SectionHeading>
          <p className="mb-4 text-sm text-slate-500">
            Select how you want to receive updates and important reminders.
          </p>
          <div className="space-y-1">
            <Row k="inApp" label="In-app notifications" hint="Bell icon and live toasts" />
            <Row k="email" label="Email notifications" hint={p.channels.email ? 'Sent to your work email' : 'Not configured by your administrator (SMTP)'} off={!p.channels.email} />
            <Row k="push" label="Push notifications" hint={p.channels.push ? 'Browser / phone notifications' : 'Not configured by your administrator (VAPID)'} off={!p.channels.push} />
            <Row k="reminders" label="Task reminders" hint="Task due-date reminders (24h before)" />
          </div>
          {p.channels.push && (
            <button className="btn-primary mt-4 w-full justify-center" onClick={enablePush}>
              <Icon name="bell" size={16} /> Enable push on this device
            </button>
          )}
        </div>
      </div>
    </Page>
  );
}
