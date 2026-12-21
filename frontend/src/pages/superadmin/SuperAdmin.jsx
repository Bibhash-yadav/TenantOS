import { useEffect, useState, useCallback } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import api, { errMsg } from '../../api';
import { Link } from 'react-router-dom';
import {
  Page,
  Stat,
  Table,
  Badge,
  Modal,
  Field,
  Tabs,
  Spinner,
  EmptyState,
  useToast,
  useConfirm,
  fmtDate,
  fmtDateTime,
  money,
  rupee
} from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import { fetchBlobUrl } from '../../lib/files.js';
import { usePlatform } from '../../platform.jsx';

const useLoad = (url, params) => {
  const [data, setData] = useState(null);
  const toast = useToast();

  const load = useCallback(
    () =>
      api
        .get(url, { params })
        .then(r => setData(r.data))
        .catch(e => toast(errMsg(e), 'err')),
    [url, JSON.stringify(params)]
  );

  useEffect(() => {
    load();
  }, [load]);

  return [data, load];
};

const panelClass =
  'rounded-3xl border border-white/75 bg-white/85 p-5 shadow-[0_12px_35px_rgba(79,70,229,0.07)] backdrop-blur-xl';

const inputClass =
  'input w-full rounded-xl border border-slate-200/80 bg-white/90 transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

const headingClass =
  'text-base font-bold tracking-tight text-slate-800';

function SectionHeading({ icon, title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-200/60">
          <Icon name={icon} size={19} />
        </div>

        <div>
          <h3 className={headingClass}>{title}</h3>
          {subtitle && (
            <p className="text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

function EmptyPanel({ icon = 'inbox', title, text }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-100 bg-indigo-50/30 px-5 py-10 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600">
        <Icon name={icon} size={25} />
      </div>

      <p className="font-semibold text-slate-700">{title}</p>

      {text && (
        <p className="mt-1 max-w-sm text-sm text-slate-400">{text}</p>
      )}
    </div>
  );
}

function ModalActions({ children }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
      {children}
    </div>
  );
}

// ------------------------------------------------------
// SUPER ADMIN DASHBOARD
// ------------------------------------------------------

export function SuperDashboard() {
  const [s] = useLoad('/platform/stats');

  if (!s) {
    return (
      <Page
        title="Platform overview"
        subtitle="Your platform at a glance."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4].map(x => (
            <div
              key={x}
              className={`${panelClass} h-32 animate-pulse`}
            />
          ))}
        </div>
      </Page>
    );
  }

  const stats = [
    {
      label: 'Total companies',
      value: s.totalCompanies,
      icon: 'building',
      tint: 'indigo',
      sub: 'Registered on platform'
    },
    {
      label: 'Active companies',
      value: s.companiesByStatus?.active || 0,
      icon: 'check-circle',
      tint: 'emerald',
      sub: `${s.companiesByStatus?.suspended || 0} suspended`
    },
    {
      label: 'Platform users',
      value: s.totalUsers,
      icon: 'users',
      tint: 'sky',
      sub: 'Across all companies'
    },
    {
      label: 'Total revenue',
      value: rupee(s.revenue?.total || 0),
      icon: 'dollar',
      tint: 'violet',
      sub: `${s.revenue?.n || 0} approved payments`
    }
  ];

  return (
    <Page
      title="Platform overview"
      subtitle="Monitor your TenantOS platform and manage company activity."
    >
      <div className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-blue-700 p-6 text-white shadow-xl shadow-indigo-200/60 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-cyan-300/15 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-50">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              PLATFORM ADMINISTRATION
            </div>

            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome to TenantOS
            </h2>

            <p className="mt-2 max-w-lg text-sm leading-relaxed text-indigo-100 sm:text-base">
              Your central workspace for managing companies, subscriptions,
              payments and platform activity.
            </p>
          </div>

          <div className="flex h-20 w-20 items-center justify-center self-start rounded-3xl border border-white/20 bg-white/10 shadow-inner backdrop-blur sm:self-center">
            <Icon name="shield" size={38} />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {stats.map(x => (
          <Stat
            key={x.label}
            label={x.label}
            value={x.value}
            icon={x.icon}
            tint={x.tint}
            sub={x.sub}
          />
        ))}
      </div>

      <Link
        to="/sa/approvals"
        className={`group mt-5 flex items-center gap-4 rounded-3xl border bg-white/85 p-4 shadow-sm backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-lg sm:p-5 ${
          s.pendingApprovals
            ? 'border-amber-200 ring-1 ring-amber-100'
            : 'border-white/80'
        }`}
      >
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ${
            s.pendingApprovals
              ? 'bg-gradient-to-br from-amber-400 to-orange-500'
              : 'bg-gradient-to-br from-indigo-500 to-violet-600'
          }`}
        >
          <Icon name="card" size={22} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="font-bold text-slate-800">
            Payment Approvals
          </div>

          <div className="mt-1 text-sm text-slate-500">
            {s.pendingApprovals
              ? `${s.pendingApprovals} request${
                  s.pendingApprovals > 1 ? 's' : ''
                } waiting for verification`
              : 'No pending payment requests'}
          </div>
        </div>

        {s.pendingApprovals > 0 && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
            {s.pendingApprovals} pending
          </span>
        )}

        <Icon name="chevron" size={18} />
      </Link>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className={panelClass}>
          <SectionHeading
            icon="chart"
            title="Companies by plan"
            subtitle="Subscription distribution across the platform"
          />

          {s.subscriptions?.length ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={s.subscriptions}
                    dataKey="count"
                    nameKey="plan"
                    outerRadius={95}
                    innerRadius={52}
                    paddingAngle={4}
                    label
                  >
                    {s.subscriptions.map((_, i) => (
                      <Cell
                        key={i}
                        fill={
                          ['#6366f1', '#10b981', '#f59e0b', '#ef4444'][
                            i % 4
                          ]
                        }
                      />
                    ))}
                  </Pie>

                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyPanel
              icon="chart"
              title="No subscription data"
              text="Plan statistics will appear here."
            />
          )}
        </div>

        <div className={panelClass}>
          <SectionHeading
            icon="building"
            title="Recently registered"
            subtitle="Latest companies joining TenantOS"
          />

          <div className="space-y-2">
            {s.recentCompanies?.length ? (
              s.recentCompanies.map(c => (
                <div
                  key={c._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/70 p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-100 to-violet-100 font-bold text-indigo-600">
                      {(c.name || 'C').charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {c.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {c.tenantCode}
                      </p>
                    </div>
                  </div>

                  <span className="text-xs text-slate-500">
                    {fmtDate(c.createdAt)}
                  </span>
                </div>
              ))
            ) : (
              <EmptyPanel
                icon="building"
                title="No companies yet"
                text="New registrations will appear here."
              />
            )}
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-xl bg-indigo-50/70 px-3 py-3 text-xs font-medium text-indigo-700">
            <Icon name="activity" size={15} />
            Platform actions in last 24 hours:
            <strong>{s.actionsLast24h}</strong>
          </div>
        </div>
      </div>
    </Page>
  );
}

// ------------------------------------------------------
// COMPANIES
// ------------------------------------------------------

export function Companies() {
  const toast = useToast();
  const [rows, load] = useLoad('/platform/tenants');
  const [plans] = useLoad('/platform/plans');
  const [form, setForm] = useState(null);
  const [created, setCreated] = useState(null);
  const [edit, setEdit] = useState(null);

  const status = async t => {
    try {
      await api.patch(`/platform/tenants/${t._id}/status`, {
        status: t.status === 'active' ? 'suspended' : 'active'
      });

      load();
      toast('Company status updated');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const create = async e => {
    e.preventDefault();

    try {
      const { data } = await api.post('/platform/tenants', form);

      setCreated(data);
      setForm(null);
      load();
      toast('Company registered successfully');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const saveEdit = async e => {
    e.preventDefault();

    try {
      await api.put(`/platform/tenants/${edit._id}`, {
        name: edit.name,
        email: edit.email,
        phone: edit.phone,
        address: edit.address,
        plan: edit.plan?._id || edit.plan
      });

      setEdit(null);
      load();
      toast('Company details saved');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Companies"
      subtitle="Register and manage all organizations on your platform."
      actions={
        <button
          className="btn-primary"
          onClick={() =>
            setForm({ name: '', email: '', adminName: '' })
          }
        >
          <Icon name="plus" size={16} />
          Register company
        </button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={panelClass}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Total companies
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-800">
            {rows?.length ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Organizations registered
          </p>
        </div>

        <div className={panelClass}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Active companies
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {rows?.filter(r => r.status === 'active').length ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Currently active
          </p>
        </div>

        <div className={panelClass}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Suspended
          </p>
          <p className="mt-2 text-2xl font-bold text-rose-600">
            {rows?.filter(r => r.status !== 'active').length ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Restricted organizations
          </p>
        </div>
      </div>

      <div className={`${panelClass} mt-5 overflow-hidden`}>
        <SectionHeading
          icon="building"
          title="Company directory"
          subtitle="Manage organization accounts and subscriptions"
        />

        <Table
          rows={rows}
          columns={[
            { label: 'Code', key: 'tenantCode' },
            { label: 'Company', key: 'name' },
            { label: 'Email', key: 'email' },
            { label: 'Plan', key: 'plan.name' },
            { label: 'Users', key: 'userCount' },
            {
              label: 'Expires',
              render: r => fmtDate(r.planExpiresAt)
            },
            {
              label: 'Status',
              render: r => <Badge value={r.status} />
            },
            {
              label: 'Actions',
              render: r => (
                <div className="flex flex-wrap gap-3">
                  <button
                    className="font-semibold text-indigo-600"
                    onClick={() => setEdit(r)}
                  >
                    Edit
                  </button>

                  <button
                    className={`font-semibold ${
                      r.status === 'active'
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                    }`}
                    onClick={() => status(r)}
                  >
                    {r.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                </div>
              )
            }
          ]}
        />
      </div>

      {form && (
        <Modal
          title="Register company"
          onClose={() => setForm(null)}
        >
          <form onSubmit={create} className="space-y-4">
            <Field label="Company name">
              <input
                className={inputClass}
                required
                value={form.name}
                onChange={e =>
                  setForm({ ...form, name: e.target.value })
                }
              />
            </Field>

            <Field label="Admin name">
              <input
                className={inputClass}
                required
                value={form.adminName}
                onChange={e =>
                  setForm({ ...form, adminName: e.target.value })
                }
              />
            </Field>

            <Field label="Admin email">
              <input
                className={inputClass}
                type="email"
                required
                value={form.email}
                onChange={e =>
                  setForm({ ...form, email: e.target.value })
                }
              />
            </Field>

            <Field label="Subscription plan">
              <select
                className={inputClass}
                value={form.planId || ''}
                onChange={e =>
                  setForm({ ...form, planId: e.target.value })
                }
              >
                <option value="">Free</option>
                {plans?.map(p => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>

            <ModalActions>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setForm(null)}
              >
                Cancel
              </button>

              <button className="btn-primary">
                Create company
              </button>
            </ModalActions>
          </form>
        </Modal>
      )}

      {created && (
        <Modal
          title="Company created successfully"
          onClose={() => setCreated(null)}
        >
          <div className="mb-4 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-700">
            <Icon name="check-circle" size={18} />
            Share these credentials securely. Password is shown only once.
          </div>

          <div className="rounded-2xl bg-slate-900 p-4 font-mono text-sm text-white">
            <p className="text-slate-400">Admin email</p>
            <p className="mb-3 break-all">{created.adminEmail}</p>

            <p className="text-slate-400">Temporary password</p>
            <p className="break-all text-lg font-bold">
              {created.temporaryPassword}
            </p>
          </div>
        </Modal>
      )}

      {edit && (
        <Modal
          title={`Edit ${edit.name}`}
          onClose={() => setEdit(null)}
        >
          <form onSubmit={saveEdit} className="space-y-4">
            <Field label="Company name">
              <input
                className={inputClass}
                value={edit.name}
                onChange={e =>
                  setEdit({ ...edit, name: e.target.value })
                }
              />
            </Field>

            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                value={edit.email}
                onChange={e =>
                  setEdit({ ...edit, email: e.target.value })
                }
              />
            </Field>

            <Field label="Phone">
              <input
                className={inputClass}
                value={edit.phone || ''}
                onChange={e =>
                  setEdit({ ...edit, phone: e.target.value })
                }
              />
            </Field>

            <Field label="Plan">
              <select
                className={inputClass}
                value={edit.plan?._id || edit.plan || ''}
                onChange={e =>
                  setEdit({ ...edit, plan: e.target.value })
                }
              >
                {plans?.map(p => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>

            <ModalActions>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setEdit(null)}
              >
                Cancel
              </button>

              <button className="btn-primary">
                Save changes
              </button>
            </ModalActions>
          </form>
        </Modal>
      )}
    </Page>
  );
}

// ------------------------------------------------------
// SUBSCRIPTION PLANS
// ------------------------------------------------------

const MODULES = [
  'tasks',
  'employees',
  'departments',
  'attendance',
  'leave',
  'recruitment',
  'payroll',
  'performance',
  'projects',
  'documents',
  'exit',
  'reports'
];

export function Plans() {
  const toast = useToast();
  const [rows, load] = useLoad('/platform/plans');
  const [e, setE] = useState(null);
  const [tab, setTab] = useState(null);

  // Tabs: Free trial first, then one per billing term (Monthly, Quarterly, ...)
  const TERM_NAMES = { 30: 'Monthly', 90: 'Quarterly', 183: 'Half-Yearly', 365: 'Yearly', 1095: '3 Years' };
  const all = rows || [];
  const hasFree = all.some(p => p.price <= 0);
  const terms = [...new Set(all.filter(p => p.price > 0).map(p => p.durationDays))].sort((a, b) => a - b);
  const tabs = [...(hasFree ? ['free'] : []), ...terms];
  const activeTab = tabs.includes(tab) ? tab : tabs[0];
  const shown = all
    .filter(p => (activeTab === 'free' ? p.price <= 0 : p.price > 0 && p.durationDays === activeTab))
    .sort((a, b) => a.price - b.price);
  const countOf = t => all.filter(p => (t === 'free' ? p.price <= 0 : p.price > 0 && p.durationDays === t)).length;

  const save = async ev => {
    ev.preventDefault();

    try {
      const b = {
        name: e.name,
        price: +e.price,
        durationDays: +e.durationDays,
        maxEmployees: +e.maxEmployees,
        modules: e.modules,
        active: e.active !== false
      };

      e._id
        ? await api.put(`/platform/plans/${e._id}`, b)
        : await api.post('/platform/plans', b);

      setE(null);
      load();
      toast('Subscription plan saved');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Subscription plans"
      subtitle="Configure pricing, access limits and available modules."
      actions={
        <button
          className="btn-primary"
          onClick={() =>
            setE({
              name: '',
              price: 0,
              durationDays: typeof activeTab === 'number' ? activeTab : 30,
              maxEmployees: 10,
              modules: ['employees', 'departments']
            })
          }
        >
          <Icon name="plus" size={16} />
          New plan
        </button>
      }
    >
      <div className={`${panelClass} overflow-hidden`}>
        <SectionHeading
          icon="layers"
          title="Available plans"
          subtitle="Manage your platform subscription packages"
        />

        {tabs.length > 1 && (
          <div role="tablist" aria-label="Billing term" className="mb-4 flex flex-wrap gap-2 px-1">
            {tabs.map(t => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={t === activeTab}
                onClick={() => setTab(t)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  t === activeTab
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25'
                    : 'border border-slate-200 bg-white/70 text-slate-600 hover:border-indigo-200 hover:text-indigo-600'
                }`}
              >
                {t === 'free' ? 'Free trial' : TERM_NAMES[t] || `${t} days`}
                <span className="ml-2 text-[11px] opacity-70">{countOf(t)}</span>
              </button>
            ))}
          </div>
        )}

        <Table
          rows={rows ? shown : rows}
          columns={[
            { label: 'Plan', key: 'name' },
            {
              label: 'Price',
              render: r => <b>{rupee(r.price)}</b>
            },
            {
              label: 'Duration',
              render: r => `${r.durationDays} days`
            },
            { label: 'Max employees', key: 'maxEmployees' },
            {
              label: 'Modules',
              render: r => (
                <span className="text-xs text-slate-500">
                  {(r.modules || []).join(', ')}
                </span>
              )
            },
            {
              label: 'Status',
              render: r => (
                <Badge value={r.active ? 'active' : 'suspended'} />
              )
            },
            {
              label: 'Actions',
              render: r => (
                <button
                  className="font-semibold text-indigo-600"
                  onClick={() =>
                    setE({ ...r, modules: r.modules || [] })
                  }
                >
                  Edit plan
                </button>
              )
            }
          ]}
        />
      </div>

      {e && (
        <Modal
          title={
            e._id
              ? 'Edit subscription plan'
              : 'Create subscription plan'
          }
          onClose={() => setE(null)}
        >
          <form onSubmit={save} className="space-y-4">
            {[
              ['name', 'Plan name', 'text'],
              ['price', 'Price', 'number'],
              ['durationDays', 'Duration (days)', 'number'],
              ['maxEmployees', 'Maximum employees', 'number']
            ].map(([k, l, t]) => (
              <Field key={k} label={l}>
                <input
                  className={inputClass}
                  type={t}
                  required
                  min={t === 'number' ? 0 : undefined}
                  value={e[k]}
                  onChange={ev =>
                    setE({ ...e, [k]: ev.target.value })
                  }
                />
              </Field>
            ))}


            <Field label="Included modules">
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-3">
                {MODULES.map(m => (
                  <label
                    key={m}
                    className="flex cursor-pointer items-center gap-2 rounded-xl p-2 text-xs font-medium capitalize text-slate-600 hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-indigo-600"
                      checked={e.modules.includes(m)}
                      onChange={ev =>
                        setE({
                          ...e,
                          modules: ev.target.checked
                            ? [...e.modules, m]
                            : e.modules.filter(x => x !== m)
                        })
                      }
                    />
                    {m}
                  </label>
                ))}
              </div>
            </Field>

            
          {  <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-indigo-600"
                checked={e.active !== false}
                onChange={ev => setE({ ...e, active: ev.target.checked })}
              />
              <span>
                <b>Active</b>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Inactive plans are hidden from companies. Companies already on them keep working.
                </span>
              </span>
              </label>}

            {/* <label className="flex items-center gap-2 rounded-xl bg-indigo-50/70 p-3 text-sm font-medium text-indigo-800">
              <input
                type="checkbox"
                className="h-4 w-4 accent-indigo-600"
                checked={e.active !== false}
                onChange={ev =>
                  setE({ ...e, active: ev.target.checked })
                }
              />
              Plan is active and available
            </label> */}

            <ModalActions>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setE(null)}
              >
                Cancel
              </button>

              <button className="btn-primary">
                Save plan
              </button>
            </ModalActions>
          </form>
        </Modal>
      )}
    </Page>
  );
}

// ------------------------------------------------------
// PLATFORM USERS
// ------------------------------------------------------

export function PlatformUsers() {
  const toast = useToast();
  const confirm = useConfirm();

  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [pw, setPw] = useState(null);

  const [rows] = useLoad('/platform/users', {
    search: search || undefined,
    role: role || undefined
  });

  const reset = async u => {
    if (
      !(await confirm({
        title: `Reset password for ${u.name}?`,
        message:
          'A temporary password is generated and every session of this user is signed out.',
        confirmText: 'Reset password'
      }))
    ) {
      return;
    }

    try {
      const r = await api.post(
        `/platform/users/${u._id}/reset-password`
      );

      setPw({
        name: u.name,
        pw: r.data.temporaryPassword
      });
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Platform users"
      subtitle="Manage users and access across all registered companies."
      actions={
        <div className="flex flex-wrap gap-2">
          <input
            className="input min-w-0 sm:w-56"
            placeholder="Search users..."
            aria-label="Search users"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            className="input sm:w-44"
            aria-label="Role"
            value={role}
            onChange={e => setRole(e.target.value)}
          >
            <option value="">All roles</option>
            {[
              'company_admin',
              'hr',
              'team_leader',
              'employee',
              'manager',
              'dept_head',
              'ceo'
            ].map(r => (
              <option key={r} value={r}>
                {r.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      }
    >
      <div className={`${panelClass} overflow-hidden`}>
        <SectionHeading
          icon="users"
          title="User directory"
          subtitle="Platform-wide user accounts and roles"
        />

        <Table
          rows={rows}
          columns={[
            { label: 'Name', key: 'name' },
            { label: 'Email', key: 'email' },
            {
              label: 'Company',
              render: r => r.tenantId?.name
            },
            {
              label: 'Role',
              render: r => (
                <span className="capitalize font-medium">
                  {(r.role || '').replace('_', ' ')}
                </span>
              )
            },
            {
              label: 'Status',
              render: r => <Badge value={r.status} />
            },
            {
              label: 'Last login',
              render: r => fmtDate(r.lastLoginAt)
            },
            {
              label: 'Actions',
              render: r =>
                r.role !== 'super_admin' && (
                  <button
                    className="link-btn"
                    onClick={() => reset(r)}
                  >
                    <Icon name="key" size={14} />
                    Reset password
                  </button>
                )
            }
          ]}
        />
      </div>

      {pw && (
        <Modal
          title="Temporary password"
          onClose={() => setPw(null)}
        >
          <div className="mb-4 rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800">
            <Icon name="alert" size={17} />
            This password is shown only once. Share it securely.
          </div>

          <p className="text-sm">
            New password for <b>{pw.name}</b>:
          </p>

          <code className="mt-3 block select-all break-all rounded-2xl bg-slate-900 p-4 text-center text-lg font-bold text-white">
            {pw.pw}
          </code>

          <p className="mt-3 text-xs text-slate-500">
            They must change it at next login. This reset was written to the
            audit log.
          </p>
        </Modal>
      )}
    </Page>
  );
}

// ------------------------------------------------------
// PAYMENT APPROVALS
// ------------------------------------------------------

export function PaymentApprovals() {
  const toast = useToast();
  const confirm = useConfirm();

  const [tab, setTab] = useState('pending');
  const [rows, load] = useLoad('/platform/invoices', {
    status: tab === 'all' ? undefined : tab
  });

  const [sel, setSel] = useState(null);
  const [proof, setProof] = useState(null);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSel(null);
  }, [tab]);

  useEffect(() => {
    setProof(null);
    setVerified(false);

    if (!sel?.paymentProof?.originalName) return;

    let url;
    let cancelled = false;

    fetchBlobUrl(`/platform/invoices/${sel._id}/proof`)
      .then(p => {
        url = p.url;

        if (!cancelled) {
          setProof(p);
        } else {
          URL.revokeObjectURL(p.url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProof({ error: true });
        }
      });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [sel?._id]);

  const approve = async () => {
    if (
      !(await confirm({
        title: 'Approve and activate?',
        message: `${sel.tenantId?.name} will get the ${sel.planName} plan immediately. This cannot be undone.`,
        confirmText: 'Approve & activate'
      }))
    ) {
      return;
    }

    setBusy(true);

    try {
      await api.post(`/platform/invoices/${sel._id}/approve`, {
        verified: true
      });

      toast('Payment approved. Plan activated.');
      setSel(null);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
      load();
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    const reason = await confirm({
      title: 'Reject this payment?',
      message:
        'The company stays on its current plan. They will see your reason.',
      danger: true,
      confirmText: 'Reject',
      input: {
        label: 'Reason for rejection',
        required: true
      }
    });

    if (!reason) return;

    setBusy(true);

    try {
      await api.post(`/platform/invoices/${sel._id}/reject`, {
        reason
      });

      toast('Request rejected');
      setSel(null);
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Payment approvals"
      subtitle="Verify payment evidence before activating any company subscription."
    >
      <div className="mb-5 rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-blue-700 p-5 text-white shadow-lg shadow-indigo-200/50 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
            <Icon name="shield" size={24} />
          </div>

          <div>
            <h3 className="font-bold">
              Manual payment verification
            </h3>
            <p className="mt-1 text-sm text-indigo-100">
              Subscriptions are activated only after your approval.
            </p>
          </div>
        </div>
      </div>

      <div className={panelClass}>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'pending', label: 'Pending', icon: 'clock' },
            { key: 'paid', label: 'Approved', icon: 'check-circle' },
            { key: 'rejected', label: 'Rejected', icon: 'x' },
            { key: 'all', label: 'All', icon: 'list' }
          ]}
        />

        <div className="mt-4 overflow-hidden">
          <Table
            rows={rows}
            onRowClick={setSel}
            empty="No requests in this view"
            columns={[
              {
                label: 'Request',
                render: r => (
                  <span className="font-semibold text-indigo-700">
                    {r.requestNo || r.invoiceNo}
                  </span>
                )
              },
              {
                label: 'Company',
                render: r => r.tenantId?.name
              },
              { label: 'Plan', key: 'planName' },
              {
                label: 'Amount',
                render: r => <b>{rupee(r.amount)}</b>
              },
              { label: 'Transaction ID', key: 'transactionId' },
              {
                label: 'Status',
                render: r => (
                  <Badge
                    value={r.status === 'paid' ? 'approved' : r.status}
                  />
                )
              },
              {
                label: 'Submitted',
                render: r => fmtDate(r.createdAt)
              }
            ]}
          />
        </div>
      </div>

      {sel && (
        <Modal
          wide
          title={`${sel.requestNo || sel.invoiceNo} · ${sel.tenantId?.name}`}
          onClose={() => setSel(null)}
        >
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Company', sel.tenantId?.name],
              ['Company email', sel.tenantId?.email],
              ['Plan', sel.planName],
              ['Amount', rupee(sel.amount)],
              ['Transaction ID', sel.transactionId],
              ['Method', sel.method],
              ['Requested by', sel.requestedBy?.name],
              ['Submitted', fmtDateTime(sel.createdAt)],
              [
                'Status',
                sel.status === 'paid' ? 'approved' : sel.status
              ]
            ].map(([k, v]) => (
              <div
                key={k}
                className="min-w-0 rounded-xl bg-white/80 p-3"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {k}
                </div>

                <div className="mt-1 break-words text-sm font-semibold text-slate-700">
                  {v || '—'}
                </div>
              </div>
            ))}
          </div>

          {sel.notes && (
            <p className="mt-3 rounded-2xl border border-slate-100 bg-white p-3 text-sm">
              <b>Company note:</b> {sel.notes}
            </p>
          )}

          <div className="mt-5">
            <SectionHeading
              icon="file"
              title="Payment proof"
              subtitle="Uploaded transaction evidence"
            />

            {!sel.paymentProof?.originalName ? (
              <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                No proof uploaded.
              </div>
            ) : !proof ? (
              <Spinner label="Loading proof..." />
            ) : proof.error ? (
              <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-600">
                Could not load the proof file.
              </div>
            ) : proof.type === 'application/pdf' ? (
              <iframe
                title="Payment proof"
                src={proof.url}
                className="h-96 w-full rounded-2xl border"
              />
            ) : (
              <img
                alt="Payment proof"
                src={proof.url}
                className="max-h-96 w-full rounded-2xl border bg-slate-50 object-contain"
              />
            )}

            {proof?.url && (
              <a
                className="link-btn mt-2 inline-block"
                href={proof.url}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="external-link" size={14} />
                Open in new tab
              </a>
            )}
          </div>

          {sel.status === 'rejected' && (
            <div className="mt-4 rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
              <b>Rejected:</b> {sel.rejectionReason}
            </div>
          )}

          {sel.status === 'paid' && (
            <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-700">
              <b>Approved by</b> {sel.reviewedBy?.name} on{' '}
              {fmtDateTime(sel.reviewedAt)}.

              <p className="mt-1">
                Valid {fmtDate(sel.periodStart)} –{' '}
                {fmtDate(sel.periodEnd)}.
              </p>
            </div>
          )}

          {sel.status === 'pending' && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <label className="flex min-h-[44px] items-start gap-3 rounded-2xl bg-indigo-50/70 p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-indigo-600"
                  checked={verified}
                  onChange={e => setVerified(e.target.checked)}
                />

                <span>
                  I have verified that <b>{rupee(sel.amount)}</b> was
                  received for transaction <b>{sel.transactionId}</b>.
                </span>
              </label>

              <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  className="btn-danger"
                  disabled={busy}
                  onClick={reject}
                >
                  Reject request
                </button>

                <button
                  className="btn-success"
                  disabled={!verified || busy}
                  onClick={approve}
                >
                  <Icon name="check" size={16} />
                  Approve & activate
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </Page>
  );
}

// ------------------------------------------------------
// INVOICES
// ------------------------------------------------------

export function Invoices() {
  const [rows] = useLoad('/platform/invoices');

  return (
    <Page
      title="Payments & subscriptions"
      subtitle="Review payment and subscription records across companies."
    >
      <div className={`${panelClass} overflow-hidden`}>
        <SectionHeading
          icon="credit-card"
          title="Payment history"
          subtitle="All submitted payment requests"
        />

        <Table
          rows={rows}
          columns={[
            {
              label: 'Request',
              render: r => (
                <span className="font-semibold text-indigo-700">
                  {r.requestNo || r.invoiceNo}
                </span>
              )
            },
            {
              label: 'Company',
              render: r => r.tenantId?.name
            },
            { label: 'Plan', key: 'planName' },
            {
              label: 'Amount',
              render: r => <b>{rupee(r.amount)}</b>
            },
            { label: 'Transaction ID', key: 'transactionId' },
            {
              label: 'Status',
              render: r => (
                <Badge
                  value={r.status === 'paid' ? 'approved' : r.status}
                />
              )
            },
            {
              label: 'Date',
              render: r => fmtDate(r.createdAt)
            }
          ]}
        />
      </div>
    </Page>
  );
}

// ------------------------------------------------------
// AUDIT LOGS
// ------------------------------------------------------

export function Audit() {
  const [page, setPage] = useState(1);
  const [d] = useLoad('/platform/audit', { page });

  return (
    <Page
      title="Platform audit logs"
      subtitle="Track important actions performed across TenantOS."
      actions={
        <div className="flex gap-2">
          <button
            className="btn-ghost"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Prev
          </button>

          <button
            className="btn-ghost"
            disabled={!d || page >= d.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      }
    >
      <div className={`${panelClass} overflow-hidden`}>
        <SectionHeading
          icon="history"
          title="Activity history"
          subtitle={`Page ${page}${d?.pages ? ` of ${d.pages}` : ''}`}
        />

        <Table
          rows={d?.data}
          columns={[
            {
              label: 'When',
              render: r => new Date(r.createdAt).toLocaleString()
            },
            {
              label: 'Company',
              render: r => r.tenantId?.name || 'Platform'
            },
            { label: 'User', key: 'userName' },
            { label: 'Action', key: 'action' },
            { label: 'Entity', key: 'entity' },
            { label: 'IP address', key: 'ip' }
          ]}
        />
      </div>
    </Page>
  );
}

// ------------------------------------------------------
// SUPPORT TICKETS
// ------------------------------------------------------

export function Tickets() {
  const toast = useToast();
  const [rows, load] = useLoad('/platform/tickets');

  const [sel, setSel] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async body => {
    if (busy) return;

    setBusy(true);

    try {
      const { data } = await api.post(
        `/platform/tickets/${sel._id}/reply`,
        body
      );

      setSel({ ...sel, ...data });
      setText('');
      load();
      toast('Ticket updated');
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      title="Support tickets"
      subtitle="Respond to company support requests and manage ticket status."
    >
      <div className={`${panelClass} overflow-hidden`}>
        <SectionHeading
          icon="lifebuoy"
          title="Support inbox"
          subtitle="Company requests and conversations"
        />

        <Table
          rows={rows}
          onRowClick={setSel}
          columns={[
            {
              label: 'Company',
              render: r => r.tenantId?.name
            },
            { label: 'Subject', key: 'subject' },
            {
              label: 'Priority',
              render: r => <Badge value={r.priority} />
            },
            {
              label: 'Status',
              render: r => <Badge value={r.status} />
            },
            {
              label: 'Created',
              render: r => fmtDate(r.createdAt)
            }
          ]}
        />
      </div>

      {sel && (
        <Modal
          wide
          title={sel.subject}
          onClose={() => setSel(null)}
        >
          <div className="rounded-2xl bg-indigo-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-500">
              Ticket description
            </p>

            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {sel.description}
            </p>
          </div>

          <div className="my-4">
            <SectionHeading
              icon="message"
              title="Conversation"
              subtitle="Ticket replies and updates"
            />

            <div className="max-h-72 space-y-3 overflow-auto rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
              {sel.replies?.length ? (
                sel.replies.map((r, i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-white bg-white p-3 shadow-sm"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <b className="text-sm">{r.userName}</b>
                      <span className="text-xs text-slate-400">
                        {new Date(r.at).toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                      {r.text}
                    </div>
                  </div>
                ))
              ) : (
                <EmptyPanel
                  icon="message"
                  title="No replies yet"
                  text="Start the conversation by sending a reply."
                />
              )}
            </div>
          </div>

          <Field label="Write a reply">
            <textarea
              className={inputClass}
              rows={3}
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Type your response..."
            />
          </Field>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="btn-primary"
              disabled={!text.trim() || busy}
              onClick={() => act({ text })}
            >
              <Icon name="send" size={15} />
              Reply
            </button>

            {['in_progress', 'resolved', 'closed'].map(s => (
              <button
                key={s}
                className="btn-ghost capitalize"
                disabled={busy}
                onClick={() => act({ status: s })}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </Page>
  );
}

// ------------------------------------------------------
// PLATFORM SETTINGS
// ------------------------------------------------------

export function Settings() {
  const toast = useToast();
  const { reload } = usePlatform();
  const confirm = useConfirm();

  const [s, load] = useLoad('/platform/settings');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (s) {
      setF({
        platformName: 'TenantOS',
        supportEmail: '',
        paymentInstructions: '',
        payUpiId: '',
        payAccountName: '',
        payBankName: '',
        payAccountNumber: '',
        payIfsc: '',
        payQr: '',
        maintenanceMode: false,
        maintenanceMessage: '',
        ...s
      });
    }
  }, [s]);

  const save = async e => {
    e.preventDefault();

    if (
      f.maintenanceMode &&
      !s?.maintenanceMode &&
      !(await confirm({
        title: 'Turn on maintenance mode?',
        message:
          'All company users (admins, HR, team leaders and employees) will be blocked immediately. Only Super Admins can use the platform.',
        confirmText: 'Turn on'
      }))
    ) {
      return;
    }

    setBusy(true);

    try {
      await api.put('/platform/settings', f);

      toast('Platform settings saved');
      await load();
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  const set = k => e =>
    setF(o => ({
      ...o,
      [k]: e.target.value
    }));

  const pickQr = e => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      return toast('Choose a PNG, JPG or WebP image', 'err');
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const scale = Math.min(
        1,
        480 / Math.max(img.width, img.height)
      );

      const canvas = document.createElement('canvas');

      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const ctx = canvas.getContext('2d');

      if (!ctx) {
        URL.revokeObjectURL(url);
        return toast('Could not process that image', 'err');
      }

      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.drawImage(
        img,
        0,
        0,
        canvas.width,
        canvas.height
      );

      URL.revokeObjectURL(url);

      setF(o => ({
        ...o,
        payQr: canvas.toDataURL('image/png')
      }));
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast('Could not read that image', 'err');
    };

    img.src = url;
  };

  if (!f) {
    return (
      <Page
        title="Platform settings"
        subtitle="Configure your global platform preferences."
      >
        <div className={`${panelClass} h-52 animate-pulse`} />
      </Page>
    );
  }

  return (
    <Page
      title="Platform settings"
      subtitle="Manage global identity, payment information, support and operational preferences."
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <form
          onSubmit={save}
          className={`${panelClass} space-y-5`}
        >
          <SectionHeading
            icon="sliders"
            title="General configuration"
            subtitle="Changes apply across every company."
          />

          <Field
            label="Platform name"
            hint="Shown in the sidebar, login page, footer, browser tab and verification emails."
          >
            <input
              className={inputClass}
              required
              minLength={2}
              maxLength={60}
              value={f.platformName}
              onChange={set('platformName')}
            />
          </Field>

          <Field
            label="Support email"
            hint="Shown in the footer, support page and maintenance screen."
          >
            <input
              className={inputClass}
              type="email"
              placeholder="support@yourcompany.com"
              value={f.supportEmail}
              onChange={set('supportEmail')}
            />
          </Field>

          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
            <SectionHeading
              icon="credit-card"
              title="Payment details"
              subtitle="Shown to companies when they purchase a subscription."
            />

            <div className="flex flex-wrap items-center gap-4">
              {f.payQr ? (
                <img
                  src={f.payQr}
                  alt="Payment QR"
                  className="h-28 w-28 rounded-xl border bg-white object-contain"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-xl border border-dashed bg-white text-xs text-slate-400">
                  No QR uploaded
                </div>
              )}

              <div className="space-y-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={pickQr}
                  className="block max-w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
                />

                {f.payQr && (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() =>
                      setF(o => ({
                        ...o,
                        payQr: ''
                      }))
                    }
                  >
                    Remove QR
                  </button>
                )}

                <p className="text-xs text-slate-500">
                  PNG, JPG or WebP. Image is resized to a maximum 480px.
                </p>
              </div>
            </div>

            <Field label="UPI ID">
              <input
                className={inputClass}
                maxLength={100}
                placeholder="name@bank"
                value={f.payUpiId}
                onChange={set('payUpiId')}
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Account holder name">
                <input
                  className={inputClass}
                  maxLength={100}
                  value={f.payAccountName}
                  onChange={set('payAccountName')}
                />
              </Field>

              <Field label="Bank name">
                <input
                  className={inputClass}
                  maxLength={100}
                  value={f.payBankName}
                  onChange={set('payBankName')}
                />
              </Field>

              <Field label="Account number">
                <input
                  className={inputClass}
                  maxLength={40}
                  inputMode="numeric"
                  value={f.payAccountNumber}
                  onChange={set('payAccountNumber')}
                />
              </Field>

              <Field label="IFSC">
                <input
                  className={`${inputClass} uppercase`}
                  maxLength={20}
                  value={f.payIfsc}
                  onChange={set('payIfsc')}
                />
              </Field>
            </div>
          </div>

          <Field
            label="Payment instructions"
            hint="Extra note shown with the payment details, such as the reference to quote."
          >
            <textarea
              className={inputClass}
              rows={5}
              maxLength={2000}
              value={f.paymentInstructions}
              onChange={set('paymentInstructions')}
              placeholder="Enter bank or UPI payment instructions..."
            />

            <p className="mt-1 text-right text-xs text-slate-400">
              {(f.paymentInstructions || '').length}/2000
            </p>
          </Field>

          <div
            className={`rounded-2xl border p-4 ${
              f.maintenanceMode
                ? 'border-amber-200 bg-amber-50/80'
                : 'border-slate-200 bg-white/60'
            }`}
          >
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-amber-600"
                checked={!!f.maintenanceMode}
                onChange={e =>
                  setF(o => ({
                    ...o,
                    maintenanceMode: e.target.checked
                  }))
                }
              />

              <span>
                <b className="text-slate-800">
                  Maintenance mode
                </b>

                <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                  Blocks sign-in, registration and API use for every company
                  user. Super Admins are not affected.
                </span>
              </span>
            </label>

            {f.maintenanceMode && (
              <div className="mt-3">
                <Field label="Message shown to users (optional)">
                  <input
                    className={inputClass}
                    maxLength={300}
                    placeholder="We are upgrading the platform and will be back by 6 PM IST."
                    value={f.maintenanceMessage || ''}
                    onChange={set('maintenanceMessage')}
                  />
                </Field>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <button
              className="btn-primary"
              disabled={busy}
            >
              {busy ? (
                'Saving...'
              ) : (
                <>
                  <Icon name="check" size={16} />
                  Save settings
                </>
              )}
            </button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-blue-700 p-5 text-white shadow-lg shadow-indigo-200/50">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
              <Icon name="shield" size={24} />
            </div>

            <h3 className="text-lg font-bold">
              Platform configuration
            </h3>

            <p className="mt-2 text-sm leading-relaxed text-indigo-100">
              Keep platform identity, payment information and support details
              up to date.
            </p>
          </div>

          <div className={panelClass}>
            <h3 className="font-bold text-slate-800">
              Configuration summary
            </h3>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Platform</span>
                <span className="font-semibold text-slate-700">
                  {f.platformName || '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Support email</span>
                <span className="max-w-[150px] truncate font-semibold text-slate-700">
                  {f.supportEmail || 'Not set'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Payment QR</span>
                <Badge value={f.payQr ? 'active' : 'inactive'} />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Maintenance</span>
                <Badge
                  value={f.maintenanceMode ? 'active' : 'inactive'}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </Page>
  );
}