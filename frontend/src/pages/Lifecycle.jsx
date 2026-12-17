
import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import {
  Page,
  Table,
  Badge,
  Modal,
  Field,
  ProgressBar,
  EmptyState,
  useToast,
  fmtDate,
  toInputDate,
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth.jsx';
import { downloadFile } from '../lib/files.js';

/* ---------- Shared visual helpers ---------- */

function SectionHeading({ icon, title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="stat-icon tint-indigo">
          <Icon name={icon} size={19} />
        </div>
        <div>
          <h3 className="font-bold text-slate-800">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function GlassPanel({ children, className = '' }) {
  return (
    <div className={`card overflow-hidden border border-white/70 bg-white/75 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl ${className}`}>
      {children}
    </div>
  );
}

function InfoTile({ icon, label, value, tint = 'indigo' }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/70 bg-white/65 p-3 shadow-sm">
      <div className={`stat-icon tint-${tint} shrink-0`}>
        <Icon name={icon} size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="truncate text-sm font-bold text-slate-800">{value || '—'}</p>
      </div>
    </div>
  );
}

/* ---------- Employee: digital joining form + document upload link ---------- */

export function MyJoining() {
  const toast = useToast();
  const [o, setO] = useState(null);
  const [docs, setDocs] = useState([]);
  const [f, setF] = useState({ bank: {}, emergencyContact: {} });
  const [pick, setPick] = useState({ title: '', document: '' });

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      api.get('/onboarding/me'),
      api.get('/documents').catch(() => ({ data: [] })),
    ]);

    setO(a.data);
    setDocs((b.data || []).filter((d) => d.owner?._id ? true : true));
    if (a.data?.form?.submitted) setF({ ...a.data.form });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/onboarding/me/form', f);
      toast('Joining form submitted');
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const attach = async (e) => {
    e.preventDefault();
    try {
      await api.post('/onboarding/me/docs', pick);
      setPick({ title: '', document: '' });
      load();
      toast('Document attached for verification');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  if (!o) {
    return (
      <Page title="Joining & onboarding" subtitle="Your employee onboarding workspace">
        <GlassPanel className="p-8">
          <EmptyState
            icon="user-plus"
            title="No onboarding record"
            hint="Your onboarding checklist is created when HR adds you."
          />
        </GlassPanel>
      </Page>
    );
  }

  const done = o.items.filter((i) => i.done).length;
  const sub = o.form?.submitted;
  const percentage = o.items.length
    ? Math.round((done / o.items.length) * 100)
    : 0;

  const set = (k, v) => setF({ ...f, [k]: v });

  return (
    <Page
      title="Joining & onboarding"
      subtitle={o.joiningInstructions || 'Complete your joining details and onboarding checklist.'}
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <InfoTile
          icon="list-checks"
          label="Onboarding tasks"
          value={`${done} / ${o.items.length} completed`}
          tint="indigo"
        />
        <InfoTile
          icon="trending-up"
          label="Completion"
          value={`${percentage}%`}
          tint="green"
        />
        <InfoTile
          icon="file-check"
          label="Joining form"
          value={sub ? 'Submitted' : 'Pending'}
          tint={sub ? 'green' : 'amber'}
        />
        <InfoTile
          icon="folder-check"
          label="Documents attached"
          value={`${o.docs?.length || 0} documents`}
          tint="blue"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[0.85fr_1.5fr]">
        <GlassPanel className="p-5">
          <SectionHeading
            icon="clipboard-check"
            title="Onboarding checklist"
            subtitle="Track your joining progress"
          />

          <div className="mb-5 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Overall progress</span>
              <span className="text-lg font-extrabold text-indigo-600">{percentage}%</span>
            </div>
            <ProgressBar value={percentage} />
            <p className="mt-2 text-xs text-slate-500">
              {done} of {o.items.length} onboarding tasks completed
            </p>
          </div>

          <div className="space-y-2">
            {o.items.map((i, index) => (
              <div
                key={i._id}
                className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                  i.done
                    ? 'border-emerald-100 bg-emerald-50/60'
                    : 'border-slate-100 bg-white/70'
                }`}
              >
                <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  i.done
                    ? 'bg-emerald-100 text-emerald-600'
                    : 'bg-indigo-50 text-indigo-500'
                }`}>
                  <Icon name={i.done ? 'check' : 'clock'} size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${
                    i.done ? 'text-slate-400 line-through' : 'text-slate-700'
                  }`}>
                    {i.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Step {index + 1}
                  </p>
                </div>
                <Badge value={i.done ? 'approved' : 'pending'} label={i.done ? 'Done' : 'Pending'} />
              </div>
            ))}
            {!o.items.length && (
              <p className="py-5 text-center text-sm text-slate-400">No checklist tasks available.</p>
            )}
          </div>
        </GlassPanel>

        <GlassPanel className="p-5">
          <SectionHeading
            icon="contact-round"
            title="Digital joining form"
            subtitle="Provide your personal and employment details"
            action={
              <Badge
                value={sub ? 'approved' : 'pending'}
                label={sub ? `Submitted ${fmtDate(o.form.submittedAt)}` : 'Not submitted'}
              />
            }
          />

          <form onSubmit={submit} className="space-y-5">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-indigo-500">
                Personal information
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Full name (as per records)">
                  <input
                    className="input"
                    required
                    value={f.fullName || ''}
                    onChange={(e) => set('fullName', e.target.value)}
                    placeholder="Enter full name"
                  />
                </Field>
                <Field label="Father / guardian name">
                  <input
                    className="input"
                    value={f.fatherName || ''}
                    onChange={(e) => set('fatherName', e.target.value)}
                    placeholder="Enter name"
                  />
                </Field>
                <Field label="Blood group">
                  <input
                    className="input"
                    value={f.bloodGroup || ''}
                    onChange={(e) => set('bloodGroup', e.target.value)}
                    placeholder="e.g. O+"
                  />
                </Field>
                <Field label="PAN">
                  <input
                    className="input uppercase"
                    maxLength={10}
                    value={f.pan || ''}
                    onChange={(e) => set('pan', e.target.value)}
                    placeholder="ABCDE1234F"
                  />
                </Field>
                <Field label="Aadhaar (last 4 digits only)">
                  <input
                    className="input"
                    maxLength={4}
                    pattern="\d{0,4}"
                    value={f.aadhaarLast4 || ''}
                    onChange={(e) => set('aadhaarLast4', e.target.value)}
                    placeholder="Last 4 digits"
                  />
                </Field>
                <Field label="Address">
                  <input
                    className="input"
                    value={f.address || ''}
                    onChange={(e) => set('address', e.target.value)}
                    placeholder="Enter current address"
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-indigo-500">
                Bank information
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Bank name">
                  <input
                    className="input"
                    value={f.bank?.name || ''}
                    onChange={(e) => set('bank', { ...f.bank, name: e.target.value })}
                    placeholder="Bank name"
                  />
                </Field>
                <Field label="Account number">
                  <input
                    className="input"
                    value={f.bank?.accountNo || ''}
                    onChange={(e) => set('bank', { ...f.bank, accountNo: e.target.value })}
                    placeholder="Account number"
                  />
                </Field>
                <Field label="IFSC">
                  <input
                    className="input uppercase"
                    value={f.bank?.ifsc || ''}
                    onChange={(e) => set('bank', { ...f.bank, ifsc: e.target.value })}
                    placeholder="IFSC code"
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-indigo-500">
                Emergency contact
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Emergency contact name">
                  <input
                    className="input"
                    value={f.emergencyContact?.name || ''}
                    onChange={(e) => set('emergencyContact', { ...f.emergencyContact, name: e.target.value })}
                    placeholder="Contact name"
                  />
                </Field>
                <Field label="Emergency contact phone">
                  <input
                    className="input"
                    value={f.emergencyContact?.phone || ''}
                    onChange={(e) => set('emergencyContact', { ...f.emergencyContact, phone: e.target.value })}
                    placeholder="Phone number"
                  />
                </Field>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-400">
                Ensure all details are accurate before submitting.
              </p>
              <button className="btn-primary inline-flex items-center gap-2">
                <Icon name="send" size={15} />
                {sub ? 'Update joining form' : 'Submit joining form'}
              </button>
            </div>
          </form>
        </GlassPanel>
      </div>

      <GlassPanel className="mt-5 p-5">
        <SectionHeading
          icon="folder-check"
          title="Documents for verification"
          subtitle="Attach documents you've already uploaded to your Documents section"
        />

        <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm text-blue-700">
          <div className="flex items-start gap-2">
            <Icon name="info" size={17} />
            <p>
              First upload the file under Documents, then attach it here so HR can verify it.
            </p>
          </div>
        </div>

        <div className="mb-5 space-y-2">
          {(o.docs || []).map((d) => (
            <div
              key={d._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white/70 p-3"
            >
              <div className="flex items-center gap-3">
                <div className="stat-icon tint-blue">
                  <Icon name="file-text" size={17} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700">{d.title}</p>
                  {d.note && <p className="text-xs text-slate-400">{d.note}</p>}
                </div>
              </div>
              <Badge
                value={d.verified ? 'approved' : 'pending'}
                label={d.verified ? 'Verified' : 'Awaiting verification'}
              />
            </div>
          ))}
          {!(o.docs || []).length && (
            <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center">
              <Icon name="folder-open" size={24} />
              <p className="mt-2 text-sm text-slate-500">No documents attached yet.</p>
            </div>
          )}
        </div>

        <form
          onSubmit={attach}
          className="grid gap-3 rounded-2xl bg-slate-50/80 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <Field label="Choose uploaded document">
            <select
              className="input"
              required
              value={pick.document}
              onChange={(e) => setPick({ ...pick, document: e.target.value })}
            >
              <option value="">Choose uploaded document…</option>
              {docs.map((d) => (
                <option key={d._id} value={d._id}>{d.title}</option>
              ))}
            </select>
          </Field>
          <Field label="Document label">
            <input
              className="input"
              placeholder="e.g. PAN card"
              value={pick.title}
              onChange={(e) => setPick({ ...pick, title: e.target.value })}
            />
          </Field>
          <button className="btn-primary inline-flex items-center justify-center gap-2" disabled={!pick.document}>
            <Icon name="paperclip" size={15} />
            Attach document
          </button>
        </form>
      </GlassPanel>
    </Page>
  );
}

/* ---------- HR: onboarding board with verification, forms, letters ---------- */

export function OnboardingAdmin() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [sel, setSel] = useState(null);

  const load = useCallback(() => {
    api.get('/onboarding').then((r) => {
      setRows(r.data);
      setSel((s) => (s ? r.data.find((x) => x._id === s._id) : null));
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (o, i) => {
    try {
      await api.patch(`/onboarding/${o._id}/items/${i._id}`);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const verify = async (o, d, verified) => {
    const note = verified ? '' : window.prompt('What needs fixing?') || '';
    try {
      await api.patch(`/onboarding/${o._id}/docs/${d._id}`, { verified, note });
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Employee onboarding"
      subtitle="Manage joining tasks, forms, document verification and appointment letters"
    >
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <InfoTile
          icon="users"
          label="Onboarding employees"
          value={rows.length}
          tint="indigo"
        />
        <InfoTile
          icon="check-circle"
          label="Completed"
          value={rows.filter((o) => o.status === 'completed').length}
          tint="green"
        />
        <InfoTile
          icon="clock"
          label="In progress"
          value={rows.filter((o) => o.status !== 'completed').length}
          tint="amber"
        />
        <InfoTile
          icon="file-check"
          label="Forms submitted"
          value={rows.filter((o) => o.form?.submitted).length}
          tint="blue"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-slate-800">Employee onboarding board</h3>
          <p className="text-xs text-slate-500">Monitor employee progress and verify documents.</p>
        </div>
        <Badge value="info" label={`${rows.length} records`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {rows.map((o) => {
          const done = o.items.filter((i) => i.done).length;
          const percent = o.items.length
            ? Math.round((done / o.items.length) * 100)
            : 0;

          return (
            <GlassPanel key={o._id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="stat-icon tint-indigo shrink-0">
                    <Icon name="user-round" size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-slate-800">{o.user?.name}</h3>
                    <p className="text-xs text-slate-500">
                      {o.user?.employeeId || 'Employee'}
                    </p>
                  </div>
                </div>
                <Badge value={o.status} />
              </div>

              <div className="my-5 rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-600">Onboarding progress</span>
                  <span className="font-extrabold text-indigo-600">{percent}%</span>
                </div>
                <ProgressBar value={percent} />
                <p className="mt-2 text-xs text-slate-500">
                  {done} of {o.items.length} tasks completed
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Joining checklist
                </p>
                {o.items.map((i) => (
                  <label
                    key={i._id}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 bg-white/70 p-2.5 text-sm transition hover:border-indigo-100"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-indigo-600"
                      checked={i.done}
                      onChange={() => toggle(o, i)}
                    />
                    <span className={`flex-1 ${i.done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      {i.title}
                    </span>
                    {i.done && <Icon name="check-circle" size={15} />}
                  </label>
                ))}
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Joining form</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Icon
                      name={o.form?.submitted ? 'check-circle' : 'clock'}
                      size={16}
                    />
                    <span className="text-sm font-semibold text-slate-700">
                      {o.form?.submitted ? 'Submitted' : 'Pending'}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Documents verified</p>
                  <p className="mt-1 text-sm font-semibold text-slate-700">
                    {(o.docs || []).filter((d) => d.verified).length} / {(o.docs || []).length}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button
                  className="btn-primary inline-flex items-center gap-2"
                  onClick={() => setSel(o)}
                >
                  <Icon name="eye" size={15} />
                  Review employee
                </button>
                <button
                  className="btn-ghost inline-flex items-center gap-2"
                  onClick={() =>
                    downloadFile(`/employees/${o.user?._id}/letter`, 'appointment-letter.pdf')
                      .catch((e) => toast(errMsg(e), 'err'))
                  }
                >
                  <Icon name="download" size={15} />
                  Appointment letter
                </button>
              </div>
            </GlassPanel>
          );
        })}
      </div>

      {!rows.length && (
        <GlassPanel className="p-8">
          <EmptyState icon="user-plus" title="No onboarding records" />
        </GlassPanel>
      )}

      {sel && (
        <Modal title={`Review — ${sel.user?.name}`} onClose={() => setSel(null)} wide>
          <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-4">
              <div className="flex items-center gap-2">
                <Icon name="user-round" size={18} />
                <h4 className="font-bold text-slate-800">Employee joining details</h4>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Review the submitted employee information.
              </p>
            </div>

            {sel.form?.submitted ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['Full name', sel.form.fullName],
                  ['Father/guardian', sel.form.fatherName],
                  ['Blood group', sel.form.bloodGroup],
                  ['PAN', sel.form.pan],
                  ['Aadhaar (last 4)', sel.form.aadhaarLast4],
                  ['Bank', `${sel.form.bank?.name || ''} ${sel.form.bank?.accountNo || ''} ${sel.form.bank?.ifsc || ''}`],
                  ['Address', sel.form.address],
                  ['Emergency', `${sel.form.emergencyContact?.name || ''} ${sel.form.emergencyContact?.phone || ''}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-slate-100 bg-white p-3">
                    <p className="text-xs font-medium text-slate-400">{k}</p>
                    <p className="mt-1 break-words text-sm font-semibold text-slate-800">{v || '—'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-700">
                The employee has not submitted the joining form yet.
              </div>
            )}

            <div>
              <SectionHeading
                icon="files"
                title="Documents for verification"
                subtitle="Review and update document verification status"
              />

              {(sel.docs || []).map((d) => (
                <div
                  key={d._id}
                  className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3"
                >
                  <div className="flex items-center gap-2">
                    <div className="stat-icon tint-blue">
                      <Icon name="file-text" size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-700">{d.title}</p>
                      {d.note && <p className="text-xs text-rose-500">{d.note}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() => downloadFile(`/documents/${d.document}/download`, d.title)}
                    >
                      <Icon name="eye" size={13} /> View
                    </button>
                    <button
                      className="btn-primary btn-sm"
                      disabled={d.verified}
                      onClick={() => verify(sel, d, true)}
                    >
                      <Icon name="check" size={13} /> Verify
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() => verify(sel, d, false)}
                    >
                      Needs fix
                    </button>
                  </div>
                </div>
              ))}

              {!(sel.docs || []).length && (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-400">
                  No documents attached yet.
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}
    </Page>
  );
}

/* ---------- Offer & appointment letters (recruitment) ---------- */

export function Offers() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);

  const load = () =>
    api.get('/recruitment/candidates', { params: { limit: 200 } })
      .then((r) => setRows(r.data.data || r.data));

  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/recruitment/candidates/${f._id}/offer`, f);
      setF(null);
      load();
      toast('Offer recorded — download the letter');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Offer & appointment letters"
      subtitle="Prepare candidate offers and generate official PDF letters"
    >
      <GlassPanel className="mb-5 p-4">
        <SectionHeading
          icon="file-signature"
          title="Recruitment offers"
          subtitle="Manage candidate offer details and issued letters"
        />
        <Table
          rows={rows}
          columns={[
            { label: 'Candidate', key: 'name' },
            { label: 'Job', render: (r) => r.job?.title || '—' },
            { label: 'Stage', render: (r) => <Badge value={r.status} /> },
            {
              label: 'Offer',
              render: (r) =>
                r.offer?.status
                  ? <Badge value="approved" label={`Issued ${fmtDate(r.offer.issuedAt)}`} />
                  : <Badge value="pending" label="Not issued" />,
            },
            {
              label: 'Actions',
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    className="btn-primary btn-sm"
                    onClick={() =>
                      setF({
                        _id: r._id,
                        name: r.name,
                        designation: r.offer?.designation || '',
                        salary: r.offer?.salary || '',
                        joiningDate: toInputDate(r.offer?.joiningDate),
                      })
                    }
                  >
                    <Icon name="file-pen-line" size={13} /> Prepare
                  </button>
                  {r.offer?.status && (
                    <>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() =>
                          downloadFile(`/recruitment/candidates/${r._id}/letter?type=offer`, 'offer-letter.pdf')
                        }
                      >
                        <Icon name="download" size={13} /> Offer PDF
                      </button>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() =>
                          downloadFile(`/recruitment/candidates/${r._id}/letter?type=appointment`, 'appointment-letter.pdf')
                        }
                      >
                        <Icon name="download" size={13} /> Appointment PDF
                      </button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
          empty="No candidates"
        />
      </GlassPanel>

      {f && (
        <Modal title={`Prepare offer — ${f.name}`} onClose={() => setF(null)}>
          <form onSubmit={save} className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500">Candidate</p>
              <p className="mt-1 text-lg font-bold text-slate-800">{f.name}</p>
            </div>
            <Field label="Designation">
              <input
                className="input"
                required
                value={f.designation}
                onChange={(e) => setF({ ...f, designation: e.target.value })}
              />
            </Field>
            <Field label="Annual CTC">
              <input
                className="input"
                type="number"
                min="0"
                value={f.salary}
                onChange={(e) => setF({ ...f, salary: e.target.value })}
              />
            </Field>
            <Field label="Joining date">
              <input
                className="input"
                type="date"
                value={f.joiningDate}
                onChange={(e) => setF({ ...f, joiningDate: e.target.value })}
              />
            </Field>
            <button className="btn-primary flex w-full items-center justify-center gap-2">
              <Icon name="file-check" size={16} />
              Save & issue offer
            </button>
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* ---------- Resignation, exit interview, department clearance ---------- */

const QS = [
  'Why are you leaving?',
  'What did you enjoy most about working here?',
  'What could we have done better?',
  'Would you recommend us as an employer? Why?',
  'Any suggestions for your team or manager?',
];

export function Exit() {
  const { can } = useAuth();
  const toast = useToast();
  const [mine, setMine] = useState([]);
  const [all, setAll] = useState([]);
  const [f, setF] = useState(null);
  const [iv, setIv] = useState(null);
  const [assets, setAssets] = useState([]);

  const load = useCallback(() => {
    api.get('/exit/mine').then((r) => setMine(r.data));
    api.get('/assets/mine').then((r) => setAssets(r.data)).catch(() => {});
    if (can('exit.manage')) api.get('/exit').then((r) => setAll(r.data));
  }, [can]);

  useEffect(() => {
    load();
  }, [load]);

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

  const toggle = (r, i) =>
    upd(r, {
      checklist: r.checklist.map((c, idx) =>
        idx === i ? { ...c, done: !c.done } : c
      ),
    });

  const clear = async (r, dept, cleared) => {
    try {
      await api.patch(`/exit/${r._id}/clearance`, { dept, cleared });
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const sendIv = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/exit/${iv._id}/interview`, {
        answers: QS.map((q, i) => ({ q, a: iv.a[i] || '' })),
      });
      setIv(null);
      load();
      toast('Thank you for your feedback');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Resignation & exit"
      subtitle="Manage resignation requests, exit interviews and department clearance"
      actions={
        <button
          className="btn-primary inline-flex items-center gap-2"
          onClick={() => setF({ reason: '', noticePeriodDays: 30 })}
        >
          <Icon name="plus" size={15} />
          Submit resignation
        </button>
      }
    >
      {assets.length > 0 && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="stat-icon tint-amber">
              <Icon name="package" size={19} />
            </div>
            <div>
              <p className="font-bold text-amber-800">Company assets to return</p>
              <p className="mt-1 text-sm text-amber-700">
                {assets.map((a) => `${a.name} (${a.tag})`).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <InfoTile
          icon="file-clock"
          label="My exit requests"
          value={mine.length}
          tint="indigo"
        />
        <InfoTile
          icon="clock"
          label="Pending requests"
          value={mine.filter((r) => r.status === 'pending').length}
          tint="amber"
        />
        <InfoTile
          icon="check-circle"
          label="Approved requests"
          value={mine.filter((r) => r.status === 'approved').length}
          tint="green"
        />
        <InfoTile
          icon="message-square"
          label="Interviews submitted"
          value={mine.filter((r) => r.interview?.submittedAt).length}
          tint="blue"
        />
      </div>

      <GlassPanel className="mb-6 p-4">
        <SectionHeading
          icon="file-text"
          title="My resignation requests"
          subtitle="Track the status of your resignation and clearance"
        />
        <Table
          rows={mine}
          columns={[
            { label: 'Submitted', render: (r) => fmtDate(r.createdAt) },
            { label: 'Last working day', render: (r) => fmtDate(r.lastWorkingDay) },
            { label: 'Status', render: (r) => <Badge value={r.status} /> },
            {
              label: 'Clearance',
              render: (r) =>
                r.clearances?.length
                  ? `${r.clearances.filter((c) => c.cleared).length}/${r.clearances.length} departments`
                  : <Badge value={r.clearance} />,
            },
            {
              label: 'Exit interview',
              render: (r) =>
                r.interview?.submittedAt ? (
                  <Badge value="approved" label="Completed" />
                ) : (
                  <button
                    className="btn-ghost btn-sm"
                    onClick={() => setIv({ _id: r._id, a: [] })}
                  >
                    <Icon name="message-square" size={13} /> Fill in
                  </button>
                ),
            },
          ]}
          empty="No resignation on record"
        />
      </GlassPanel>

      {can('exit.manage') && (
        <div className="space-y-4">
          <SectionHeading
            icon="clipboard-list"
            title="All exit requests"
            subtitle="Review employee exits and manage clearance workflows"
          />

          <div className="grid gap-4 xl:grid-cols-2">
            {all.map((r) => (
              <GlassPanel key={r._id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="stat-icon tint-indigo">
                      <Icon name="user-round" size={19} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800">{r.user?.name}</h3>
                      <p className="text-xs text-slate-500">
                        Last working day: {fmtDate(r.lastWorkingDay)}
                      </p>
                    </div>
                  </div>
                  <Badge value={r.status} />
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Resignation reason
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {r.reason || 'No reason given'}
                  </p>
                </div>

                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Exit checklist
                  </p>
                  <div className="space-y-2">
                    {r.checklist.map((c, i) => (
                      <label
                        key={i}
                        className="flex cursor-pointer items-center gap-2 rounded-lg bg-white/70 p-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-indigo-600"
                          checked={c.done}
                          onChange={() => toggle(r, i)}
                        />
                        <span className={c.done ? 'text-slate-400 line-through' : 'text-slate-700'}>
                          {c.item}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Department clearance
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(r.clearances || []).map((c) => (
                      <label
                        key={c.dept}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-100 bg-white/70 p-3 text-sm"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-indigo-600"
                          checked={c.cleared}
                          onChange={(e) => clear(r, c.dept, e.target.checked)}
                        />
                        <span className="flex-1 font-medium text-slate-700">{c.dept}</span>
                        {c.cleared && (
                          <span className="text-[10px] text-emerald-600">
                            ✓ {fmtDate(c.at)}
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>

                {r.interview?.submittedAt && (
                  <details className="mt-4 rounded-xl bg-indigo-50/60 p-3 text-sm">
                    <summary className="cursor-pointer font-semibold text-indigo-700">
                      View exit interview
                    </summary>
                    <div className="mt-3 space-y-3">
                      {r.interview.answers.map((a, i) => (
                        <div key={i}>
                          <p className="font-semibold text-slate-700">{a.q}</p>
                          <p className="mt-1 text-slate-600">{a.a || '—'}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  {r.status === 'pending' && (
                    <>
                      <button
                        className="btn-primary btn-sm"
                        onClick={() => upd(r, { status: 'approved' })}
                      >
                        <Icon name="check" size={13} /> Approve
                      </button>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => upd(r, { status: 'rejected' })}
                      >
                        <Icon name="x" size={13} /> Reject
                      </button>
                    </>
                  )}
                  {r.status === 'approved' && (
                    <button
                      className="btn-primary btn-sm"
                      onClick={() => upd(r, { status: 'completed' })}
                    >
                      <Icon name="check-check" size={13} /> Complete exit
                    </button>
                  )}
                </div>
              </GlassPanel>
            ))}
          </div>

          {!all.length && (
            <GlassPanel className="p-6">
              <EmptyState icon="clipboard-list" title="No exit requests to review" />
            </GlassPanel>
          )}
        </div>
      )}

      {f && (
        <Modal title="Submit resignation" onClose={() => setF(null)}>
          <form onSubmit={submit} className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-4">
              <p className="text-sm font-semibold text-slate-800">Resignation request</p>
              <p className="mt-1 text-xs text-slate-500">
                Submit your reason and notice period for HR review.
              </p>
            </div>
            <Field label="Reason for resignation">
              <textarea
                className="input"
                required
                rows={4}
                value={f.reason}
                onChange={(e) => setF({ ...f, reason: e.target.value })}
                placeholder="Explain your reason..."
              />
            </Field>
            <Field label="Notice period (days)">
              <input
                className="input"
                type="number"
                min="0"
                value={f.noticePeriodDays}
                onChange={(e) => setF({ ...f, noticePeriodDays: e.target.value })}
              />
            </Field>
            <button className="btn-primary flex w-full items-center justify-center gap-2">
              <Icon name="send" size={15} />
              Submit resignation
            </button>
          </form>
        </Modal>
      )}

      {iv && (
        <Modal title="Exit interview" onClose={() => setIv(null)} wide>
          <form onSubmit={sendIv} className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-4">
              <p className="font-semibold text-slate-800">Share your experience</p>
              <p className="mt-1 text-xs text-slate-500">
                Your feedback helps improve the workplace for everyone.
              </p>
            </div>
            {QS.map((q, i) => (
              <Field key={i} label={q}>
                <textarea
                  className="input"
                  rows={3}
                  value={iv.a[i] || ''}
                  onChange={(e) =>
                    setIv({
                      ...iv,
                      a: Object.assign([...iv.a], { [i]: e.target.value }),
                    })
                  }
                  placeholder="Write your feedback..."
                />
              </Field>
            ))}
            <button className="btn-primary flex w-full items-center justify-center gap-2">
              <Icon name="send" size={15} />
              Submit feedback
            </button>
          </form>
        </Modal>
      )}
    </Page>
  );
}
