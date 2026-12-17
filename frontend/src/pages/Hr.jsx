
import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import { downloadFile } from '../lib/files.js';
import SmartPunch from '../components/SmartPunch.jsx';
import ResourcePage from '../components/ResourcePage.jsx';
import {
  Page,
  Table,
  Badge,
  Modal,
  Field,
  useToast,
  useConfirm,
  fmtDate,
  fmtTime,
  money,
} from '../components/ui.jsx';

const thisMonth = () => new Date().toISOString().slice(0, 7);

const panelClass = 'card border border-white/70 bg-white/75 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl';
const sectionTitle = 'text-base font-bold tracking-tight text-slate-800';
const mutedText = 'text-sm text-slate-500';
const fieldClass = 'input w-full rounded-xl border-slate-200/80 bg-white/80 transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100';

function SectionHeading({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className={sectionTitle}>{title}</h2>
        {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function TabBar({ value, onChange, items }) {
  return (
    <div className="flex w-full flex-wrap gap-2 rounded-2xl border border-white/70 bg-white/60 p-2 shadow-sm backdrop-blur-xl">
      {items.filter(Boolean).map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 ${
            value === key
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/20'
              : 'text-slate-500 hover:bg-white hover:text-indigo-700'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function MetricCard({ label, value, detail, icon, tint = 'indigo' }) {
  const tints = {
    indigo: 'from-indigo-500 to-violet-600 shadow-indigo-500/20',
    blue: 'from-blue-500 to-cyan-500 shadow-blue-500/20',
    emerald: 'from-emerald-500 to-teal-500 shadow-emerald-500/20',
    amber: 'from-amber-400 to-orange-500 shadow-amber-500/20',
    rose: 'from-rose-500 to-pink-500 shadow-rose-500/20',
  };

  return (
    <div className={`${panelClass} group relative overflow-hidden p-4 sm:p-5`}>
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-indigo-100/50 blur-2xl transition group-hover:scale-150" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-800">{value}</p>
          {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tints[tint]} text-lg font-bold text-white shadow-lg`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function Hero({ eyebrow, title, description, icon, right }) {
  return (
    <div className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 p-5 text-white shadow-xl shadow-indigo-900/10 sm:p-7">
      <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full border-[35px] border-white/5" />
      <div className="pointer-events-none absolute -bottom-24 right-28 h-52 w-52 rounded-full bg-cyan-300/10 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 text-2xl shadow-inner backdrop-blur-xl">
            {icon}
          </div>
          <div className="min-w-0">
            {eyebrow && <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-indigo-200">{eyebrow}</p>}
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h2>
            {description && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-indigo-100 sm:text-sm">{description}</p>}
          </div>
        </div>
        {right && <div className="relative flex flex-wrap items-center gap-2">{right}</div>}
      </div>
    </div>
  );
}

function FormActions({ onCancel, submitLabel = 'Save changes' }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
      <button type="button" className="btn-ghost justify-center" onClick={onCancel}>Cancel</button>
      <button className="btn-primary justify-center">{submitLabel}</button>
    </div>
  );
}

/* =========================================================
   ATTENDANCE
========================================================= */

export function Attendance() {
  const { can } = useAuth();
  const toast = useToast();

  const [month, setMonth] = useState(thisMonth());
  const [mine, setMine] = useState(null);
  const [today, setToday] = useState(null);
  const [board, setBoard] = useState(null);
  const [pending, setPending] = useState([]);
  const [corr, setCorr] = useState(null);
  const [tab, setTab] = useState('mine');

  const load = useCallback(() => {
    api.get('/attendance/me', { params: { month } }).then((r) => setMine(r.data));
    api.get('/attendance/today').then((r) => setToday(r.data));
    api.get('/attendance/board').then((r) => setBoard(r.data)).catch(() => {});
    if (can('attendance.manage')) {
      api.get('/attendance/corrections/pending').then((r) => setPending(r.data));
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const punch = async (k) => {
    try {
      await api.post(`/attendance/${k}`);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const submitCorr = async (e) => {
    e.preventDefault();
    try {
      await api.post('/attendance/correction', corr);
      toast('Request sent');
      setCorr(null);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const resolve = async (id, approve) => {
    try {
      await api.patch(`/attendance/${id}/correction`, { approve });
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const showBoard = board && board.rows.length > 1;

  return (
    <Page
      title="Attendance"
      actions={
        <button
          className="btn-primary"
          onClick={() => setCorr({ date: new Date().toISOString().slice(0, 10), reason: '' })}
        >
          + Regularization request
        </button>
      }
    >
      <Hero
        eyebrow="Workforce management"
        title="Attendance overview"
        description="Track your working hours, monitor daily attendance and manage attendance corrections."
        icon="◷"
      />

      <div className="mb-5">
        <SmartPunch today={today} reload={load} />
      </div>

      <div className="space-y-4">
        <TabBar
          value={tab}
          onChange={setTab}
          items={[
            ['mine', 'My attendance'],
            showBoard && ['board', "Today's board"],
            pending.length > 0 && ['corr', `Corrections (${pending.length})`],
          ]}
        />

        {tab === 'mine' && mine && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Present days" value={mine.summary.present} icon="✓" tint="emerald" />
              <MetricCard label="Late arrivals" value={mine.summary.late} icon="◷" tint="amber" />
              <MetricCard label="Half days" value={mine.summary.half_day} icon="½" tint="blue" />
              <MetricCard label="Total hours" value={`${(mine.summary.totalMinutes / 60).toFixed(1)}h`} icon="⌛" tint="indigo" />
            </div>

            <div className={`${panelClass} p-4`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className={sectionTitle}>Attendance history</h3>
                  <p className="mt-1 text-xs text-slate-500">Your daily attendance records and working hours.</p>
                </div>
                <input
                  type="month"
                  className={`${fieldClass} w-full sm:w-44`}
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </div>

              <Table
                rows={mine.records}
                columns={[
                  { label: 'Date', key: 'date' },
                  { label: 'Check in', render: (r) => fmtTime(r.checkIn) },
                  { label: 'Check out', render: (r) => fmtTime(r.checkOut) },
                  { label: 'Hours', render: (r) => `${(r.workMinutes / 60).toFixed(1)}h` },
                  { label: 'Mode', hideBelow: 'xl', render: (r) => r.mode || 'office' },
                  { label: 'Late', hideBelow: 'xl', render: (r) => (r.lateMinutes ? `${r.lateMinutes}m` : '—') },
                  { label: 'Break', hideBelow: 'xl', render: (r) => (r.breakMinutes ? `${r.breakMinutes}m` : '—') },
                  { label: 'OT', hideBelow: 'xl', render: (r) => (r.overtimeMinutes ? `${r.overtimeMinutes}m` : '—') },
                  { label: 'Status', render: (r) => <Badge value={r.status} /> },
                  { label: 'Correction', render: (r) => r.correction?.requested && <Badge value={r.correction.status} /> },
                ]}
              />
            </div>
          </div>
        )}

        {tab === 'board' && board && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading title="Today's attendance board" subtitle="Live attendance overview for your team." />
            <Table
              rows={board.rows}
              columns={[
                { label: 'Employee', render: (r) => <span className="font-semibold text-slate-800">{r.user.name}</span> },
                { label: 'Employee ID', render: (r) => r.user.employeeId },
                { label: 'Check in', render: (r) => fmtTime(r.checkIn) },
                { label: 'Check out', render: (r) => fmtTime(r.checkOut) },
                { label: 'Status', render: (r) => <Badge value={r.status} /> },
              ]}
            />
          </div>
        )}

        {tab === 'corr' && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading title="Pending corrections" subtitle="Review and decide employee attendance correction requests." />
            <Table
              rows={pending}
              columns={[
                { label: 'Employee', render: (r) => <span className="font-semibold">{r.user?.name}</span> },
                { label: 'Date', key: 'date' },
                { label: 'Reason', key: 'correction.reason' },
                {
                  label: 'Actions',
                  render: (r) => (
                    <div className="flex flex-wrap gap-2">
                      <button className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100" onClick={() => resolve(r._id, true)}>Approve</button>
                      <button className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100" onClick={() => resolve(r._id, false)}>Reject</button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </div>

      {corr && (
        <Modal title="Attendance correction" onClose={() => setCorr(null)}>
          <form onSubmit={submitCorr} className="space-y-4">
            <p className="text-sm text-slate-500">Submit a request to correct your attendance record.</p>
            <Field label="Date">
              <input className={fieldClass} type="date" required value={corr.date} onChange={(e) => setCorr({ ...corr, date: e.target.value })} />
            </Field>
            <Field label="Correct check-in">
              <input className={fieldClass} type="datetime-local" onChange={(e) => setCorr({ ...corr, proposedIn: e.target.value })} />
            </Field>
            <Field label="Correct check-out">
              <input className={fieldClass} type="datetime-local" onChange={(e) => setCorr({ ...corr, proposedOut: e.target.value })} />
            </Field>
            <Field label="Reason">
              <textarea className={fieldClass} rows={3} required value={corr.reason} onChange={(e) => setCorr({ ...corr, reason: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setCorr(null)} submitLabel="Submit request" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   LEAVE
========================================================= */

export function Leave() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [types, setTypes] = useState([]);
  const [bal, setBal] = useState([]);
  const [mine, setMine] = useState([]);
  const [pending, setPending] = useState([]);
  const [cal, setCal] = useState([]);
  const [form, setForm] = useState(null);
  const [tab, setTab] = useState('mine');

  const load = () => {
    api.get('/leave/types').then((r) => setTypes(r.data.data));
    api.get('/leave/balances').then((r) => setBal(r.data));
    api.get('/leave/mine').then((r) => setMine(r.data));
    api.get('/leave/calendar').then((r) => setCal(r.data));
    if (can('leave.approve')) api.get('/leave/pending').then((r) => setPending(r.data));
  };

  useEffect(() => {
    load();
  }, []);

  const apply = async (e) => {
    e.preventDefault();
    try {
      await api.post('/leave/apply', form);
      toast('Leave requested');
      setForm(null);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const decide = async (id, approve) => {
    let remarks;
    if (!approve) {
      remarks = await confirm({
        title: 'Reject leave request?',
        message: 'The employee will be notified.',
        danger: true,
        confirmText: 'Reject',
        input: { label: 'Reason (optional)' },
      });
      if (remarks === false) return;
      remarks = remarks || undefined;
    }

    try {
      await api.patch(`/leave/${id}/decision`, { approve, remarks });
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const cancel = async (id) => {
    try {
      await api.patch(`/leave/${id}/cancel`);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Leave management"
      actions={
        <button className="btn-primary" onClick={() => setForm({ leaveType: types[0]?._id, from: '', to: '', reason: '' })}>
          + Apply for leave
        </button>
      }
    >
      <Hero
        eyebrow="Time off management"
        title="Leave & holidays"
        description="Manage leave applications, track available balances and review team leave schedules."
        icon="✦"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {bal.filter((b) => b.leaveType?.paid).map((b, i) => (
          <MetricCard
            key={b._id}
            label={b.leaveType.name}
            value={b.allocated - b.used}
            detail={`${b.used} used · ${b.allocated} allocated`}
            icon="◷"
            tint={['indigo', 'blue', 'emerald', 'amber'][i % 4]}
          />
        ))}
      </div>

      <div className="space-y-4">
        <TabBar
          value={tab}
          onChange={setTab}
          items={[
            ['mine', 'My leaves'],
            ['calendar', 'Leave calendar'],
            can('leave.approve') && ['pending', `Approvals (${pending.length})`],
          ]}
        />

        {tab === 'mine' && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading title="My leave applications" subtitle="View your leave history and current application status." />
            <Table
              rows={mine}
              columns={[
                { label: 'Leave type', key: 'leaveType.name' },
                { label: 'From', key: 'from' },
                { label: 'To', key: 'to' },
                { label: 'Days', key: 'days' },
                { label: 'Reason', key: 'reason' },
                { label: 'Status', render: (r) => <Badge value={r.status} /> },
                { label: 'Remarks', key: 'remarks' },
                {
                  label: 'Action',
                  render: (r) => ['pending', 'approved'].includes(r.status) && (
                    <button className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100" onClick={() => cancel(r._id)}>Cancel</button>
                  ),
                },
              ]}
            />
          </div>
        )}

        {tab === 'calendar' && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading title="Leave calendar" subtitle="Approved employee leaves." />
            <Table
              rows={cal}
              empty="No approved leaves this month"
              columns={[
                { label: 'Employee', render: (r) => <span className="font-semibold">{r.user?.name}</span> },
                { label: 'Type', key: 'leaveType.name' },
                { label: 'From', key: 'from' },
                { label: 'To', key: 'to' },
                { label: 'Days', key: 'days' },
              ]}
            />
          </div>
        )}

        {tab === 'pending' && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading title="Leave approvals" subtitle="Review employee leave requests." />
            <Table
              rows={pending}
              columns={[
                { label: 'Employee', render: (r) => <span className="font-semibold">{r.user?.name}</span> },
                { label: 'Type', key: 'leaveType.name' },
                { label: 'From', key: 'from' },
                { label: 'To', key: 'to' },
                { label: 'Days', key: 'days' },
                { label: 'Reason', key: 'reason' },
                {
                  label: 'Actions',
                  render: (r) => (
                    <div className="flex flex-wrap gap-2">
                      <button className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100" onClick={() => decide(r._id, true)}>Approve</button>
                      <button className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100" onClick={() => decide(r._id, false)}>Reject</button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </div>

      {form && (
        <Modal title="Apply for leave" onClose={() => setForm(null)}>
          <form onSubmit={apply} className="space-y-4">
            <p className="text-sm text-slate-500">Complete the details below to submit your leave request.</p>
            <Field label="Leave type">
              <select className={fieldClass} value={form.leaveType} onChange={(e) => setForm({ ...form, leaveType: e.target.value })}>
                {types.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="From">
                <input className={fieldClass} type="date" required value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
              </Field>
              <Field label="To">
                <input className={fieldClass} type="date" required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
              </Field>
            </div>
            <Field label="Reason">
              <textarea className={fieldClass} rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setForm(null)} submitLabel="Submit application" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   MY PAYSLIPS
========================================================= */

export function Payslips() {
  const [rows, setRows] = useState([]);
  const [s, setS] = useState(null);

  useEffect(() => {
    api.get('/payroll/mine').then((r) => setRows(r.data));
  }, []);

  return (
    <Page title="My payslips">
      <Hero
        eyebrow="Compensation"
        title="My payslips"
        description="Access your monthly salary statements and payment details."
        icon="₹"
      />

      <div className={`${panelClass} p-4`}>
        <SectionHeading title="Salary statements" subtitle="Download or view your payslip details." />
        <Table
          rows={rows}
          columns={[
            { label: 'Month', key: 'month' },
            {
              label: 'PDF',
              render: (r) => (
                <button className="btn-ghost btn-sm" onClick={(e) => {
                  e.stopPropagation();
                  downloadFile(`/payroll/${r._id}/pdf`, `payslip-${r.month}.pdf`);
                }}>
                  Download
                </button>
              ),
            },
            { label: 'Gross', render: (r) => money(r.gross) },
            { label: 'Deductions', render: (r) => money(r.deductions) },
            { label: 'LOP', render: (r) => money(r.lopAmount) },
            { label: 'Net pay', render: (r) => <b className="text-emerald-700">{money(r.net)}</b> },
            { label: 'Paid on', render: (r) => fmtDate(r.paidOn) },
            { label: 'Details', render: (r) => <button className="text-sm font-bold text-indigo-600 hover:text-indigo-800" onClick={() => setS(r)}>View details</button> },
          ]}
        />
      </div>

      {s && (
        <Modal title={`Payslip — ${s.month}`} onClose={() => setS(null)}>
          <div className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 p-5 text-white">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">Net salary</p>
              <p className="mt-2 text-3xl font-extrabold">{money(s.net)}</p>
              <p className="mt-1 text-xs text-indigo-100">Payslip for {s.month}</p>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-sm">
              {[['Basic salary', s.basic], ['Allowances', s.allowances], ['Gross salary', s.gross], ['Deductions', s.deductions], [`Loss of pay (${s.lopDays} days)`, s.lopAmount]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <span className="text-slate-500">{k}</span>
                  <span className="font-semibold text-slate-800">{money(v)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                <span>Net pay</span>
                <span className="text-emerald-700">{money(s.net)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-indigo-50/70 p-3 text-xs text-indigo-700">
              Working days: {s.workingDays} · Present: {s.presentDays} · Paid leave: {s.paidLeaveDays}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn-ghost" onClick={() => window.print()}>Print</button>
              <button className="btn-primary" onClick={() => downloadFile(`/payroll/${s._id}/pdf`, `payslip-${s.month}.pdf`)}>Download PDF</button>
            </div>
          </div>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   PAYROLL
========================================================= */

export function Payroll() {
  const toast = useToast();
  const confirm = useConfirm();

  const [month, setMonth] = useState(thisMonth());
  const [slips, setSlips] = useState([]);
  const [structs, setStructs] = useState([]);
  const [people, setPeople] = useState([]);
  const [f, setF] = useState(null);
  const [tab, setTab] = useState('slips');

  const load = useCallback(() => {
    api.get('/payroll', { params: { month } }).then((r) => setSlips(r.data));
    api.get('/payroll/structures').then((r) => setStructs(r.data));
  }, [month]);

  useEffect(() => {
    load();
    api.get('/employees/directory').then((r) => setPeople(r.data));
  }, [load]);

  const gen = async () => {
    try {
      const { data } = await api.post('/payroll/generate', { month });
      toast(`Generated ${data.generated}, skipped ${data.skipped}`);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const pay = async () => {
    if (!(await confirm({
      title: 'Mark payslips as paid?',
      message: `All draft payslips of ${month} will be marked as paid.`,
      confirmText: 'Mark paid',
    }))) return;

    try {
      const { data } = await api.post('/payroll/mark-paid', { month });
      toast(`${data.paid} paid`);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const exportCsv = async () => {
    const r = await api.get('/payroll/export', { params: { month }, responseType: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(r.data);
    a.download = `payroll-${month}.csv`;
    a.click();
  };

  const saveStruct = async (e) => {
    e.preventDefault();
    try {
      await api.put('/payroll/structures', {
        user: f.user,
        basic: +f.basic,
        allowances: f.allowances.filter((x) => x.name),
        deductions: f.deductions.filter((x) => x.name),
      });
      setF(null);
      load();
      toast('Saved');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const lines = (k, label) => (
    <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
      <div className="mb-3 text-sm font-bold text-slate-700">{label}</div>
      {f[k].map((x, i) => (
        <div key={i} className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_130px]">
          <input
            className={fieldClass}
            placeholder="Name"
            value={x.name}
            onChange={(e) => {
              const c = [...f[k]];
              c[i] = { ...x, name: e.target.value };
              setF({ ...f, [k]: c });
            }}
          />
          <input
            className={fieldClass}
            type="number"
            min="0"
            placeholder="Amount"
            value={x.amount}
            onChange={(e) => {
              const c = [...f[k]];
              c[i] = { ...x, amount: +e.target.value };
              setF({ ...f, [k]: c });
            }}
          />
        </div>
      ))}
      <button
        type="button"
        className="text-sm font-bold text-indigo-600 hover:text-indigo-800"
        onClick={() => setF({ ...f, [k]: [...f[k], { name: '', amount: 0 }] })}
      >
        + Add item
      </button>
    </div>
  );

  return (
    <Page
      title="Payroll"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input type="month" className={`${fieldClass} w-full sm:w-40`} value={month} onChange={(e) => setMonth(e.target.value)} />
          <button className="btn-primary" onClick={gen}>Generate</button>
          <button className="btn-ghost" onClick={pay}>Mark paid</button>
          <button className="btn-ghost" onClick={exportCsv}>Export CSV</button>
        </div>
      }
    >
      <Hero
        eyebrow="Finance & compensation"
        title="Payroll management"
        description="Generate payslips, manage employee salary structures and track monthly payroll payments."
        icon="₹"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <MetricCard label="Selected month" value={month} icon="▦" tint="indigo" />
        <MetricCard label="Payslips" value={slips.length} detail="Records for selected month" icon="▤" tint="blue" />
        <MetricCard label="Salary structures" value={structs.length} detail="Configured employees" icon="◈" tint="emerald" />
      </div>

      <div className="space-y-4">
        <TabBar
          value={tab}
          onChange={setTab}
          items={[
            ['slips', 'Payslips'],
            ['struct', 'Salary structures'],
            ['adj', 'Bonus & adjustments'],
            ['hist', 'Payment history'],
          ]}
        />

        {tab === 'adj' && <div className={`${panelClass} p-4`}><Adjustments month={month} people={people} /></div>}
        {tab === 'hist' && <div className={`${panelClass} p-4`}><PayHistory people={people} /></div>}

        {tab === 'slips' && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading title="Monthly payslips" subtitle={`Payroll records for ${month}.`} />
            <Table
              rows={slips}
              columns={[
                { label: 'Employee', render: (r) => <div><p className="font-semibold text-slate-800">{r.user?.name}</p><p className="text-xs text-slate-400">{r.user?.employeeId}</p></div> },
                { label: 'Gross', render: (r) => money(r.gross) },
                { label: 'Deductions', render: (r) => money(r.deductions) },
                { label: 'LOP days', key: 'lopDays' },
                { label: 'LOP amount', render: (r) => money(r.lopAmount) },
                { label: 'OT pay', hideBelow: 'xl', render: (r) => money(r.overtimePay) },
                { label: 'Bonus', hideBelow: 'xl', render: (r) => money((r.bonus || 0) + (r.incentive || 0)) },
                { label: 'Net pay', render: (r) => <b className="text-emerald-700">{money(r.net)}</b> },
                { label: 'Status', render: (r) => <Badge value={r.status} /> },
                { label: 'PDF', render: (r) => <button className="btn-ghost btn-sm" onClick={() => downloadFile(`/payroll/${r._id}/pdf`, `payslip-${r.month}.pdf`)}>PDF</button> },
              ]}
            />
          </div>
        )}

        {tab === 'struct' && (
          <div className={`${panelClass} p-4`}>
            <SectionHeading
              title="Salary structures"
              subtitle="Configure monthly basic salary, allowances and deductions."
              action={<button className="btn-primary" onClick={() => setF({ user: '', basic: 0, allowances: [{ name: 'HRA', amount: 0 }], deductions: [{ name: 'PF', amount: 0 }] })}>+ Set salary</button>}
            />
            <Table
              rows={structs}
              columns={[
                { label: 'Employee', render: (r) => <span className="font-semibold">{r.user?.name}</span> },
                { label: 'Basic', render: (r) => money(r.basic) },
                { label: 'Allowances', render: (r) => money(r.allowances.reduce((s, x) => s + x.amount, 0)) },
                { label: 'Deductions', render: (r) => money(r.deductions.reduce((s, x) => s + x.amount, 0)) },
                {
                  label: 'Action',
                  render: (r) => (
                    <button
                      className="text-sm font-bold text-indigo-600 hover:text-indigo-800"
                      onClick={() => setF({ user: r.user._id, basic: r.basic, allowances: r.allowances, deductions: r.deductions })}
                    >
                      Edit structure
                    </button>
                  ),
                },
              ]}
            />
          </div>
        )}
      </div>

      {f && (
        <Modal title="Salary structure" onClose={() => setF(null)}>
          <form onSubmit={saveStruct} className="space-y-4">
            <Field label="Employee">
              <select className={fieldClass} required value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })}>
                <option value="">Select employee</option>
                {people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Basic salary (monthly)">
              <input className={fieldClass} type="number" min="0" required value={f.basic} onChange={(e) => setF({ ...f, basic: e.target.value })} />
            </Field>
            {lines('allowances', 'Allowances')}
            {lines('deductions', 'Deductions')}
            <FormActions onCancel={() => setF(null)} submitLabel="Save salary structure" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   RECRUITMENT
========================================================= */

export function Recruitment() {
  const toast = useToast();
  const [tab, setTab] = useState('jobs');
  const [iv, setIv] = useState(null);
  const [people, setPeople] = useState([]);
  const [key, setKey] = useState(0);

  useEffect(() => {
    api.get('/employees/directory').then((r) => setPeople(r.data));
  }, []);

  const sched = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/recruitment/candidates/${iv._id}/interviews`, iv);
      toast('Interview scheduled');
      setIv(null);
      setKey(key + 1);
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <div className="space-y-5">
      <Hero
        eyebrow="Talent acquisition"
        title="Recruitment workspace"
        description="Manage job openings, candidate applications and interview schedules."
        icon="✧"
      />

      <TabBar value={tab} onChange={setTab} items={[['jobs', 'Job openings'], ['cands', 'Candidates']]} />

      {tab === 'jobs' && (
        <div className={panelClass}>
          <ResourcePage
            title="Job openings"
            endpoint="/recruitment/jobs"
            columns={[
              { label: 'Title', key: 'title' },
              { label: 'Department', key: 'department.name' },
              { label: 'Openings', key: 'openings' },
              { label: 'Location', key: 'location' },
              { label: 'Status', render: (r) => <Badge value={r.status} /> },
            ]}
            fields={[
              { name: 'title', required: true },
              { name: 'department', type: 'ref', ref: { endpoint: '/departments' } },
              { name: 'designation', type: 'ref', ref: { endpoint: '/designations' } },
              { name: 'location' },
              { name: 'employmentType', type: 'select', options: ['full_time', 'part_time', 'contract', 'internship'] },
              { name: 'openings', type: 'number' },
              { name: 'status', type: 'select', options: ['open', 'closed', 'on_hold'] },
              { name: 'description', type: 'textarea' },
            ]}
          />
        </div>
      )}

      {tab === 'cands' && (
        <div className={panelClass}>
          <ResourcePage
            key={key}
            title="Candidates"
            endpoint="/recruitment/candidates"
            filters={[{ name: 'status', label: 'Any status', options: ['applied', 'screening', 'interview', 'offered', 'hired', 'rejected'] }]}
            columns={[
              { label: 'Name', key: 'name' },
              { label: 'Job', key: 'job.title' },
              { label: 'Email', key: 'email' },
              { label: 'Experience', render: (r) => `${r.experienceYears || 0} yrs` },
              { label: 'Interviews', render: (r) => r.interviews?.map((i) => new Date(i.date).toLocaleDateString()).join(', ') },
              { label: 'Status', render: (r) => <Badge value={r.status} /> },
            ]}
            extraActions={(r) => (
              <button className="text-sm font-bold text-emerald-600 hover:text-emerald-800" onClick={() => setIv({ _id: r._id, name: r.name, date: '', mode: 'online', interviewer: '' })}>
                Schedule interview
              </button>
            )}
            fields={[
              { name: 'job', type: 'ref', required: true, ref: { endpoint: '/recruitment/jobs', label: 'title' } },
              { name: 'name', required: true },
              { name: 'email', type: 'email' },
              { name: 'phone' },
              { name: 'experienceYears', type: 'number' },
              { name: 'status', type: 'select', options: ['applied', 'screening', 'interview', 'offered', 'hired', 'rejected'] },
              { name: 'notes', type: 'textarea' },
            ]}
          />
        </div>
      )}

      {iv && (
        <Modal title={`Schedule interview — ${iv.name}`} onClose={() => setIv(null)}>
          <form onSubmit={sched} className="space-y-4">
            <p className="text-sm text-slate-500">Choose an interview time, format and interviewer.</p>
            <Field label="Date & time">
              <input className={fieldClass} type="datetime-local" required onChange={(e) => setIv({ ...iv, date: e.target.value })} />
            </Field>
            <Field label="Mode">
              <select className={fieldClass} value={iv.mode} onChange={(e) => setIv({ ...iv, mode: e.target.value })}>
                <option>online</option>
                <option>onsite</option>
                <option>phone</option>
              </select>
            </Field>
            <Field label="Interviewer">
              <select className={fieldClass} value={iv.interviewer} onChange={(e) => setIv({ ...iv, interviewer: e.target.value })}>
                <option value="">Select interviewer</option>
                {people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </Field>
            <FormActions onCancel={() => setIv(null)} submitLabel="Schedule interview" />
          </form>
        </Modal>
      )}
    </div>
  );
}

/* =========================================================
   PERFORMANCE
========================================================= */

export function Performance() {
  const { can } = useAuth();
  const toast = useToast();

  const [goals, setGoals] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [mine, setMine] = useState({ goals: [], reviews: [] });
  const [people, setPeople] = useState([]);
  const [g, setG] = useState(null);
  const [r, setR] = useState(null);

  const load = () => {
    api.get('/performance/mine').then((x) => setMine(x.data));
    api.get('/performance/goals').then((x) => setGoals(x.data));
    api.get('/performance/reviews').then((x) => setReviews(x.data));
  };

  useEffect(() => {
    load();
    api.get('/employees/team').then((x) => setPeople(x.data));
  }, []);

  const mgr = can('performance.manage') || can('tasks.assign');

  const saveG = async (e) => {
    e.preventDefault();
    try {
      await api.post('/performance/goals', g);
      setG(null);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const saveR = async (e) => {
    e.preventDefault();
    try {
      await api.post('/performance/reviews', { ...r, rating: +r.rating });
      setR(null);
      load();
      toast('Review submitted');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const prog = async (x, progress) => {
    try {
      await api.patch(`/performance/goals/${x._id}`, {
        progress,
        status: progress >= 100 ? 'completed' : 'in_progress',
      });
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Performance"
      actions={
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={() => setG({ title: '', user: '' })}>+ Goal</button>
          {mgr && (
            <button
              className="btn-primary"
              onClick={() => setR({
                user: '',
                period: `${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`,
                rating: 3,
              })}
            >
              + Review
            </button>
          )}
        </div>
      }
    >
      <Hero
        eyebrow="People development"
        title="Performance & growth"
        description="Track personal goals, review progress and manage employee performance evaluations."
        icon="↗"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <MetricCard label="My goals" value={mine.goals.length} icon="◎" tint="indigo" />
        <MetricCard label="Feedback received" value={mine.reviews.length} icon="✦" tint="blue" />
        {mgr && <MetricCard label="Team goals" value={goals.filter((x) => x.user?._id).length} icon="♧" tint="emerald" />}
      </div>

      <div className="space-y-5">
        <div className={`${panelClass} p-4`}>
          <SectionHeading title="My goals" subtitle="Update your goal progress as you complete milestones." />
          <Table
            rows={mine.goals}
            columns={[
              { label: 'Goal', key: 'title' },
              { label: 'Due date', render: (x) => fmtDate(x.dueDate) },
              {
                label: 'Progress',
                render: (x) => (
                  <div className="flex min-w-28 items-center gap-2">
                    <input className="w-24 accent-indigo-600" type="range" min="0" max="100" step="10" value={x.progress} onChange={(e) => prog(x, +e.target.value)} />
                    <span className="text-xs font-bold text-indigo-700">{x.progress}%</span>
                  </div>
                ),
              },
              { label: 'Status', render: (x) => <Badge value={x.status} /> },
            ]}
          />
        </div>

        <div className={`${panelClass} p-4`}>
          <SectionHeading title="Feedback received" subtitle="Performance reviews and feedback shared with you." />
          <Table
            rows={mine.reviews}
            columns={[
              { label: 'Period', key: 'period' },
              { label: 'Rating', render: (x) => <span className="font-bold tracking-wider text-amber-500">{'★'.repeat(x.rating)}</span> },
              { label: 'Reviewer', key: 'reviewer.name' },
              { label: 'Strengths', key: 'strengths' },
              { label: 'Improve', key: 'improvements' },
              { label: 'Comments', key: 'comments' },
            ]}
          />
        </div>

        {mgr && (
          <>
            <div className={`${panelClass} p-4`}>
              <SectionHeading title="Team goals" subtitle="Monitor the progress of employee goals." />
              <Table
                rows={goals.filter((x) => x.user?._id)}
                columns={[
                  { label: 'Employee', key: 'user.name' },
                  { label: 'Goal', key: 'title' },
                  { label: 'Progress', render: (x) => <span className="font-bold text-indigo-700">{x.progress}%</span> },
                  { label: 'Status', render: (x) => <Badge value={x.status} /> },
                ]}
              />
            </div>

            <div className={`${panelClass} p-4`}>
              <SectionHeading title="Evaluation reports" subtitle="Review submitted employee evaluations." />
              <Table
                rows={reviews}
                columns={[
                  { label: 'Employee', key: 'user.name' },
                  { label: 'Period', key: 'period' },
                  { label: 'Rating', render: (x) => <span className="font-bold text-amber-500">{'★'.repeat(x.rating)}</span> },
                  { label: 'Reviewer', key: 'reviewer.name' },
                ]}
              />
            </div>
          </>
        )}
      </div>

      {g && (
        <Modal title="Create performance goal" onClose={() => setG(null)}>
          <form onSubmit={saveG} className="space-y-4">
            {mgr && (
              <Field label="Assign goal to">
                <select className={fieldClass} value={g.user} onChange={(e) => setG({ ...g, user: e.target.value })}>
                  <option value="">Myself</option>
                  {people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Goal title">
              <input className={fieldClass} required value={g.title} onChange={(e) => setG({ ...g, title: e.target.value })} />
            </Field>
            <Field label="Due date">
              <input className={fieldClass} type="date" onChange={(e) => setG({ ...g, dueDate: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setG(null)} submitLabel="Save goal" />
          </form>
        </Modal>
      )}

      {r && (
        <Modal title="Performance review" onClose={() => setR(null)}>
          <form onSubmit={saveR} className="space-y-4">
            <Field label="Employee">
              <select className={fieldClass} required value={r.user} onChange={(e) => setR({ ...r, user: e.target.value })}>
                <option value="">Select employee</option>
                {people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Review period">
                <input className={fieldClass} required value={r.period} onChange={(e) => setR({ ...r, period: e.target.value })} />
              </Field>
              <Field label="Rating (1–5)">
                <input className={fieldClass} type="number" min="1" max="5" value={r.rating} onChange={(e) => setR({ ...r, rating: e.target.value })} />
              </Field>
            </div>
            {['strengths', 'improvements', 'comments'].map((k) => (
              <Field key={k} label={k.charAt(0).toUpperCase() + k.slice(1)}>
                <textarea className={fieldClass} rows={3} onChange={(e) => setR({ ...r, [k]: e.target.value })} />
              </Field>
            ))}
            <FormActions onCancel={() => setR(null)} submitLabel="Submit review" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   DOCUMENTS
========================================================= */

export function Documents() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);

  const load = () => api.get('/documents').then((r) => setRows(r.data));

  useEffect(() => {
    load();
  }, []);

  const up = async (e) => {
    e.preventDefault();

    const fd = new FormData();
    fd.append('title', f.title);
    fd.append('category', f.category);
    fd.append('visibility', f.visibility);
    fd.append('file', f.file);

    try {
      await api.post('/documents', fd);
      setF(null);
      load();
      toast('Uploaded');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const dl = async (d) => {
    const r = await api.get(`/documents/${d._id}/download`, { responseType: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(r.data);
    a.download = d.file.originalName;
    a.click();
  };

  const del = async (d) => {
    if (await confirm({ title: 'Delete document?', message: 'This cannot be undone.', danger: true, confirmText: 'Delete' })) {
      try {
        await api.delete(`/documents/${d._id}`);
        load();
      } catch (e) {
        toast(errMsg(e), 'err');
      }
    }
  };

  return (
    <Page
      title="Documents"
      actions={<button className="btn-primary" onClick={() => setF({ title: '', category: 'other', visibility: 'private', file: null })}>+ Upload document</button>}
    >
      <Hero
        eyebrow="Company resources"
        title="Document center"
        description="Securely manage your company documents, certificates, policies and employee files."
        icon="▤"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total documents" value={rows.length} icon="▤" tint="indigo" />
        <MetricCard label="Available actions" value="Download" detail="Access your uploaded files" icon="↓" tint="blue" />
        <MetricCard label="Storage" value="5 MB" detail="Maximum upload size per file" icon="◈" tint="emerald" />
      </div>

      <div className={`${panelClass} p-4`}>
        <SectionHeading title="All documents" subtitle="Your accessible company files and records." />
        <Table
          rows={rows}
          columns={[
            { label: 'Document', render: (d) => <div><p className="font-semibold text-slate-800">{d.title}</p><p className="text-xs text-slate-400">{d.file?.originalName}</p></div> },
            { label: 'Category', render: (d) => <Badge value={d.category} /> },
            { label: 'Owner', key: 'owner.name' },
            { label: 'Visibility', key: 'visibility' },
            { label: 'Size', render: (d) => `${Math.round((d.file?.size || 0) / 1024)} KB` },
            { label: 'Uploaded', render: (d) => fmtDate(d.createdAt) },
            {
              label: 'Actions',
              render: (d) => (
                <div className="flex flex-wrap gap-2">
                  <button className="text-xs font-bold text-indigo-600 hover:text-indigo-800" onClick={() => dl(d)}>Download</button>
                  <button className="text-xs font-bold text-rose-600 hover:text-rose-800" onClick={() => del(d)}>Delete</button>
                </div>
              ),
            },
          ]}
        />
      </div>

      {f && (
        <Modal title="Upload document" onClose={() => setF(null)}>
          <form onSubmit={up} className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-700">
              Supported formats: PDF, PNG, JPG, DOC and DOCX. Maximum size: 5 MB.
            </div>
            <Field label="Document title">
              <input className={fieldClass} required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </Field>
            <Field label="Category">
              <select className={fieldClass} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {['resume', 'offer_letter', 'joining', 'certificate', 'policy', 'other'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            {can('documents.manage') && (
              <Field label="Visibility">
                <select className={fieldClass} value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
                  <option>private</option>
                  <option>company</option>
                </select>
              </Field>
            )}
            <Field label="Choose file">
              <input
                className="block w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-3 file:py-2 file:text-xs file:font-bold file:text-indigo-700"
                type="file"
                required
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={(e) => setF({ ...f, file: e.target.files[0] })}
              />
            </Field>
            <FormActions onCancel={() => setF(null)} submitLabel="Upload document" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   HR REQUESTS
========================================================= */

export function HrRequests() {
  const { can } = useAuth();
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);
  const [h, setH] = useState(null);

  const load = () => api.get('/hr-requests').then((r) => setRows(r.data));

  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post('/hr-requests', f);
      setF(null);
      load();
      toast('Sent to HR');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const respond = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/hr-requests/${h._id}`, { status: h.status, response: h.response });
      setH(null);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="HR requests"
      actions={<button className="btn-primary" onClick={() => setF({ type: 'general', subject: '', description: '' })}>+ New request</button>}
    >
      <Hero
        eyebrow="Employee services"
        title="HR help center"
        description="Submit employee requests and track responses from your HR team."
        icon="✉"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <MetricCard label="Total requests" value={rows.length} icon="▤" tint="indigo" />
        <MetricCard label="Open requests" value={rows.filter((r) => r.status === 'open').length} icon="◷" tint="amber" />
        <MetricCard label="Resolved" value={rows.filter((r) => r.status === 'resolved').length} icon="✓" tint="emerald" />
      </div>

      <div className={`${panelClass} p-4`}>
        <SectionHeading title="Request history" subtitle="Your submitted HR requests and their current status." />
        <Table
          rows={rows}
          columns={[
            { label: 'Employee', key: 'user.name' },
            { label: 'Type', render: (r) => <Badge value={r.type} /> },
            { label: 'Subject', key: 'subject' },
            { label: 'Status', render: (r) => <Badge value={r.status} /> },
            { label: 'HR response', key: 'response' },
            {
              label: 'Action',
              render: (r) => can('hr_requests.manage') && (
                <button className="text-sm font-bold text-indigo-600 hover:text-indigo-800" onClick={() => setH(r)}>Respond</button>
              ),
            },
          ]}
        />
      </div>

      {f && (
        <Modal title="New HR request" onClose={() => setF(null)}>
          <form onSubmit={save} className="space-y-4">
            <Field label="Request type">
              <select className={fieldClass} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
                {['general', 'certificate', 'salary', 'policy', 'grievance', 'other'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Subject">
              <input className={fieldClass} required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
            </Field>
            <Field label="Details">
              <textarea className={fieldClass} rows={4} onChange={(e) => setF({ ...f, description: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setF(null)} submitLabel="Submit request" />
          </form>
        </Modal>
      )}

      {h && (
        <Modal title={h.subject} onClose={() => setH(null)}>
          <form onSubmit={respond} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{h.description}</div>
            <Field label="Status">
              <select className={fieldClass} value={h.status} onChange={(e) => setH({ ...h, status: e.target.value })}>
                {['open', 'in_progress', 'resolved'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="HR response">
              <textarea className={fieldClass} rows={4} value={h.response || ''} onChange={(e) => setH({ ...h, response: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setH(null)} submitLabel="Save response" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   EXIT MANAGEMENT
========================================================= */

export function Exit() {
  const { can } = useAuth();
  const toast = useToast();

  const [mine, setMine] = useState([]);
  const [all, setAll] = useState([]);
  const [f, setF] = useState(null);

  const load = () => {
    api.get('/exit/mine').then((r) => setMine(r.data));
    if (can('exit.manage')) api.get('/exit').then((r) => setAll(r.data));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/exit', f);
      setF(null);
      load();
      toast('Resignation submitted');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const upd = async (r, body) => {
    try {
      await api.patch(`/exit/${r._id}`, body);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const toggle = (r, i) => upd(r, {
    checklist: r.checklist.map((c, idx) => (idx === i ? { ...c, done: !c.done } : c)),
  });

  return (
    <Page
      title="Resignation & exit"
      actions={<button className="btn-ghost" onClick={() => setF({ reason: '', noticePeriodDays: 30 })}>Submit resignation</button>}
    >
      <Hero
        eyebrow="Employee lifecycle"
        title="Resignation & exit"
        description="Submit resignation requests, monitor notice periods and manage employee clearance."
        icon="↗"
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <MetricCard label="My requests" value={mine.length} icon="▤" tint="indigo" />
        <MetricCard label="Pending requests" value={mine.filter((r) => r.status === 'pending').length} icon="◷" tint="amber" />
        <MetricCard label="Completed exits" value={mine.filter((r) => r.status === 'completed').length} icon="✓" tint="emerald" />
      </div>

      <div className={`${panelClass} p-4`}>
        <SectionHeading title="My exit requests" subtitle="Track your resignation and clearance status." />
        <Table
          rows={mine}
          columns={[
            { label: 'Submitted', render: (r) => fmtDate(r.createdAt) },
            { label: 'Last working day', render: (r) => fmtDate(r.lastWorkingDay) },
            { label: 'Notice period', render: (r) => `${r.noticePeriodDays} days` },
            { label: 'Status', render: (r) => <Badge value={r.status} /> },
            { label: 'Clearance', render: (r) => <Badge value={r.clearance} /> },
          ]}
        />
      </div>

      {can('exit.manage') && (
        <div className="mt-5">
          <SectionHeading title="All exit requests" subtitle="Review employee resignation and clearance progress." />
          <div className="grid gap-4 lg:grid-cols-2">
            {all.map((r) => (
              <div key={r._id} className={`${panelClass} overflow-hidden p-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-800">{r.user?.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">Last working day: {fmtDate(r.lastWorkingDay)}</p>
                  </div>
                  <Badge value={r.status} />
                </div>

                <div className="mt-3 rounded-xl bg-slate-50/80 p-3 text-sm text-slate-600">{r.reason}</div>

                <div className="my-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Clearance checklist</p>
                  <div className="space-y-2">
                    {r.checklist.map((c, i) => (
                      <label key={i} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 bg-white/70 p-2.5 text-sm text-slate-700 transition hover:bg-indigo-50/50">
                        <input className="h-4 w-4 accent-indigo-600" type="checkbox" checked={c.done} onChange={() => toggle(r, i)} />
                        <span className={c.done ? 'text-slate-400 line-through' : 'font-medium'}>{c.item}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {r.status === 'pending' && (
                    <>
                      <button className="btn-primary" onClick={() => upd(r, { status: 'approved' })}>Approve</button>
                      <button className="btn-danger" onClick={() => upd(r, { status: 'rejected' })}>Reject</button>
                    </>
                  )}
                  {r.status === 'approved' && (
                    <>
                      <button className="btn-ghost" onClick={() => upd(r, { clearance: 'cleared' })}>Mark cleared</button>
                      <button className="btn-primary" onClick={() => upd(r, { status: 'completed' })}>Complete exit</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {f && (
        <Modal title="Submit resignation" onClose={() => setF(null)}>
          <form onSubmit={submit} className="space-y-4">
            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-xs text-amber-700">
              Your resignation will be submitted for review by the appropriate HR team.
            </div>
            <Field label="Reason for resignation">
              <textarea className={fieldClass} rows={4} onChange={(e) => setF({ ...f, reason: e.target.value })} />
            </Field>
            <Field label="Notice period (days)">
              <input className={fieldClass} type="number" min="0" value={f.noticePeriodDays} onChange={(e) => setF({ ...f, noticePeriodDays: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setF(null)} submitLabel="Submit resignation" />
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   PAYROLL ADJUSTMENTS
========================================================= */

function Adjustments({ month, people }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);

  const load = useCallback(
    () => api.get('/payroll/adjustments', { params: { month } }).then((r) => setRows(r.data)),
    [month]
  );

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post('/payroll/adjustments', { ...f, month, amount: +f.amount });
      setF(null);
      load();
      toast('Added. Re-run Generate to include it in the payslip.');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const del = async (a) => {
    try {
      await api.delete(`/payroll/adjustments/${a._id}`);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeading
        title="Payroll adjustments"
        subtitle="Add bonuses, incentives, manual overtime or deductions."
        action={<button className="btn-primary" onClick={() => setF({ user: '', type: 'bonus', amount: '', note: '' })}>+ Add adjustment</button>}
      />

      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs leading-relaxed text-indigo-700">
        Overtime from attendance is calculated automatically. Add manual adjustments here, then press Generate to include them in the payslip.
      </div>

      <Table
        rows={rows}
        empty="No adjustments this month"
        columns={[
          { label: 'Employee', render: (r) => <span className="font-semibold">{r.user?.name}</span> },
          { label: 'Type', render: (r) => <Badge value={r.type === 'deduction' ? 'rejected' : 'approved'} label={r.type} /> },
          { label: 'Amount', render: (r) => <b>{money(r.amount)}</b> },
          { label: 'Note', key: 'note' },
          { label: 'Action', render: (r) => <button className="text-xs font-bold text-rose-600 hover:text-rose-800" onClick={() => del(r)}>Remove</button> },
        ]}
      />

      {f && (
        <Modal title="Payroll adjustment" onClose={() => setF(null)}>
          <form onSubmit={save} className="space-y-4">
            <Field label="Employee">
              <select className={fieldClass} required value={f.user} onChange={(e) => setF({ ...f, user: e.target.value })}>
                <option value="">Select employee</option>
                {people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Adjustment type">
              <select className={fieldClass} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
                {['bonus', 'incentive', 'overtime', 'deduction'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Amount">
              <input className={fieldClass} type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            </Field>
            <Field label="Note">
              <input className={fieldClass} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </Field>
            <FormActions onCancel={() => setF(null)} submitLabel="Add adjustment" />
          </form>
        </Modal>
      )}
    </div>
  );
}

/* =========================================================
   PAYMENT HISTORY
========================================================= */

function PayHistory({ people }) {
  const [u, setU] = useState('');
  const [rows, setRows] = useState([]);

  useEffect(() => {
    if (u) api.get('/payroll/history', { params: { user: u } }).then((r) => setRows(r.data));
    else setRows([]);
  }, [u]);

  return (
    <div className="space-y-4">
      <SectionHeading title="Payment history" subtitle="View an employee's historical salary payments." />
      <div className="max-w-sm">
        <Field label="Select employee">
          <select className={fieldClass} value={u} onChange={(e) => setU(e.target.value)}>
            <option value="">Select employee...</option>
            {people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </Field>
      </div>
      <Table
        rows={rows}
        columns={[
          { label: 'Month', key: 'month' },
          { label: 'Net paid', render: (r) => <b className="text-emerald-700">{money(r.net)}</b> },
          { label: 'Paid on', render: (r) => fmtDate(r.paidOn) },
          { label: 'Reference', key: 'paymentRef' },
        ]}
        empty={u ? 'No payments yet' : 'Pick an employee to see their salary payment history'}
      />
    </div>
  );
}
