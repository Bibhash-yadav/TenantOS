
import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import {
  Page, Table, Badge, Modal, Field, Stat, useToast, fmtDateTime
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth.jsx';
import { downloadFile, fmtSize } from '../lib/files.js';

const CATS = ['payroll', 'attendance', 'leave', 'it', 'policy', 'general'];
const PRIOS = ['low', 'medium', 'high', 'urgent'];

const age = (r) => {
  const h = (
    (r.resolvedAt ? new Date(r.resolvedAt) : new Date()) -
    new Date(r.createdAt)
  ) / 36e5;

  return h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} d`;
};

const pretty = (value) => value?.replace(/_/g, ' ') || '—';

function HelpdeskHero({ count, hr }) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-5 text-white shadow-xl shadow-indigo-900/10 sm:p-7">
      <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-violet-300/20 blur-3xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-inner backdrop-blur-md">
            <Icon name="headset" size={27} />
          </div>

          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-200">
              TenantOS support center
            </div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              {hr ? 'Helpdesk management' : 'How can we help?'}
            </h2>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-indigo-100">
              {hr
                ? 'Manage employee requests, assign tickets and keep support operations running smoothly.'
                : 'Raise a request and track responses from your HR and company administration team.'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-center backdrop-blur-md">
          <div className="text-2xl font-extrabold">{count}</div>
          <div className="text-xs text-indigo-100">Total tickets</div>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({ icon, title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
          <Icon name={icon} size={19} />
        </div>
        <div>
          <h3 className="font-bold tracking-tight text-slate-800">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function GlassPanel({ children, className = '' }) {
  return (
    <div className={`rounded-3xl border border-white/70 bg-white/80 shadow-[0_8px_32px_rgba(31,41,90,0.06)] backdrop-blur-xl ${className}`}>
      {children}
    </div>
  );
}

function EmptyTickets() {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white/60 px-5 py-12 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600">
        <Icon name="inbox" size={27} />
      </div>
      <h3 className="font-bold text-slate-800">No tickets found</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-400">
        Create a support ticket and HR will respond here.
      </p>
    </div>
  );
}

function FilterSelect({ icon, value, onChange, children }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-white/80 bg-white/80 px-3 shadow-sm transition focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100">
      <Icon name={icon} size={16} className="shrink-0 text-indigo-500" />
      <select
        className="min-h-[44px] min-w-0 flex-1 border-0 bg-transparent text-sm font-medium text-slate-700 outline-none focus:ring-0"
        value={value}
        onChange={onChange}
      >
        {children}
      </select>
    </div>
  );
}

export function Helpdesk() {
  const { can } = useAuth();
  const toast = useToast();
  const hr = can('hr_requests.manage');

  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [f, setF] = useState(null);
  const [sel, setSel] = useState(null);
  const [flt, setFlt] = useState({ status: '', category: '' });
  const [hrUsers, setHrUsers] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get('/helpdesk', { params: flt })
      .then((r) => setRows(r.data))
      .catch((e) => toast(errMsg(e), 'err'));

    if (hr) {
      api.get('/helpdesk/stats')
        .then((r) => setStats(r.data))
        .catch(() => {});
    }
  }, [flt, hr]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (hr) {
      api.get('/employees/directory')
        .then((r) => {
          setHrUsers(
            (r.data || []).filter((u) =>
              ['hr', 'company_admin'].includes(u.role)
            )
          );
        })
        .catch(() => {});
    }
  }, [hr]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);

    const fd = new FormData();

    ['subject', 'description', 'category', 'priority'].forEach((k) => {
      fd.append(k, f[k] || '');
    });

    (f.files || []).forEach((x) => fd.append('files', x));

    try {
      await api.post('/helpdesk', fd);
      toast('Ticket created');
      setF(null);
      load();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  const open = async (r) => {
    try {
      const { data } = await api.get(`/helpdesk/${r._id}`);
      setSel(data);
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Helpdesk"
      subtitle="Raise and manage employee support requests."
      actions={
        <button
          className="btn-primary"
          onClick={() =>
            setF({
              subject: '',
              description: '',
              category: 'general',
              priority: 'medium',
              files: []
            })
          }
        >
          <Icon name="plus" size={16} />
          New ticket
        </button>
      }
    >
      <HelpdeskHero count={rows.length} hr={hr} />

      {hr && stats && (
        <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat
            label="Total tickets"
            value={stats.total}
            icon="inbox"
          />
          <Stat
            label="Open tickets"
            value={stats.open}
            icon="lifebuoy"
            tint="amber"
          />
          <Stat
            label="Avg. resolution"
            value={`${stats.avgResolutionHours} h`}
            icon="clock"
            tint="green"
          />
          <Stat
            label="Urgent tickets"
            value={stats.byPriority.urgent || 0}
            icon="alert"
            tint="rose"
          />
        </div>
      )}

      <GlassPanel className="mb-5 p-4 sm:p-5">
        <SectionHeading
          icon="sliders-horizontal"
          title="Filter tickets"
          subtitle="Find requests by their current status or category"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <FilterSelect
            icon="list-filter"
            value={flt.status}
            onChange={(e) => setFlt({ ...flt, status: e.target.value })}
          >
            <option value="">All statuses</option>
            {['open', 'in_progress', 'resolved', 'closed'].map((s) => (
              <option key={s} value={s}>{pretty(s)}</option>
            ))}
          </FilterSelect>

          <FilterSelect
            icon="layers"
            value={flt.category}
            onChange={(e) => setFlt({ ...flt, category: e.target.value })}
          >
            <option value="">All categories</option>
            {[...CATS, 'profile_correction'].map((s) => (
              <option key={s} value={s}>{pretty(s)}</option>
            ))}
          </FilterSelect>
        </div>
      </GlassPanel>

      <GlassPanel className="overflow-hidden p-2 sm:p-4">
        <SectionHeading
          icon="ticket"
          title="Support requests"
          subtitle={hr ? 'Review and manage employee tickets' : 'Your submitted support requests'}
        />

        <Table
          rows={rows}
          onRowClick={open}
          columns={[
            {
              label: 'Ticket',
              render: (r) => (
                <span className="font-bold text-indigo-600">
                  {r.ticketNo || '—'}
                </span>
              )
            },
            ...(hr
              ? [{ label: 'Employee', render: (r) => r.user?.name }]
              : []),
            { label: 'Subject', key: 'subject' },
            {
              label: 'Category',
              render: (r) => <Badge value="info" label={pretty(r.category)} />
            },
            {
              label: 'Priority',
              render: (r) => <Badge value={r.priority} />
            },
            {
              label: 'Status',
              render: (r) => <Badge value={r.status} />
            },
            {
              label: 'Assignee',
              hideBelow: 'xl',
              render: (r) => r.assignee?.name || '—'
            },
            {
              label: 'Age',
              hideBelow: 'xl',
              render: age
            }
          ]}
          empty="No tickets"
          emptyHint="Create a ticket and HR will respond here."
        />
      </GlassPanel>

      {!rows.length && <div className="mt-4"><EmptyTickets /></div>}

      {f && (
        <Modal title="Create support ticket" onClose={() => setF(null)}>
          <form onSubmit={create} className="space-y-4">
            <div className="mb-2 rounded-2xl bg-gradient-to-r from-indigo-50 to-violet-50 p-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
                <Icon name="message-square-plus" size={17} />
                New support request
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Provide the details below so your request can be handled efficiently.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Category">
                <select
                  className="input"
                  value={f.category}
                  onChange={(e) => setF({ ...f, category: e.target.value })}
                >
                  {CATS.map((c) => (
                    <option key={c} value={c}>{pretty(c)}</option>
                  ))}
                </select>
              </Field>

              <Field label="Priority">
                <select
                  className="input"
                  value={f.priority}
                  onChange={(e) => setF({ ...f, priority: e.target.value })}
                >
                  {PRIOS.map((c) => (
                    <option key={c} value={c}>{pretty(c)}</option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Subject">
              <input
                className="input"
                required
                maxLength={150}
                value={f.subject}
                onChange={(e) => setF({ ...f, subject: e.target.value })}
                placeholder="Briefly describe your issue"
              />
            </Field>

            <Field label="Details">
              <textarea
                className="input"
                rows={4}
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                placeholder="Explain your request in detail..."
              />
            </Field>

            <Field
              label="Attachments"
              hint="PDF, PNG, JPG, DOC — up to 5 files"
            >
              <input
                type="file"
                multiple
                className="input"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={(e) =>
                  setF({ ...f, files: [...e.target.files].slice(0, 5) })
                }
              />
              {f.files?.length > 0 && (
                <div className="mt-2 space-y-1">
                  {f.files.map((file, i) => (
                    <div key={`${file.name}-${i}`} className="flex items-center gap-2 text-xs text-emerald-600">
                      <Icon name="file-check" size={14} />
                      <span className="truncate">{file.name}</span>
                      <span className="text-slate-400">{fmtSize(file.size)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Field>

            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs leading-relaxed text-indigo-700">
              <Icon name="info" size={14} className="mr-1 inline" />
              Your ticket will be visible to the support team. You can follow up with additional messages and attachments.
            </div>

            <button className="btn-primary w-full" disabled={busy}>
              {busy ? 'Submitting...' : (
                <>
                  <Icon name="send" size={16} />
                  Submit ticket
                </>
              )}
            </button>
          </form>
        </Modal>
      )}

      {sel && (
        <TicketModal
          t={sel}
          hr={hr}
          hrUsers={hrUsers}
          onClose={() => {
            setSel(null);
            load();
          }}
          reload={async () =>
            setSel((await api.get(`/helpdesk/${sel._id}`)).data)
          }
        />
      )}
    </Page>
  );
}

/* ─────────────────────────────────────────────
   TICKET DETAILS MODAL
───────────────────────────────────────────── */

function TicketModal({ t, hr, hrUsers, onClose, reload }) {
  const toast = useToast();

  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const patch = async (body) => {
    try {
      await api.patch(`/helpdesk/${t._id}`, body);
      await reload();
      toast('Ticket updated');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const send = async (e) => {
    e.preventDefault();

    if (!text.trim() && !files.length) return;

    setBusy(true);

    const fd = new FormData();
    fd.append('text', text);
    files.forEach((x) => fd.append('files', x));

    try {
      await api.post(`/helpdesk/${t._id}/comments`, fd);
      setText('');
      setFiles([]);
      await reload();
      toast('Reply sent');
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`${t.ticketNo || ''} ${t.subject}`} onClose={onClose} wide>
      <div className="space-y-4">
        {/* Ticket summary */}
        <div className="rounded-3xl bg-gradient-to-br from-indigo-50 to-violet-50 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge value="info" label={pretty(t.category)} />
            <Badge value={t.priority} />
            <Badge value={t.status} />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Icon name="user-round" size={13} />
              {t.user?.name}
            </span>
            <span className="flex items-center gap-1">
              <Icon name="calendar" size={13} />
              {fmtDateTime(t.createdAt)}
            </span>
            <span className="flex items-center gap-1">
              <Icon name="clock" size={13} />
              {t.resolvedAt ? `Resolved in ${age(t)}` : `Open ${age(t)}`}
            </span>
          </div>
        </div>

        {/* Description */}
        {t.description && (
          <div>
            <SectionHeading
              icon="file-text"
              title="Request details"
              subtitle="Original message from the employee"
            />
            <div className="whitespace-pre-wrap rounded-2xl border border-slate-100 bg-slate-50/80 p-4 text-sm leading-relaxed text-slate-700">
              {t.description}
            </div>
          </div>
        )}

        {/* Profile changes */}
        {t.changes && (
          <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-4">
            <div className="mb-3 flex items-center gap-2 font-bold text-amber-900">
              <Icon name="user-round-pen" size={18} />
              Requested profile changes
            </div>

            <div className="space-y-2">
              {Object.entries(t.changes).map(([k, v]) => (
                <div
                  key={k}
                  className="flex flex-wrap justify-between gap-2 border-b border-amber-200/60 pb-2 text-sm last:border-0"
                >
                  <span className="capitalize text-amber-700">{pretty(k)}</span>
                  <b className="max-w-[65%] break-all text-right text-amber-950">
                    {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                  </b>
                </div>
              ))}
            </div>

            {hr && !t.appliedAt && (
              <button
                className="btn-primary btn-sm mt-3"
                onClick={() => patch({ apply: true })}
              >
                <Icon name="check-circle" size={15} />
                Apply to profile & resolve
              </button>
            )}

            {t.appliedAt && (
              <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700">
                <Icon name="check-circle" size={15} />
                Applied {fmtDateTime(t.appliedAt)}
              </div>
            )}
          </div>
        )}

        {/* Attachments */}
        {t.attachments?.length > 0 && (
          <div>
            <SectionHeading
              icon="paperclip"
              title="Attachments"
              subtitle="Files submitted with this ticket"
            />

            <div className="flex flex-wrap gap-2">
              {t.attachments.map((a) => (
                <button
                  key={a._id}
                  className="flex max-w-full items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100"
                  onClick={() =>
                    downloadFile(
                      `/helpdesk/${t._id}/files/${a._id}`,
                      a.originalName
                    )
                  }
                >
                  <Icon name="file-down" size={15} />
                  <span className="max-w-44 truncate">{a.originalName}</span>
                  <span className="shrink-0 text-indigo-400">
                    {fmtSize(a.size)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* HR controls */}
        {hr && (
          <div className="rounded-3xl border border-indigo-100 bg-white p-4 shadow-sm">
            <SectionHeading
              icon="settings-2"
              title="Manage ticket"
              subtitle="Update status, priority and assignment"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Status">
                <select
                  className="input"
                  value={t.status}
                  onChange={(e) => patch({ status: e.target.value })}
                >
                  {['open', 'in_progress', 'resolved', 'closed'].map((s) => (
                    <option key={s} value={s}>{pretty(s)}</option>
                  ))}
                </select>
              </Field>

              <Field label="Priority">
                <select
                  className="input"
                  value={t.priority}
                  onChange={(e) => patch({ priority: e.target.value })}
                >
                  {PRIOS.map((s) => (
                    <option key={s} value={s}>{pretty(s)}</option>
                  ))}
                </select>
              </Field>

              <Field label="Assignee">
                <select
                  className="input"
                  value={t.assignee?._id || ''}
                  onChange={(e) => patch({ assignee: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {hrUsers.map((u) => (
                    <option key={u._id} value={u._id}>{u.name}</option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
        )}

        {/* Conversation */}
        <div>
          <SectionHeading
            icon="messages-square"
            title="Conversation"
            subtitle={`${t.comments.length} replies`}
          />

          <div className="max-h-72 space-y-3 overflow-y-auto rounded-3xl bg-slate-50/80 p-3 sm:p-4">
            {t.comments.map((c) => (
              <div
                key={c._id}
                className="rounded-2xl border border-white bg-white p-3 shadow-sm"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-100 to-violet-100 text-xs font-bold text-indigo-600">
                      {(c.name || 'U').charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm font-bold text-slate-800">{c.name}</span>
                  </div>
                  <span className="text-xs text-slate-400">{fmtDateTime(c.at)}</span>
                </div>

                <div className="whitespace-pre-wrap pl-10 text-sm leading-relaxed text-slate-600">
                  {c.text}
                </div>
              </div>
            ))}

            {!t.comments.length && (
              <div className="py-8 text-center">
                <Icon name="messages-square" size={24} className="mx-auto mb-2 text-slate-300" />
                <p className="text-sm text-slate-400">No replies yet. Start the conversation below.</p>
              </div>
            )}
          </div>
        </div>

        {/* Reply form */}
        <form
          onSubmit={send}
          className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-violet-50/80 p-4"
        >
          <div className="mb-3 flex items-center gap-2 font-bold text-slate-800">
            <Icon name="message-circle" size={18} className="text-indigo-600" />
            Write a reply
          </div>

          <textarea
            className="input min-h-24 bg-white"
            rows={3}
            placeholder="Write your message..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <input
                type="file"
                multiple
                className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-xl file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold file:text-indigo-700 file:shadow-sm"
                onChange={(e) =>
                  setFiles([...e.target.files].slice(0, 5))
                }
              />

              {files.length > 0 && (
                <p className="mt-1 text-xs text-indigo-600">
                  {files.length} attachment(s) selected
                </p>
              )}
            </div>

            <button
              className="btn-primary shrink-0"
              disabled={busy || (!text.trim() && !files.length)}
            >
              {busy ? 'Sending...' : (
                <>
                  <Icon name="send" size={16} />
                  Send reply
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
