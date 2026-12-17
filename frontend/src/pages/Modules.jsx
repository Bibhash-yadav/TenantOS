
import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import { Page as BasePage, Table, Badge, Modal, Field, Stat, Tabs, ProgressBar, EmptyState, useToast, useConfirm, fmtDate, money, toInputDate } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth.jsx';
import { downloadFile } from '../lib/files.js';

const useDir = () => { const [p, setP] = useState([]); useEffect(() => { api.get('/employees/directory').then((r) => setP(r.data || [])).catch(() => { }); }, []); return p; };
const Sel = ({ value, onChange, options, placeholder, ...r }) => <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...r}>{placeholder !== undefined && <option value="">{placeholder}</option>}{options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? String(o).replace(/_/g, ' ')}</option>)}</select>;

/* ================= PREMIUM TENANTOS PAGE WRAPPER ================= */

function Page({ children, ...props }) {
  return (
    <div className="tos-premium">
      <BasePage {...props}>
        {children}
      </BasePage>
    </div>
  );
}

/* ================= Assets ================= */

export function Assets() {
  const toast = useToast(); const confirm = useConfirm(); const people = useDir();
  const [rows, setRows] = useState([]); const [rep, setRep] = useState(null); const [f, setF] = useState(null); const [as, setAs] = useState(null); const [det, setDet] = useState(null); const [flt, setFlt] = useState({ status: '', search: '' }); const [branches, setBranches] = useState([]);

  const load = useCallback(() => {
    api.get('/assets', { params: flt }).then((r) => setRows(r.data));
    api.get('/assets/report').then((r) => setRep(r.data));
  }, [flt]);

  useEffect(() => {
    load();
    api.get('/branches').then((r) => setBranches(r.data)).catch(() => { });
  }, [load]);

  const save = async (e) => {
    e.preventDefault();
    try {
      f._id ? await api.put(`/assets/${f._id}`, f) : await api.post('/assets', f);
      setF(null); load(); toast('Saved');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const assign = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/assets/${as._id}/assign`, { user: as.user, note: as.note });
      setAs(null); load(); toast('Assigned');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const ret = async (a) => {
    if (!(await confirm({ title: `Return ${a.tag}?`, message: `${a.name} will be marked as returned.`, confirmText: 'Return' }))) return;
    const dmg = await confirm({ title: 'Is it damaged?', message: 'Damaged assets are sent to maintenance instead of becoming available.', confirmText: 'Yes, damaged', cancelText: 'No, it is fine' });
    try {
      await api.post(`/assets/${a._id}/return`, { damaged: !!dmg });
      load(); toast('Returned');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const open = async (a) => setDet((await api.get(`/assets/${a._id}`)).data);

  const maint = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/assets/${det._id}/maintenance`, det.m);
      setDet((await api.get(`/assets/${det._id}`)).data); load();
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const status = async (a, s) => {
    try {
      await api.patch(`/assets/${a._id}/status`, { status: s });
      load(); setDet(null);
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  return <Page title="Assets" subtitle="Laptops, phones and equipment — ownership, maintenance and history" actions={<button className="btn-primary" onClick={() => setF({ tag: '', name: '', category: 'laptop', serial: '', cost: 0 })}><Icon name="plus" size={16} /> Add asset</button>}>
    {rep && <div className="mt-4 grid grid-cols-1 min-w-0 gap-4 lg:grid-cols-2">
      <Stat label="Total assets" value={rep.total} icon="monitor" />
      <Stat label="Assigned" value={rep.byStatus.assigned || 0} icon="user-check" tint="green" />
      <Stat label="In maintenance" value={rep.byStatus.maintenance || 0} icon="alert" tint="amber" />
      <Stat label="Asset value" value={money(rep.totalCost)} sub={`Maintenance ${money(rep.maintenanceCost)}`} icon="dollar" tint="indigo" />
    </div>}

    <div className="flex flex-wrap gap-2">
      <input className="input w-52" placeholder="Search tag / name / serial" value={flt.search} onChange={(e) => setFlt({ ...flt, search: e.target.value })} />
      <Sel value={flt.status} onChange={(v) => setFlt({ ...flt, status: v })} placeholder="All statuses" options={['available', 'assigned', 'maintenance', 'retired']} />
    </div>

    <Table rows={rows} onRowClick={open} columns={[
      { label: 'Tag', render: (r) => <b>{r.tag}</b> },
      { label: 'Name', key: 'name' },
      { label: 'Category', render: (r) => r.category },
      { label: 'Status', render: (r) => <Badge value={r.status} /> },
      { label: 'Holder', render: (r) => r.assignedTo?.name || '—' },
      { label: '', render: (r) => <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
        {r.status === 'available' && <button className="btn-primary btn-sm" onClick={() => setAs({ _id: r._id, user: '', note: '' })}>Assign</button>}
        {r.status === 'assigned' && <button className="btn-ghost btn-sm" onClick={() => ret(r)}>Return</button>}
      </div> }
    ]} empty="No assets yet" />

    {f && <Modal title={f._id ? 'Edit asset' : 'Add asset'} onClose={() => setF(null)}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Asset tag"><input className="input" required value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} /></Field>
          <Field label="Category"><Sel value={f.category} onChange={(v) => setF({ ...f, category: v })} options={['laptop', 'phone', 'monitor', 'accessory', 'furniture', 'vehicle', 'other']} /></Field>
        </div>

        <Field label="Name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Serial no."><input className="input" value={f.serial || ''} onChange={(e) => setF({ ...f, serial: e.target.value })} /></Field>
          <Field label="Cost"><input className="input" type="number" min="0" value={f.cost || 0} onChange={(e) => setF({ ...f, cost: +e.target.value })} /></Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Purchase date"><input className="input" type="date" value={toInputDate(f.purchaseDate)} onChange={(e) => setF({ ...f, purchaseDate: e.target.value })} /></Field>
          <Field label="Branch"><Sel value={f.branch?._id || f.branch} onChange={(v) => setF({ ...f, branch: v })} placeholder="—" options={branches.map((b) => ({ value: b._id, label: b.name }))} /></Field>
        </div>

        <button className="btn-primary w-full">Save</button>
      </form>
    </Modal>}

    {as && <Modal title="Assign asset" onClose={() => setAs(null)}>
      <form onSubmit={assign} className="space-y-3">
        <Field label="Employee"><Sel required value={as.user} onChange={(v) => setAs({ ...as, user: v })} placeholder="Select…" options={people.map((p) => ({ value: p._id, label: `${p.name} (${p.employeeId || ''})` }))} /></Field>
        <Field label="Note"><input className="input" value={as.note} onChange={(e) => setAs({ ...as, note: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!as.user}>Assign</button>
      </form>
    </Modal>}

    {det && <Modal title={`${det.tag} · ${det.name}`} onClose={() => setDet(null)} wide>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2">
          <Badge value={det.status} />
          <span>{det.category}</span>
          {det.serial && <span>S/N {det.serial}</span>}
          <span>Holder: {det.assignedTo?.name || '—'}</span>
          <button className="btn-ghost btn-sm" onClick={() => setF(det) || setDet(null)}>Edit</button>
          {det.status !== 'assigned' && det.status !== 'retired' && <button className="btn-ghost btn-sm" onClick={() => status(det, 'retired')}>Retire</button>}
          {det.status === 'maintenance' && <button className="btn-ghost btn-sm" onClick={() => status(det, 'available')}>Back to available</button>}
        </div>

        <div>
          <h4 className="mb-1 font-semibold">History</h4>
          {det.history.map((h) => <div key={h._id} className="border-b border-slate-100 py-1">{fmtDate(h.at)} · <b>{h.action}</b> {h.user?.name && `→ ${h.user.name}`} {h.note && `· ${h.note}`}</div>)}
        </div>

        <div>
          <h4 className="mb-1 font-semibold">Maintenance</h4>
          {det.maintenance.map((m) => <div key={m._id} className="border-b border-slate-100 py-1">{fmtDate(m.date)} · {m.description} · {money(m.cost)}</div>)}
          <form onSubmit={maint} className="mt-2 flex flex-wrap gap-2">
            <input className="input flex-1" required placeholder="Describe the work" value={det.m?.description || ''} onChange={(e) => setDet({ ...det, m: { ...det.m, description: e.target.value } })} />
            <input className="input w-28" type="number" min="0" placeholder="Cost" value={det.m?.cost || ''} onChange={(e) => setDet({ ...det, m: { ...det.m, cost: e.target.value } })} />
            <button className="btn-primary">Log</button>
          </form>
        </div>
      </div>
    </Modal>}
  </Page>;
}

export function MyAssets() {
  const [r, setR] = useState(null);
  useEffect(() => { api.get('/assets/mine').then((x) => setR(x.data)); }, []);
  return <Page title="My Assets" subtitle="Equipment assigned to you — return it before your last working day">
    <Table rows={r || []} loading={!r} columns={[
      { label: 'Tag', key: 'tag' },
      { label: 'Name', key: 'name' },
      { label: 'Category', key: 'category' },
      { label: 'Serial', render: (x) => x.serial || '—' }
    ]} empty="No assets assigned to you" />
  </Page>;
}

/* ================= Expenses ================= */

const CATS = ['travel', 'food', 'accommodation', 'supplies', 'software', 'training', 'other'];

export function Expenses() {
  const { can, user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [tab, setTab] = useState('mine');
  const [mine, setMine] = useState([]);
  const [queue, setQueue] = useState([]);
  const [hist, setHist] = useState([]);
  const [f, setF] = useState(null);
  const [projects, setProjects] = useState([]);

  const approver = can('expenses.approve') || ['manager', 'dept_head', 'company_admin', 'team_leader'].includes(user.role);

  const load = useCallback(() => {
    api.get('/expenses/mine').then((r) => setMine(r.data));
    if (approver) {
      api.get('/expenses/queue').then((r) => setQueue(r.data));
      if (can('expenses.approve')) api.get('/expenses/history').then((r) => setHist(r.data));
    }
  }, [approver]);

  useEffect(() => {
    load();
    api.get('/projects').then((r) => setProjects(r.data.data || r.data)).catch(() => { });
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    ['title', 'category', 'amount', 'date', 'notes', 'project'].forEach((k) => f[k] && fd.append(k, f[k]));
    (f.files || []).forEach((x) => fd.append('receipts', x));
    try {
      await api.post('/expenses', fd);
      setF(null); load(); toast('Claim submitted');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const decide = async (x, decision) => {
    let note;
    if (decision === 'reject') {
      note = await confirm({ title: 'Reject claim', message: 'Reason for rejection', input: true, confirmText: 'Reject' });
      if (!note) return;
    }
    try { await api.post(`/expenses/${x._id}/decision`, { decision, note }); load(); }
    catch (er) { toast(errMsg(er), 'err'); }
  };

  const reimb = async (x) => {
    try { await api.post(`/expenses/${x._id}/reimburse`, {}); load(); toast('Marked reimbursed'); }
    catch (er) { toast(errMsg(er), 'err'); }
  };

  const withdraw = async (x) => {
    try { await api.delete(`/expenses/${x._id}`); load(); }
    catch (er) { toast(errMsg(er), 'err'); }
  };

  const chain = (x) => <div className="flex flex-wrap items-center gap-1">{x.steps.map((s, i) => <span key={i} className={`badge badge-${s.status === 'approved' ? 'green' : s.status === 'rejected' ? 'rose' : i === x.currentStep && x.status === 'pending' ? 'amber' : 'slate'}`} title={s.by?.name ? `${s.by.name}${s.note ? ': ' + s.note : ''}` : ''}>{s.role.replace('_', ' ')}</span>)}</div>;

  const receipts = (x) => (x.receipts || []).map((r) => <button key={r._id} className="chip" onClick={() => downloadFile(`/expenses/${x._id}/receipts/${r._id}`, r.originalName)}><Icon name="paperclip" size={12} />{r.originalName.slice(0, 14)}</button>);

  const base = [
    { label: 'Claim', render: (x) => <div><b>{x.title}</b><div className="text-xs text-slate-500">{x.category} · {fmtDate(x.date)}</div></div> },
    { label: 'Amount', render: (x) => <b>{money(x.amount)}</b> }
  ];

  return <Page title="Expenses" subtitle="Claims, receipts and multi-level approval" actions={<button className="btn-primary" onClick={() => setF({ title: '', category: 'travel', amount: '', date: new Date().toISOString().slice(0, 10), files: [] })}><Icon name="plus" size={16} /> New claim</button>}>
    <Tabs value={tab} onChange={setTab} tabs={[
      { key: 'mine', label: 'My claims', icon: 'receipt' },
      ...(approver ? [{ key: 'queue', label: 'Approvals', icon: 'check-circle', count: queue.filter((q) => q.canAct || q.canReimburse).length }] : []),
      ...(can('expenses.approve') ? [{ key: 'hist', label: 'History', icon: 'history' }] : [])
    ]} />

    {tab === 'mine' && <Table rows={mine} columns={[
      ...base,
      { label: 'Approval chain', render: chain },
      { label: 'Status', render: (x) => <Badge value={x.status} /> },
      { label: 'Receipts', hideBelow: 'xl', render: (x) => <div className="flex flex-wrap gap-1">{receipts(x)}</div> },
      { label: 'Reimbursement', hideBelow: 'xl', render: (x) => x.paymentRef ? `${x.paymentRef} · ${fmtDate(x.reimbursedOn)}` : '—' },
      { label: '', render: (x) => x.status === 'pending' && x.currentStep === 0 && <button className="btn-ghost btn-sm" onClick={() => withdraw(x)}>Withdraw</button> }
    ]} empty="No claims yet" />}

    {tab === 'queue' && <Table rows={queue} columns={[
      { label: 'Employee', render: (x) => x.user?.name },
      ...base,
      { label: 'Chain', render: chain },
      { label: 'Receipts', hideBelow: 'xl', render: (x) => <div className="flex flex-wrap gap-1">{receipts(x)}</div> },
      { label: '', render: (x) => <div className="flex gap-1">
        {x.canAct && <>
          <button className="btn-primary btn-sm" onClick={() => decide(x, 'approve')}>Approve</button>
          <button className="btn-ghost btn-sm" onClick={() => decide(x, 'reject')}>Reject</button>
        </>}
        {x.canReimburse && <button className="btn-primary btn-sm" onClick={() => reimb(x)}>Mark reimbursed</button>}
        {!x.canAct && !x.canReimburse && <Badge value={x.status} />}
      </div> }
    ]} empty="Nothing waiting" />}

    {tab === 'hist' && <Table rows={hist} columns={[
      { label: 'Employee', render: (x) => x.user?.name },
      ...base,
      { label: 'Status', render: (x) => <Badge value={x.status} /> },
      { label: 'Ref', render: (x) => x.paymentRef || '—' }
    ]} empty="No history" />}

    {f && <Modal title="New expense claim" onClose={() => setF(null)}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Title"><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Category"><Sel value={f.category} onChange={(v) => setF({ ...f, category: v })} options={CATS} /></Field>
          <Field label="Amount"><input className="input" type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Date"><input className="input" type="date" value={f.date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Project (optional)"><Sel value={f.project} onChange={(v) => setF({ ...f, project: v })} placeholder="—" options={projects.map((p) => ({ value: p._id, label: p.name }))} /></Field>
        </div>

        <Field label="Receipts / bills" hint="PDF, PNG, JPG — up to 5"><input type="file" multiple className="input" onChange={(e) => setF({ ...f, files: [...e.target.files].slice(0, 5) })} /></Field>
        <Field label="Notes"><textarea className="input" rows={2} value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <button className="btn-primary w-full">Submit claim</button>
      </form>
    </Modal>}
  </Page>;
}

/* ================= Learning ================= */

export function Learning() {
  const toast = useToast();
  const [courses, setCourses] = useState(null);
  const [sel, setSel] = useState(null);

  const load = () => api.get('/learning/courses').then((r) => setCourses(r.data));
  useEffect(() => { load(); }, []);

  const open = async (c) => {
    const { data } = await api.get(`/learning/courses/${c._id}`);
    setSel({ ...data, answers: [], result: null });
  };

  const enroll = async () => {
    try { await api.post(`/learning/courses/${sel.course._id}/enroll`); await open(sel.course); load(); }
    catch (e) { toast(errMsg(e), 'err'); }
  };

  const lesson = async (i) => {
    try { await api.post(`/learning/courses/${sel.course._id}/lessons`, { index: i }); await open(sel.course); load(); }
    catch (e) { toast(errMsg(e), 'err'); }
  };

  const quiz = async () => {
    try {
      const { data } = await api.post(`/learning/courses/${sel.course._id}/quiz`, { answers: sel.answers });
      toast(data.passed ? `Passed with ${data.score}%` : `Scored ${data.score}% — try again`, data.passed ? 'ok' : 'err');
      const keep = data;
      await open(sel.course);
      setSel((s) => ({ ...s, result: keep }));
      load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const en = sel?.enrollment, c = sel?.course;

  return <Page title="Learning" subtitle="Courses, assessments and certificates">
    {!courses ? null : !courses.length ? <EmptyState icon="book" title="No courses yet" hint="Your learning team will publish courses here." /> :
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((x) => <button key={x._id} onClick={() => open(x)} className="card text-left transition hover:-translate-y-0.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold">{x.title}</h3>
            {x.mandatory && <Badge value="urgent" label="mandatory" />}
          </div>
          <p className="mt-1 line-clamp-2 text-sm text-slate-500">{x.description}</p>
          <div className="mt-2 flex flex-wrap gap-1 text-xs">
            <span className="chip">{x.durationMin} min</span>
            {x.skill && <span className="chip">{x.skill}</span>}
          </div>
          {x.enrollment ? <div className="mt-3">
            <ProgressBar value={x.enrollment.progress} done={x.enrollment.status === 'completed'} />
            <div className="mt-1 text-xs text-slate-500">{x.enrollment.status.replace('_', ' ')} · {x.enrollment.progress}%</div>
          </div> : <div className="mt-3 text-xs text-indigo-600">Not started</div>}
        </button>)}
      </div>}

    {sel && <Modal title={c.title} onClose={() => setSel(null)} wide>
      <div className="space-y-4 text-sm">
        <p>{c.description}</p>
        {!en ? <button className="btn-primary" onClick={enroll}>Enrol in this course</button> : <>
          <ProgressBar value={en.progress} done={en.status === 'completed'} />
          {c.lessons?.map((l, i) => <div key={i} className="flex items-start gap-3 rounded-xl border border-slate-200/70 p-3">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={en.completedLessons.includes(i)} disabled={en.completedLessons.includes(i)} onChange={() => lesson(i)} aria-label={`Complete ${l.title}`} />
            <div>
              <div className="font-medium">{l.title}</div>
              {l.content && <p className="whitespace-pre-wrap text-slate-600">{l.content}</p>}
              {l.url && /^https?:\/\//.test(l.url) && <a className="text-indigo-600 underline" href={l.url} target="_blank" rel="noreferrer noopener">Open material</a>}
            </div>
          </div>)}

          {c.quiz?.length > 0 && <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
            <h4 className="mb-2 font-semibold">Assessment (pass mark {c.passMark}%){en.passed ? ' — passed ✓' : ''}</h4>
            {c.quiz.map((q, qi) => <div key={qi} className="mb-3">
              <div className="font-medium">{qi + 1}. {q.q}</div>
              {q.options.map((o, oi) => <label key={oi} className="flex items-center gap-2 py-0.5">
                <input type="radio" name={`q${qi}`} checked={sel.answers[qi] === oi} onChange={() => setSel({ ...sel, answers: Object.assign([...sel.answers], { [qi]: oi }) })} />
                {o}
              </label>)}
            </div>)}
            <button className="btn-primary" onClick={quiz} disabled={sel.answers.filter((a) => a != null).length < c.quiz.length}>Submit answers</button>
            {sel.result && <div className={`mt-2 font-semibold ${sel.result.passed ? 'text-green-700' : 'text-rose-600'}`}>Score {sel.result.score}% ({sel.result.correct}/{sel.result.total})</div>}
            {en.attempts > 0 && <div className="text-xs text-slate-500">Attempts: {en.attempts} · Best: {en.score}%</div>}
          </div>}

          {en.status === 'completed' && en.certificateNo && <button className="btn-primary" onClick={() => downloadFile(`/learning/certificates/${en._id}`, `${en.certificateNo}.pdf`)}><Icon name="award" size={16} /> Download certificate ({en.certificateNo})</button>}
        </>}
      </div>
    </Modal>}
  </Page>;
}

export function LearningAdmin() {
  const toast = useToast();
  const confirm = useConfirm();
  const [courses, setCourses] = useState([]);
  const [rep, setRep] = useState(null);
  const [f, setF] = useState(null);
  const [as, setAs] = useState(null);
  const [depts, setDepts] = useState([]);
  const people = useDir();

  const load = () => {
    api.get('/learning/courses').then((r) => setCourses(r.data));
    api.get('/learning/report').then((r) => setRep(r.data));
  };

  useEffect(() => {
    load();
    api.get('/departments', { params: { limit: 200 } }).then((r) => setDepts(r.data.data || r.data));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      f._id ? await api.put(`/learning/courses/${f._id}`, f) : await api.post('/learning/courses', f);
      setF(null); load(); toast('Saved');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const assign = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/learning/courses/${as._id}/assign`,
        as.target === 'all' ? { all: true, dueDate: as.dueDate } :
        as.target === 'dept' ? { department: as.dept, dueDate: as.dueDate } :
        { userIds: as.users, dueDate: as.dueDate });
      toast(`Assigned to ${data.assigned} employee(s)`);
      setAs(null); load();
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const del = async (c) => {
    if (!(await confirm({ title: 'Delete course?', message: 'Courses with enrollments are archived instead.' }))) return;
    try {
      const { data } = await api.delete(`/learning/courses/${c._id}`);
      toast(data.message); load();
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const L = (k, tpl, lbl) => <div>
    <div className="mb-1 flex items-center justify-between text-sm font-medium">
      {lbl}
      <button type="button" className="text-indigo-600" onClick={() => setF({ ...f, [k]: [...(f[k] || []), tpl] })}>+ add</button>
    </div>
    {(f[k] || []).map((x, i) => <div key={i} className="mb-2 space-y-1 rounded-xl border border-slate-200 p-2">
      {k === 'lessons' ? <>
        <input className="input" placeholder="Lesson title" value={x.title} onChange={(e) => setF({ ...f, lessons: f.lessons.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)) })} />
        <textarea className="input" rows={2} placeholder="Content" value={x.content || ''} onChange={(e) => setF({ ...f, lessons: f.lessons.map((y, j) => (j === i ? { ...y, content: e.target.value } : y)) })} />
        <input className="input" placeholder="Link (optional)" value={x.url || ''} onChange={(e) => setF({ ...f, lessons: f.lessons.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)) })} />
      </> : <>
        <input className="input" placeholder="Question" value={x.q} onChange={(e) => setF({ ...f, quiz: f.quiz.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)) })} />
        {x.options.map((o, oi) => <div key={oi} className="flex items-center gap-2">
          <input type="radio" name={`ans${i}`} checked={x.answer === oi} onChange={() => setF({ ...f, quiz: f.quiz.map((y, j) => (j === i ? { ...y, answer: oi } : y)) })} title="Correct answer" />
          <input className="input" placeholder={`Option ${oi + 1}`} value={o} onChange={(e) => setF({ ...f, quiz: f.quiz.map((y, j) => (j === i ? { ...y, options: y.options.map((z, k2) => (k2 === oi ? e.target.value : z)) } : y)) })} />
        </div>)}
      </>}
      <button type="button" className="text-xs text-rose-600" onClick={() => setF({ ...f, [k]: f[k].filter((_, j) => j !== i) })}>remove</button>
    </div>)}
  </div>;

  return <Page title="Learning Admin" actions={<button className="btn-primary" onClick={() => setF({ title: '', description: '', durationMin: 30, passMark: 60, lessons: [], quiz: [], active: true })}><Icon name="plus" size={16} /> New course</button>}>
    {rep && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Stat label="Enrollments" value={rep.totalEnrollments} icon="book" />
      <Stat label="Completed" value={rep.completed} icon="check-circle" tint="green" />
      <Stat label="Overdue" value={rep.overdue} icon="alert" tint="rose" />
    </div>}

    <Table rows={courses} columns={[
      { label: 'Course', key: 'title' },
      { label: 'Lessons', render: (c) => c.lessons?.length || 0 },
      { label: 'Questions', render: (c) => c.quiz?.length || 0 },
      { label: 'Status', render: (c) => <Badge value={c.active ? 'active' : 'inactive'} /> },
      { label: '', render: (c) => <div className="flex gap-1">
        <button className="btn-primary btn-sm" onClick={() => setAs({ _id: c._id, target: 'all', users: [], dueDate: '' })}>Assign</button>
        <button className="btn-ghost btn-sm" onClick={() => setF(c)}>Edit</button>
        <button className="btn-ghost btn-sm" onClick={() => del(c)}><Icon name="trash" size={14} /></button>
      </div> }
    ]} empty="No courses" />

    {rep && <>
      <h3 className="font-semibold">Completion tracking</h3>
      <Table rows={rep.rows} columns={[
        { label: 'Employee', key: 'user' },
        { label: 'Course', key: 'course' },
        { label: 'Status', render: (r) => <Badge value={r.status} /> },
        { label: 'Progress', render: (r) => <div className="w-28"><ProgressBar value={r.progress} /></div> },
        { label: 'Score', render: (r) => (r.score != null ? `${r.score}%` : '—') },
        { label: 'Due', render: (r) => fmtDate(r.dueDate) }
      ]} empty="No enrollments yet" />
    </>}

    {f && <Modal title={f._id ? 'Edit course' : 'New course'} onClose={() => setF(null)} wide>
      <form onSubmit={save} className="space-y-3">
        <Field label="Title"><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Description"><textarea className="input" rows={2} value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>

        <div className="mt-4 grid grid-cols-1 min-w-0 gap-4 lg:grid-cols-2">
          <Field label="Skill"><input className="input" value={f.skill || ''} onChange={(e) => setF({ ...f, skill: e.target.value })} /></Field>
          <Field label="Minutes"><input className="input" type="number" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: +e.target.value })} /></Field>
          <Field label="Pass mark %"><input className="input" type="number" value={f.passMark} onChange={(e) => setF({ ...f, passMark: +e.target.value })} /></Field>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={!!f.mandatory} onChange={(e) => setF({ ...f, mandatory: e.target.checked })} />Mandatory</label>
        </div>

        {L('lessons', { title: '', content: '', url: '' }, 'Lessons')}
        {L('quiz', { q: '', options: ['', '', '', ''], answer: 0 }, 'Assessment questions (select the correct option)')}
        <button className="btn-primary w-full">Save course</button>
      </form>
    </Modal>}

    {as && <Modal title="Assign course" onClose={() => setAs(null)}>
      <form onSubmit={assign} className="space-y-3">
        <Field label="Assign to"><Sel value={as.target} onChange={(v) => setAs({ ...as, target: v })} options={[{ value: 'all', label: 'Everyone' }, { value: 'dept', label: 'A department' }, { value: 'users', label: 'Selected employees' }]} /></Field>
        {as.target === 'dept' && <Sel value={as.dept} onChange={(v) => setAs({ ...as, dept: v })} placeholder="Choose department" options={depts.map((d) => ({ value: d._id, label: d.name }))} />}
        {as.target === 'users' && <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border p-2">
          {people.map((p) => <label key={p._id} className="flex gap-2 text-sm"><input type="checkbox" checked={as.users.includes(p._id)} onChange={(e) => setAs({ ...as, users: e.target.checked ? [...as.users, p._id] : as.users.filter((x) => x !== p._id) })} />{p.name}</label>)}
        </div>}
        <Field label="Due date"><input className="input" type="date" value={as.dueDate} onChange={(e) => setAs({ ...as, dueDate: e.target.value })} /></Field>
        <button className="btn-primary w-full">Assign</button>
      </form>
    </Modal>}
  </Page>;
}

/* ================= Recognition ================= */

export function Recognition() {
  const { can } = useAuth();
  const toast = useToast();
  const people = useDir();
  const [feed, setFeed] = useState(null);
  const [lb, setLb] = useState(null);
  const [me, setMe] = useState(null);
  const [f, setF] = useState(null);
  const [tab, setTab] = useState('feed');
  const [period, setPeriod] = useState('month');

  const load = useCallback(() => {
    api.get('/recognition').then((r) => setFeed(r.data));
    api.get('/recognition/leaderboard', { params: { period } }).then((r) => setLb(r.data));
    api.get('/recognition/mine').then((r) => setMe(r.data));
  }, [period]);

  useEffect(() => { load(); }, [load]);

  const give = async (e) => {
    e.preventDefault();
    try {
      await api.post('/recognition', f);
      setF(null); load(); toast('Recognition sent 🎉');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const label = (i) => i.kind === 'employee_of_month' ? '🏆 Employee of the Month' : i.kind === 'badge' ? `🎖️ ${i.badge}` : '👏 Appreciation';

  return <Page title="Recognition" subtitle="Peer appreciation, badges, points and leaderboards" actions={<button className="btn-primary" onClick={() => setF({ to: '', kind: 'kudos', message: '', badge: feed?.badges?.[0] })}><Icon name="gift" size={16} /> Appreciate someone</button>}>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Stat label="My points" value={me?.totalPoints ?? 0} icon="star" tint="amber" />
      <Stat label="My badges" value={me?.badges?.length ?? 0} sub={(me?.badges || []).join(', ')} icon="award" tint="indigo" />
      {lb?.employeeOfMonth && <Stat label="Employee of the month" value={lb.employeeOfMonth} icon="gift" tint="green" />}
    </div>

    <Tabs value={tab} onChange={setTab} tabs={[
      { key: 'feed', label: 'Wall of fame', icon: 'star' },
      { key: 'lb', label: 'Leaderboard', icon: 'award' },
      { key: 'mine', label: 'My history', icon: 'history' }
    ]} />

    {tab === 'feed' && <div className="space-y-2">
      {feed?.items.map((i) => <div key={i._id} className="card">
        <div className="text-sm font-semibold">{label(i)} · {i.to?.name} <span className="font-normal text-slate-500">from {i.from?.name} · {fmtDate(i.createdAt)} · +{i.points} pts</span></div>
        {i.message && <p className="mt-1 text-sm">{i.message}</p>}
      </div>)}
      {feed && !feed.items.length && <EmptyState icon="gift" title="No recognitions yet" hint="Be the first to appreciate a colleague." />}
    </div>}

    {tab === 'lb' && lb && <>
      <div className="flex gap-2">
        <button className={period === 'month' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => setPeriod('month')}>This month</button>
        <button className={period === 'all' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => setPeriod('all')}>All time</button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 font-semibold">Top employees</h3>
          <Table rows={lb.people} columns={[
            { label: '#', render: (r) => lb.people.indexOf(r) + 1 },
            { label: 'Employee', render: (r) => r.user.name },
            { label: 'Dept', render: (r) => r.department },
            { label: 'Points', render: (r) => <b>{r.points}</b> },
            { label: 'Badges', render: (r) => r.badges.join(', ') || '—' }
          ]} empty="No points yet" />
        </div>
        <div>
          <h3 className="mb-2 font-semibold">Department leaderboard</h3>
          <Table rows={lb.departments} columns={[
            { label: '#', render: (r) => lb.departments.indexOf(r) + 1 },
            { label: 'Department', key: 'name' },
            { label: 'Points', render: (r) => <b>{r.points}</b> }
          ]} empty="No points yet" />
        </div>
      </div>
    </>}

    {tab === 'mine' && me && <div className="space-y-2">
      {me.items.map((i) => <div key={i._id} className="card text-sm">
        <b>{label(i)}</b> from {i.from?.name} · {fmtDate(i.createdAt)} · +{i.points}
        {i.message && <p className="mt-1">{i.message}</p>}
      </div>)}
      {!me.items.length && <EmptyState icon="star" title="Nothing yet" />}
    </div>}

    {f && <Modal title="Recognise a colleague" onClose={() => setF(null)}>
      <form onSubmit={give} className="space-y-3">
        <Field label="Colleague"><Sel required value={f.to} onChange={(v) => setF({ ...f, to: v })} placeholder="Select…" options={people.map((p) => ({ value: p._id, label: p.name }))} /></Field>
        {can('performance.manage') && <Field label="Type"><Sel value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: 'kudos', label: 'Peer appreciation (+10)' }, { value: 'badge', label: 'Achievement badge (+25)' }, { value: 'employee_of_month', label: 'Employee of the Month (+100)' }]} /></Field>}
        {f.kind === 'badge' && <Field label="Badge"><Sel value={f.badge} onChange={(v) => setF({ ...f, badge: v })} options={feed.badges} /></Field>}
        <Field label="Message"><textarea className="input" rows={3} required={f.kind === 'kudos'} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
        <button className="btn-primary w-full">Send</button>
      </form>
    </Modal>}
  </Page>;
}

/* ================= Branches ================= */

export function Branches() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const people = useDir();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);
  const [as, setAs] = useState(null);
  const w = can('branch.manage');

  const load = () => api.get('/branches').then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      f._id ? await api.put(`/branches/${f._id}`, f) : await api.post('/branches', f);
      setF(null); load(); toast('Saved');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const del = async (b) => {
    if (!(await confirm({ title: `Delete ${b.name}?` }))) return;
    try { await api.delete(`/branches/${b._id}`); load(); }
    catch (er) { toast(errMsg(er), 'err'); }
  };

  const assign = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/branches/${as._id}/assign`, { userIds: as.users });
      toast(`${data.assigned} moved`); setAs(null); load();
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const here = () => navigator.geolocation?.getCurrentPosition(
    (p) => setF((x) => ({ ...x, geo: { ...(x.geo || {}), lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), radiusM: x.geo?.radiusM || 200 } })),
    () => toast('Location permission denied', 'err')
  );

  return <Page title="Branches" subtitle="Offices and locations, each with its own attendance geofence" actions={w && <button className="btn-primary" onClick={() => setF({ name: '', code: '', city: '', address: '', geo: { radiusM: 200 } })}><Icon name="plus" size={16} /> Add branch</button>}>
    <Table rows={rows} columns={[
      { label: 'Branch', render: (b) => <div>
        <b>{b.name}</b> {b.isHQ && <Badge value="active" label="HQ" />}
        <div className="text-xs text-slate-500">{[b.city, b.state, b.country].filter(Boolean).join(', ')}</div>
      </div> },
      { label: 'Code', render: (b) => b.code || '—' },
      { label: 'Employees', key: 'employees' },
      { label: 'Geofence', render: (b) => (b.geo?.lat != null ? `${b.geo.radiusM} m` : 'Not set') },
      { label: 'Manager', hideBelow: 'xl', render: (b) => b.manager?.name || '—' },
      ...(w ? [{ label: '', render: (b) => <div className="flex gap-1">
        <button className="btn-ghost btn-sm" onClick={() => setAs({ _id: b._id, users: [] })}>Assign staff</button>
        <button className="btn-ghost btn-sm" onClick={() => setF(b)}>Edit</button>
        <button className="btn-ghost btn-sm" onClick={() => del(b)}><Icon name="trash" size={14} /></button>
      </div> }] : [])
    ]} empty="No branches yet" emptyHint="Add your offices; employees can then be assigned to a branch." />

    {f && <Modal title={f._id ? 'Edit branch' : 'Add branch'} onClose={() => setF(null)}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Code"><input className="input" value={f.code || ''} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        </div>

        <Field label="Address"><input className="input" value={f.address || ''} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {['city', 'state', 'country'].map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
            <input className="input" value={f[k] || ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>)}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Latitude"><input className="input" type="number" step="any" value={f.geo?.lat ?? ''} onChange={(e) => setF({ ...f, geo: { ...f.geo, lat: e.target.value } })} /></Field>
          <Field label="Longitude"><input className="input" type="number" step="any" value={f.geo?.lng ?? ''} onChange={(e) => setF({ ...f, geo: { ...f.geo, lng: e.target.value } })} /></Field>
          <Field label="Radius (m)"><input className="input" type="number" min="20" max="5000" value={f.geo?.radiusM ?? 200} onChange={(e) => setF({ ...f, geo: { ...f.geo, radiusM: e.target.value } })} /></Field>
        </div>

        <button type="button" className="btn-ghost btn-sm" onClick={here}><Icon name="map-pin" size={14} /> Use my current location</button>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.isHQ} onChange={(e) => setF({ ...f, isHQ: e.target.checked })} /> Head office</label>
        <button className="btn-primary w-full">Save</button>
      </form>
    </Modal>}

    {as && <Modal title="Assign employees" onClose={() => setAs(null)}>
      <form onSubmit={assign} className="space-y-3">
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border p-2">
          {people.map((p) => <label key={p._id} className="flex gap-2 text-sm">
            <input type="checkbox" checked={as.users.includes(p._id)} onChange={(e) => setAs({ ...as, users: e.target.checked ? [...as.users, p._id] : as.users.filter((x) => x !== p._id) })} />
            {p.name}
          </label>)}
        </div>
        <button className="btn-primary w-full" disabled={!as.users.length}>Assign</button>
      </form>
    </Modal>}
  </Page>;
}

/* ================= Workflow automation builder ================= */

export function Workflows() {
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);
  const people = useDir();

  const load = () => api.get('/workflow/rules').then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      f._id ? await api.put(`/workflow/rules/${f._id}`, f) : await api.post('/workflow/rules', f);
      setF(null); load(); toast('Rule saved');
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const del = async (r) => {
    if (!(await confirm({ title: 'Delete rule?' }))) return;
    await api.delete(`/workflow/rules/${r._id}`);
    load();
  };

  const STEPS = ['reporting_manager', 'hr', 'company_admin'];

  return <Page title="Workflows" subtitle="Build approval and routing rules without code" actions={<>
    <button className="btn-ghost" onClick={() => setF({ entity: 'ticket', name: '', assignRole: 'hr', active: true })}>+ Ticket routing rule</button>
    <button className="btn-primary" onClick={() => setF({ entity: 'expense', name: '', minAmount: 0, maxAmount: '', steps: ['reporting_manager', 'hr'], active: true })}>+ Expense approval rule</button>
  </>}>
    <div className="card text-sm text-slate-600">Expense claims follow the <b>first matching active rule</b> (by amount and category); with no rule the default chain is reporting manager → HR. Ticket rules auto-assign new helpdesk tickets by category / priority. Leave approvals use the built-in manager/HR policy.</div>

    <Table rows={rows} columns={[
      { label: 'Rule', render: (r) => <div><b>{r.name}</b><div className="text-xs text-slate-500">{r.entity}</div></div> },
      { label: 'When', render: (r) => r.entity === 'expense' ? `${money(r.minAmount)}${r.maxAmount != null ? ` – ${money(r.maxAmount)}` : '+'}${r.category ? ` · ${r.category}` : ''}` : `${r.category || 'any category'} · ${r.priority || 'any priority'}` },
      { label: 'Then', render: (r) => r.entity === 'expense' ? r.steps.map((s) => s.replace('_', ' ')).join(' → ') : `assign to ${r.assignUser?.name || r.assignRole}` },
      { label: 'Active', render: (r) => <Badge value={r.active ? 'active' : 'inactive'} /> },
      { label: '', render: (r) => <div className="flex gap-1">
        <button className="btn-ghost btn-sm" onClick={() => setF({ ...r, assignUser: r.assignUser?._id, maxAmount: r.maxAmount ?? '' })}>Edit</button>
        <button className="btn-ghost btn-sm" onClick={() => del(r)}><Icon name="trash" size={14} /></button>
      </div> }
    ]} empty="No custom rules — defaults apply" />

    {f && <Modal title={`${f._id ? 'Edit' : 'New'} ${f.entity} rule`} onClose={() => setF(null)}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Rule name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>

        {f.entity === 'expense' ? <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Min amount"><input className="input" type="number" min="0" value={f.minAmount} onChange={(e) => setF({ ...f, minAmount: e.target.value })} /></Field>
            <Field label="Max amount (blank = no limit)"><input className="input" type="number" min="0" value={f.maxAmount} onChange={(e) => setF({ ...f, maxAmount: e.target.value })} /></Field>
          </div>

          <Field label="Category (optional)"><Sel value={f.category} onChange={(v) => setF({ ...f, category: v })} placeholder="Any" options={CATS} /></Field>

          <div>
            <div className="mb-1 text-sm font-medium">Approval steps (in order)</div>
            {(f.steps || []).map((s, i) => <div key={i} className="mb-1 flex gap-2">
              <Sel value={s} onChange={(v) => setF({ ...f, steps: f.steps.map((x, j) => (j === i ? v : x)) })} options={STEPS} />
              <button type="button" className="btn-ghost btn-sm" onClick={() => setF({ ...f, steps: f.steps.filter((_, j) => j !== i) })}>✕</button>
            </div>)}
            <button type="button" className="btn-ghost btn-sm" onClick={() => setF({ ...f, steps: [...(f.steps || []), 'hr'] })}>+ add step</button>
          </div>
        </> : <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category"><Sel value={f.category} onChange={(v) => setF({ ...f, category: v })} placeholder="Any" options={['payroll', 'attendance', 'leave', 'it', 'policy', 'profile_correction', 'general']} /></Field>
            <Field label="Priority"><Sel value={f.priority} onChange={(v) => setF({ ...f, priority: v })} placeholder="Any" options={['low', 'medium', 'high', 'urgent']} /></Field>
          </div>

          <Field label="Assign to role"><Sel value={f.assignRole} onChange={(v) => setF({ ...f, assignRole: v })} placeholder="—" options={['hr', 'company_admin']} /></Field>
          <Field label="…or a specific person (overrides role)"><Sel value={f.assignUser} onChange={(v) => setF({ ...f, assignUser: v })} placeholder="—" options={people.filter((p) => ['hr', 'company_admin'].includes(p.role)).map((p) => ({ value: p._id, label: p.name }))} /></Field>
        </>}

        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active !== false} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        <button className="btn-primary w-full">Save rule</button>
      </form>
    </Modal>}
  </Page>;
}

/* ================= Integrations & API ================= */

export function Integrations() {
  const toast = useToast();
  const [keys, setKeys] = useState([]);
  const [hooks, setHooks] = useState([]);
  const [kb, setKb] = useState(null);
  const [newKey, setNewKey] = useState(null);
  const [h, setH] = useState(null);
  const [tab, setTab] = useState('hooks');

  const load = () => {
    api.get('/integrations/keys').then((r) => setKeys(r.data));
    api.get('/integrations/webhooks').then((r) => setHooks(r.data));
    api.get('/ai/knowledge').then((r) => setKb(r.data));
  };

  useEffect(() => { load(); }, []);

  const mk = async () => {
    const name = window.prompt('Name for this API key (e.g. Biometric device – HQ)');
    if (!name) return;
    try {
      const { data } = await api.post('/integrations/keys', { name, scopes: ['attendance:write'] });
      setNewKey(data); load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const saveHook = async (e) => {
    e.preventDefault();
    try {
      h._id ? await api.put(`/integrations/webhooks/${h._id}`, h) : await api.post('/integrations/webhooks', h);
      setH(null); load();
    } catch (er) { toast(errMsg(er), 'err'); }
  };

  const saveKb = async () => {
    try {
      await api.put('/ai/knowledge', { items: kb.items });
      toast('Knowledge base saved');
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  return <Page title="Integrations" subtitle="Slack, Microsoft Teams, biometric devices and the open API">
    <Tabs value={tab} onChange={setTab} tabs={[
      { key: 'hooks', label: 'Slack / Teams / webhooks', icon: 'plug' },
      { key: 'keys', label: 'API keys & biometric', icon: 'key' },
      { key: 'kb', label: 'AI knowledge base', icon: 'cpu' }
    ]} />

    {tab === 'hooks' && <>
      <div className="card text-sm text-slate-600">Paste a Slack or Microsoft Teams <b>incoming-webhook URL</b> to receive company events (new tickets, reimbursed expenses…). Generic webhooks receive JSON signed with an HMAC-SHA256 <code>X-TenantOS-Signature</code> header. Direct Google Workspace / accounting connectors are not built in — connect them through these webhooks (e.g. Zapier, Make, n8n).</div>

      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => setH({ name: '', kind: 'slack', url: '', events: ['*'], active: true })}>+ Add webhook</button>
        <button className="btn-ghost" onClick={() => api.post('/integrations/webhooks/test').then(() => toast('Test event sent')).catch((e) => toast(errMsg(e), 'err'))}>Send test event</button>
      </div>

      <Table rows={hooks} columns={[
        { label: 'Name', key: 'name' },
        { label: 'Type', render: (x) => <Badge value="info" label={x.kind} /> },
        { label: 'URL', render: (x) => <span className="break-all text-xs">{x.url.replace(/(https:\/\/[^/]+\/).*/, '$1…')}</span> },
        { label: 'Last delivery', render: (x) => x.lastStatus ? `${x.lastStatus} · ${fmtDate(x.lastAt)}` : '—' },
        { label: '', render: (x) => <div className="flex gap-1">
          <button className="btn-ghost btn-sm" onClick={() => setH(x)}>Edit</button>
          <button className="btn-ghost btn-sm" onClick={async () => { await api.delete(`/integrations/webhooks/${x._id}`); load(); }}><Icon name="trash" size={14} /></button>
        </div> }
      ]} empty="No webhooks" />
    </>}

    {tab === 'keys' && <>
      <div className="card text-sm text-slate-600">Biometric / external devices push punches to <code>POST /api/integrations/biometric/punch</code> with header <code>x-api-key</code> and body <code>{'{ "employeeId": "EMP-0001", "timestamp": "ISO-8601 (optional)" }'}</code>. The first punch of the day is check-in; later punches update check-out.</div>

      <button className="btn-primary w-fit" onClick={mk}>+ Create API key</button>

      {newKey && <div className="card border-amber-300 bg-amber-50">
        <b>Copy your key now — it won't be shown again</b>
        <div className="mt-1 break-all font-mono text-sm">{newKey.key}</div>
        <button className="btn-ghost btn-sm mt-2" onClick={() => navigator.clipboard?.writeText(newKey.key)}>Copy</button>
      </div>}

      <Table rows={keys} columns={[
        { label: 'Name', key: 'name' },
        { label: 'Key', render: (k) => <code>tos_{k.prefix}_••••</code> },
        { label: 'Last used', render: (k) => fmtDate(k.lastUsedAt) },
        { label: 'Status', render: (k) => <Badge value={k.revoked ? 'rejected' : 'active'} label={k.revoked ? 'revoked' : 'active'} /> },
        { label: '', render: (k) => !k.revoked && <button className="btn-ghost btn-sm" onClick={async () => { await api.delete(`/integrations/keys/${k._id}`); load(); }}>Revoke</button> }
      ]} empty="No API keys" />
    </>}

    {tab === 'kb' && kb && <>
      <div className="card text-sm text-slate-600">Policies you add here are searched by the AI assistant when employees ask questions. {kb.llm ? 'An AI model is configured.' : 'No AI API key is configured, so answers are rule-based from these policies.'}</div>

      {kb.items.map((it, i) => <div key={i} className="card space-y-2">
        <input className="input" placeholder="Policy title" value={it.title} onChange={(e) => setKb({ ...kb, items: kb.items.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
        <textarea className="input" rows={3} placeholder="Policy text" value={it.content} onChange={(e) => setKb({ ...kb, items: kb.items.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)) })} />
        <button className="text-xs text-rose-600" onClick={() => setKb({ ...kb, items: kb.items.filter((_, j) => j !== i) })}>remove</button>
      </div>)}

      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={() => setKb({ ...kb, items: [...kb.items, { title: '', content: '' }] })}>+ Add policy</button>
        <button className="btn-primary" onClick={saveKb}>Save</button>
      </div>
    </>}

    {h && <Modal title="Webhook" onClose={() => setH(null)}>
      <form onSubmit={saveHook} className="space-y-3">
        <Field label="Name"><input className="input" value={h.name || ''} onChange={(e) => setH({ ...h, name: e.target.value })} /></Field>
        <Field label="Type"><Sel value={h.kind} onChange={(v) => setH({ ...h, kind: v })} options={['slack', 'teams', 'generic']} /></Field>
        <Field label="URL (https)"><input className="input" required type="url" value={h.url} onChange={(e) => setH({ ...h, url: e.target.value })} /></Field>
        {h.kind === 'generic' && <Field label="Signing secret (optional)"><input className="input" value={h.secret || ''} onChange={(e) => setH({ ...h, secret: e.target.value })} /></Field>}
        <Field label="Events" hint="Comma separated, * for all. e.g. ticket.created, expense.reimbursed"><input className="input" value={(h.events || []).join(', ')} onChange={(e) => setH({ ...h, events: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
        <button className="btn-primary w-full">Save</button>
      </form>
    </Modal>}
  </Page>;
}
