
import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import ResourcePage from '../components/ResourcePage.jsx';
import {
  Page,
  Table,
  Badge,
  Modal,
  Field,
  Stat,
  EmptyState,
  Skeleton,
  ProgressBar,
  useToast,
  useConfirm,
  toInputDate
} from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import {
  canResetUI,
  canChangeRoleUI,
  assignableRoles,
  roleLabel
} from '../lib/policy.js';

/* =========================================================
   SHARED UI HELPERS
========================================================= */

const SectionHeader = ({ icon, title, subtitle, action }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex min-w-0 items-center gap-3">
      <span className="stat-icon tint-indigo shrink-0">
        <Icon name={icon} size={19} />
      </span>
      <div className="min-w-0">
        <h2 className="font-extrabold tracking-tight text-slate-800">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
        )}
      </div>
    </div>
    {action}
  </div>
);

const InfoPanel = ({ icon, title, children, tint = 'indigo' }) => {
  const styles = {
    indigo: 'border-indigo-100 bg-indigo-50/60 text-indigo-600',
    violet: 'border-violet-100 bg-violet-50/60 text-violet-600',
    amber: 'border-amber-100 bg-amber-50/60 text-amber-700',
    green: 'border-emerald-100 bg-emerald-50/60 text-emerald-700'
  };

  return (
    <div className={`rounded-2xl border p-4 ${styles[tint] || styles.indigo}`}>
      <div className="mb-2 flex items-center gap-2 font-bold">
        <Icon name={icon} size={17} />
        {title}
      </div>
      <div className="text-sm leading-relaxed text-slate-600">
        {children}
      </div>
    </div>
  );
};

const Avatar = ({ name, icon = 'user-round', tint = 'indigo', size = 'normal' }) => {
  const dimensions = size === 'small'
    ? '!h-8 !w-8'
    : size === 'large'
      ? '!h-12 !w-12'
      : '!h-10 !w-10';

  return (
    <span className={`stat-icon tint-${tint} ${dimensions} shrink-0`}>
      <Icon name={icon} size={size === 'small' ? 15 : 18} />
    </span>
  );
};

/* =========================================================
   DEPARTMENTS
========================================================= */

export const Departments = () => {
  const { can } = useAuth();
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const toast = useToast();

  const viewDepartment = async (row) => {
    setLoadingDetail(true);

    try {
      const { data } = await api.get(`/departments/${row._id}/detail`);
      setDetail(data);
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <>
      <ResourcePage
        title="Departments"
        endpoint="/departments"
        canWrite={can('org.manage')}
        columns={[
          {
            label: 'Department',
            key: 'name',
            render: (row) => (
              <div className="flex min-w-0 items-center gap-3 py-1">
                <Avatar icon="building-2" tint="indigo" />
                <div className="min-w-0">
                  <div className="truncate font-extrabold text-slate-800">
                    {row.name}
                  </div>
                  <div className="mt-0.5 max-w-xs truncate text-xs text-slate-400">
                    {row.description || 'Organization department'}
                  </div>
                </div>
              </div>
            )
          },
          {
            label: 'Department Head',
            key: 'head.name',
            render: (row) => (
              <div className="flex items-center gap-2">
                <Avatar icon="crown" tint="amber" size="small" />
                <span className="font-semibold text-slate-700">
                  {row.head?.name || 'Not assigned'}
                </span>
              </div>
            )
          },
          {
            label: 'Manager',
            key: 'manager.name',
            render: (row) => (
              <div className="flex items-center gap-2">
                <Avatar icon="user-round" tint="blue" size="small" />
                <span className="font-medium text-slate-600">
                  {row.manager?.name || 'Not assigned'}
                </span>
              </div>
            )
          },
          {
            label: 'Details',
            nowrap: true,
            render: (row) => (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-600 transition hover:border-indigo-200 hover:bg-indigo-100 active:scale-95"
                onClick={() => viewDepartment(row)}
              >
                <Icon name="eye" size={15} />
                View details
              </button>
            )
          }
        ]}
        fields={[
          { name: 'name', required: true },
          { name: 'description', type: 'textarea' },
          {
            name: 'head',
            label: 'Department head',
            type: 'ref',
            ref: { endpoint: '/employees/directory' }
          },
          {
            name: 'manager',
            label: 'Department manager',
            type: 'ref',
            ref: { endpoint: '/employees/directory' }
          }
        ]}
      />

      {loadingDetail && (
        <Modal
          title="Loading department"
          onClose={() => setLoadingDetail(false)}
        >
          <Skeleton lines={4} />
        </Modal>
      )}

      {detail && (
        <Modal
          wide
          title={detail.department.name}
          onClose={() => setDetail(null)}
        >
          <div className="space-y-6">
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5">
              <div className="flex items-center gap-3">
                <Avatar icon="building-2" size="large" />
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-extrabold text-slate-800">
                    {detail.department.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {detail.department.description || 'Department overview'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600">
                  <Icon name="crown" size={15} />
                  Department head
                </div>
                <div className="font-bold text-slate-800">
                  {detail.department.head?.name || 'Not assigned'}
                </div>
              </div>

              <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-600">
                  <Icon name="user-round" size={15} />
                  Department manager
                </div>
                <div className="font-bold text-slate-800">
                  {detail.department.manager?.name || 'Not assigned'}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Stat label="Teams" value={detail.teams.length} icon="users" tint="indigo" />
              <Stat label="Employees" value={detail.employees.length} icon="users-round" tint="green" />
            </div>

            <div>
              <SectionHeader
                icon="users"
                title="Teams & leaders"
                subtitle="Teams operating under this department"
              />

              <div className="mt-3">
                {detail.teams.length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {detail.teams.map((team) => (
                      <div
                        key={team._id}
                        className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 transition hover:border-indigo-100 hover:shadow-sm"
                      >
                        <Avatar icon="users" tint="indigo" size="small" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-slate-700">{team.name}</div>
                          <div className="mt-0.5 truncate text-xs text-slate-400">
                            {team.leader?.name || 'No leader assigned'}
                          </div>
                        </div>
                        <Icon name="chevron-right" size={16} className="text-slate-300" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon="users"
                    title="No teams assigned"
                    hint="Teams belonging to this department will appear here."
                  />
                )}
              </div>
            </div>

            <div>
              <SectionHeader
                icon="contact-round"
                title={`Employees (${detail.employees.length})`}
                subtitle="People working in this department"
              />

              <div className="mt-3">
                {detail.employees.length ? (
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {detail.employees.map((employee) => (
                      <div
                        key={employee._id}
                        className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3"
                      >
                        <Avatar icon="user-round" tint="blue" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-slate-700">{employee.name}</div>
                          <div className="mt-0.5 text-xs text-slate-400">
                            {employee.designation?.name || 'Employee'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon="user-round"
                    title="No employees"
                    hint="Employees assigned to this department will appear here."
                  />
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};

/* =========================================================
   DESIGNATIONS
========================================================= */

export const Designations = () => {
  const { can } = useAuth();

  return (
    <ResourcePage
      title="Designations"
      endpoint="/designations"
      canWrite={can('org.manage')}
      columns={[
        {
          label: 'Rank',
          key: 'rank',
          render: (row) => (
            <span className="inline-flex h-9 min-w-10 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 px-3 text-sm font-extrabold text-indigo-600">
              {row.rank ?? '—'}
            </span>
          )
        },
        {
          label: 'Designation',
          key: 'name',
          render: (row) => (
            <div className="flex min-w-0 items-center gap-3 py-1">
              <Avatar icon="briefcase-business" tint="violet" />
              <div className="min-w-0">
                <div className="truncate font-extrabold text-slate-800">{row.name}</div>
                <div className="text-xs text-slate-400">Organization position</div>
              </div>
            </div>
          )
        },
        {
          label: 'Management level',
          key: 'level',
          render: (row) => (
            <span className="inline-flex rounded-full border border-violet-100 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-600">
              {row.level || 'Not specified'}
            </span>
          )
        }
      ]}
      fields={[
        { name: 'name', required: true },
        {
          name: 'level',
          type: 'select',
          options: [
            'Top Management',
            'Senior Management',
            'Middle Management',
            'Team Management',
            'Employee Level'
          ]
        },
        { name: 'rank', type: 'number', label: 'Rank (1 = highest)' },
        { name: 'description', type: 'textarea' }
      ]}
    />
  );
};

/* =========================================================
   EMPLOYEES
========================================================= */

const blank = {
  name: '',
  email: '',
  phone: '',
  department: '',
  designation: '',
  team: '',
  reportingManager: '',
  role: 'employee',
  joiningDate: ''
};

export function Employees() {
  const { user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const tlOn = !!user.tenant?.settings?.allowTeamLeaderPasswordReset;

  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');

  const [lk, setLk] = useState({
    departments: [],
    designations: [],
    teams: [],
    people: [],
    roles: []
  });

  const [form, setForm] = useState(null);
  const [pw, setPw] = useState(null);
  const [roleEdit, setRoleEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savingRole, setSavingRole] = useState(false);

  const load = useCallback(() => {
    return api.get('/employees', {
      params: {
        limit: 500,
        search: q || undefined,
        status: status || undefined
      }
    })
      .then((response) => setRows(response.data.data))
      .catch((error) => {
        toast(errMsg(error), 'err');
        setRows([]);
      });
  }, [q, status, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    Promise.all([
      api.get('/departments', { params: { limit: 200 } }),
      api.get('/designations', { params: { limit: 200 } }),
      api.get('/teams', { params: { limit: 200 } }),
      api.get('/employees/directory')
    ])
      .then(([departments, designations, teams, people]) => {
        setLk({
          departments: departments.data.data,
          designations: designations.data.data,
          teams: teams.data.data,
          people: people.data,
          roles: []
        });
      })
      .catch((error) => toast(errMsg(error), 'err'));
  }, [toast]);

  const canWrite = can('employees.write');

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);

    try {
      const body = { ...form };

      Object.keys(body).forEach((key) => {
        if (body[key] === '') delete body[key];
      });

      if (form._id) {
        [
          '_id',
          'employeeId',
          'role',
          'permissions',
          'tenantId'
        ].forEach((key) => delete body[key]);

        // Protect the currently logged-in user's email.
        if (form._id === user._id) {
          delete body.email;
        }

        await api.put(`/employees/${form._id}`, body);

        toast('Employee updated successfully');
      } else {
        const { data } = await api.post('/employees', body);

        setPw({
          email: body.email,
          password: data.temporaryPassword
        });

        toast('Employee created successfully');
      }

      setForm(null);
      await load();
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setSaving(false);
    }
  };

  const edit = (row) => {
    setForm({
      ...row,
      department: row.department?._id || '',
      designation: row.designation?._id || '',
      team: row.team?._id || '',
      reportingManager: row.reportingManager?._id || '',
      joiningDate: toInputDate(row.joiningDate)
    });
  };

  const saveRole = async () => {
    if (!roleEdit) return;
    setSavingRole(true);

    try {
      await api.patch(`/employees/${roleEdit._id}/role`, {
        role: roleEdit.role
      });

      toast('Role updated successfully');
      setRoleEdit(null);
      load();
    } catch (error) {
      toast(errMsg(error), 'err');
    } finally {
      setSavingRole(false);
    }
  };

  const reset = async (row) => {
    const accepted = await confirm({
      title: `Reset password for ${row.name}?`,
      message: 'A temporary password is generated and all of their sessions are signed out. This is recorded in the audit log.',
      confirmText: 'Reset password'
    });

    if (!accepted) return;

    try {
      const { data } = await api.post(`/employees/${row._id}/reset-password`);

      setPw({
        email: row.email,
        password: data.temporaryPassword
      });
    } catch (error) {
      toast(errMsg(error), 'err');
    }
  };

  const sel = (key, list, label = 'name') => (
    <select
      className="input"
      value={form[key] || ''}
      onChange={(event) => setForm({
        ...form,
        [key]: event.target.value
      })}
    >
      <option value="">— Select —</option>
      {list.map((option) => (
        <option key={option._id} value={option._id}>
          {option[label]}
        </option>
      ))}
    </select>
  );

  const activeCount = rows?.filter((row) => row.status === 'active').length ?? 0;
  const inactiveCount = rows?.filter((row) => row.status === 'inactive').length ?? 0;
  const resignedCount = rows?.filter((row) => row.status === 'resigned').length ?? 0;

  const EmployeeActions = ({ row, mobile = false }) => {
    if (!canWrite) {
      return (
        <span className="text-xs font-medium text-slate-400">
          No actions available
        </span>
      );
    }

    return (
      <div className={`flex ${mobile ? 'w-full flex-wrap' : 'min-w-[245px] flex-nowrap'} items-center gap-2`}>
        <button
          type="button"
          onClick={() => edit(row)}
          title="Edit employee"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 text-xs font-bold text-indigo-600 transition hover:bg-indigo-100 active:scale-95"
        >
          <Icon name="pencil" size={14} />
          Edit
        </button>

        {(can('roles.manage') || can('teams.manage')) &&
          canChangeRoleUI(user, row) && (
            <button
              type="button"
              onClick={() => setRoleEdit({
                _id: row._id,
                name: row.name,
                role: row.role
              })}
              title="Change employee role"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50/70 px-3 text-xs font-bold text-violet-600 transition hover:bg-violet-100 active:scale-95"
            >
              <Icon name="shield-check" size={14} />
              Role
            </button>
          )}

        {canResetUI(user, row, tlOn) && (
          <button
            type="button"
            onClick={() => reset(row)}
            title="Reset employee password"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-100 bg-amber-50/70 px-3 text-xs font-bold text-amber-700 transition hover:bg-amber-100 active:scale-95"
          >
            <Icon name="key-round" size={14} />
            Reset
          </button>
        )}
      </div>
    );
  };

  return (
    <Page
      title="Employees"
      subtitle="Manage your workforce, roles, reporting relationships and employee records."
      actions={
        <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative w-full min-w-0 sm:w-56">
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              className="input w-full pl-9"
              aria-label="Search employees"
              placeholder="Search name / email / ID"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </div>

          <select
            className="input w-full sm:w-36"
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="resigned">Resigned</option>
          </select>

          {canWrite && (
            <button
              type="button"
              className="btn-primary w-full justify-center whitespace-nowrap sm:w-auto"
              onClick={() => setForm({ ...blank })}
            >
              <Icon name="user-plus" size={16} />
              Add employee
            </button>
          )}
        </div>
      }
    >
      {/* DASHBOARD STATISTICS */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stat
          label="Total employees"
          value={rows?.length ?? '—'}
          sub="Matching current filters"
          icon="users"
          tint="indigo"
        />
        <Stat
          label="Active employees"
          value={rows ? activeCount : '—'}
          sub="Currently working"
          icon="user-check"
          tint="green"
        />
        <Stat
          label="Inactive employees"
          value={rows ? inactiveCount : '—'}
          sub="Temporarily inactive"
          icon="user-minus"
          tint="amber"
        />
        <Stat
          label="Resigned employees"
          value={rows ? resignedCount : '—'}
          sub="Former employees"
          icon="user-x"
          tint="rose"
        />
      </div>

      {/* DIRECTORY HEADER */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white/90 shadow-sm">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
              <Icon name="contact-round" size={21} />
            </div>
            <div className="min-w-0">
              <h2 className="font-extrabold tracking-tight text-slate-800">
                Employee directory
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {rows ? `${rows.length} employee records found` : 'Loading employee records...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live directory
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-600">
              <Icon name="shield-check" size={14} />
              Role-based access
            </span>
          </div>
        </div>
      </div>

      {/* MOBILE EMPLOYEE CARDS */}
      <div className="grid min-w-0 grid-cols-1 gap-3 xl:hidden">
        {rows === null ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded-2xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            </div>
          ))
        ) : rows.length ? (
          rows.map((row) => (
            <article
              key={row._id}
              className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm transition hover:border-indigo-100 hover:shadow-md"
            >
              <div className="p-4">
                {/* Employee identity */}
                <div className="flex min-w-0 items-start gap-3">
                  <Avatar icon="user-round" tint="indigo" size="large" />

                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h3 className="min-w-0 break-words font-extrabold text-slate-800">
                        {row.name}
                      </h3>
                      <Badge value={row.status} />
                    </div>

                    <p className="mt-1 break-all text-xs text-slate-500">
                      {row.email}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-indigo-100 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-600">
                        {row.employeeId || 'No employee ID'}
                      </span>
                      <span className="rounded-lg border border-violet-100 bg-violet-50 px-2 py-1 text-[11px] font-bold text-violet-600">
                        {roleLabel(row.role)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Employee details */}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="min-w-0 rounded-xl bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Icon name="building-2" size={12} />
                      Department
                    </div>
                    <p className="truncate text-xs font-bold text-slate-700">
                      {row.department?.name || 'Not assigned'}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Icon name="briefcase-business" size={12} />
                      Designation
                    </div>
                    <p className="truncate text-xs font-bold text-slate-700">
                      {row.designation?.name || 'Not assigned'}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Icon name="user-round" size={12} />
                      Reporting manager
                    </div>
                    <p className="truncate text-xs font-bold text-slate-700">
                      {row.reportingManager?.name || 'Not assigned'}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Icon name="users" size={12} />
                      Teams
                    </div>
                    <p className="truncate text-xs font-bold text-slate-700">
                      {(row.teams || []).length
                        ? row.teams.map((team) => team.name).join(', ')
                        : 'No team'}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                {canWrite && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <EmployeeActions row={row} mobile />
                  </div>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <EmptyState
              icon="users"
              title="No employees found"
              hint="Try changing your search or status filter."
            />
          </div>
        )}
      </div>

      {/* DESKTOP EMPLOYEE TABLE */}
      <div className="hidden min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm xl:block">
        <Table
          rows={rows}
          columns={[
            {
              label: 'ID',
              key: 'employeeId'
            },
            {
              label: 'Employee',
              render: (row) => (
                <div className="flex min-w-0 items-center gap-3 py-1">
                  <Avatar icon="user-round" tint="indigo" />
                  <div className="min-w-0">
                    <div className="truncate font-extrabold text-slate-800">{row.name}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{row.employeeId || 'No employee ID'}</div>
                  </div>
                </div>
              )
            },
            { label: 'Email', key: 'email' },
            { label: 'Department', key: 'department.name' },
            { label: 'Designation', key: 'designation.name' },
            {
              label: 'Teams',
              render: (row) => (
                <div className="flex max-w-48 flex-wrap gap-1">
                  {(row.teams || []).length ? (
                    row.teams.map((team) => (
                      <span
                        key={team._id || team.name}
                        className="rounded-lg border border-indigo-100 bg-indigo-50 px-2 py-1 text-xs font-bold text-indigo-600"
                      >
                        {team.name}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">No team</span>
                  )}
                </div>
              )
            },
            { label: 'Manager', key: 'reportingManager.name' },
            {
              label: 'Role',
              render: (row) => (
                <span className="inline-flex whitespace-nowrap rounded-lg border border-violet-100 bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-600">
                  {roleLabel(row.role)}
                </span>
              )
            },
            {
              label: 'Status',
              render: (row) => <Badge value={row.status} />
            },
            {
              label: 'Actions',
              nowrap: true,
              render: (row) => <EmployeeActions row={row} />
            }
          ]}
        />
      </div>

      {/* EMPLOYEE FORM */}
      {form && (
        <Modal
          wide
          title={form._id ? 'Edit employee' : 'Add new employee'}
          onClose={() => !saving && setForm(null)}
        >
          <form onSubmit={save} className="space-y-6">
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4">
              <div className="flex items-center gap-3">
                <Avatar icon="user-round-plus" size="large" />
                <div>
                  <div className="font-extrabold text-slate-800">Employee information</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Add personal details and assign the employee to your organization.
                  </div>
                </div>
              </div>
            </div>

            <div>
              <SectionHeader
                icon="user-round"
                title="Personal information"
                subtitle="Basic employee contact details"
              />

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label="Full name">
                  <input
                    className="input"
                    required
                    placeholder="Enter full name"
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                  />
                </Field>

                <Field
                  label="Email address"
                  hint={
                    form._id
                      ? form._id === user._id
                        ? 'You cannot change your own login email.'
                        : 'Changing this email updates the employee login email and signs them out.'
                      : 'This email will be used for employee login.'
                  }
                >
                  <input
                    className="input"
                    type="email"
                    required
                    disabled={form._id === user._id}
                    placeholder="employee@company.com"
                    value={form.email || ''}
                    onChange={(event) =>
                      setForm({ ...form, email: event.target.value })
                    }
                  />
                </Field>

                <Field label="Phone number">
                  <input
                    className="input"
                    type="tel"
                    placeholder="Enter phone number"
                    value={form.phone || ''}
                    onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  />
                </Field>

                <Field label="Joining date">
                  <input
                    className="input"
                    type="date"
                    value={form.joiningDate || ''}
                    onChange={(event) => setForm({ ...form, joiningDate: event.target.value })}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <SectionHeader
                icon="briefcase-business"
                title="Work assignment"
                subtitle="Set department, designation and reporting manager"
              />

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label="Department">{sel('department', lk.departments)}</Field>
                <Field label="Designation">{sel('designation', lk.designations)}</Field>
                <Field label="Add to team" hint="Additional team membership can be managed from Teams.">
                  {sel('team', lk.teams)}
                </Field>
                <Field label="Reporting manager">
                  {sel('reportingManager', lk.people.filter((person) => person._id !== form._id))}
                </Field>
              </div>
            </div>

            {!form._id && (can('roles.manage') || can('teams.manage')) && (
              <div className="border-t border-slate-100 pt-5">
                <InfoPanel icon="shield-check" title="Account permissions" tint="violet">
                  System roles control application access. They are separate from job designations.
                </InfoPanel>

                <div className="mt-4">
                  <Field label="System role" hint="Choose the access level for this employee.">
                    <select
                      className="input"
                      value={form.role}
                      onChange={(event) => setForm({ ...form, role: event.target.value })}
                    >
                      {assignableRoles(user).map((role) => (
                        <option key={role} value={role}>{roleLabel(role)}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
            )}

            {form._id && (
              <div className="border-t border-slate-100 pt-5">
                <SectionHeader
                  icon="activity"
                  title="Employment status"
                  subtitle="Update the current employment state"
                />

                <div className="mt-4">
                  <Field label="Status">
                    <select
                      className="input"
                      value={form.status}
                      onChange={(event) => setForm({ ...form, status: event.target.value })}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="resigned">Resigned</option>
                    </select>
                  </Field>
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setForm(null)}
                disabled={saving}
              >
                Cancel
              </button>

              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <span className="spinner" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Icon name="check" size={16} />
                    {form._id ? 'Save changes' : 'Create employee'}
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* TEMPORARY PASSWORD */}
      {pw && (
        <Modal title="Temporary password" onClose={() => setPw(null)}>
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-center gap-2 font-bold text-amber-700">
              <Icon name="shield-alert" size={18} />
              Important security information
            </div>
            <p className="mt-1 text-sm leading-relaxed text-amber-700/80">
              Share these credentials securely. This password is shown only once.
              The employee must change it at first login.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 p-4 text-white shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Login credentials
              </div>
              <Icon name="lock-keyhole" size={17} className="text-emerald-400" />
            </div>

            <div className="mb-4">
              <div className="text-xs text-slate-400">Email address</div>
              <div className="mt-1 break-all font-mono text-sm">{pw.email}</div>
            </div>

            <div>
              <div className="text-xs text-slate-400">Temporary password</div>
              <div className="mt-1 break-all font-mono text-base font-bold text-emerald-300">
                {pw.password}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-primary mt-4 w-full"
            onClick={() => {
              navigator.clipboard?.writeText(`Email: ${pw.email}\nPassword: ${pw.password}`);
              toast('Credentials copied');
            }}
          >
            <Icon name="copy" size={16} />
            Copy credentials
          </button>
        </Modal>
      )}

      {/* ROLE EDIT */}
      {roleEdit && (
        <Modal
          title={`Role for ${roleEdit.name}`}
          onClose={() => !savingRole && setRoleEdit(null)}
        >
          <InfoPanel icon="shield-check" title="Update system role" tint="violet">
            Changing a role updates this employee's access permissions.
          </InfoPanel>

          <div className="mt-4">
            <Field label="Select role">
              <select
                className="input"
                value={roleEdit.role}
                onChange={(event) => setRoleEdit({ ...roleEdit, role: event.target.value })}
              >
                {[...new Set([roleEdit.role, ...assignableRoles(user)])].map((role) => (
                  <option key={role} value={role}>{roleLabel(role)}</option>
                ))}
              </select>
            </Field>
          </div>

          <p className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">
            <Icon name="info" size={15} className="shrink-0" />
            The employee will be signed out so that the new permissions take effect.
          </p>

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setRoleEdit(null)}
              disabled={savingRole}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={saveRole}
              disabled={savingRole}
            >
              {savingRole ? <span className="spinner" /> : <Icon name="check" size={15} />}
              {savingRole ? 'Saving...' : 'Save role'}
            </button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   MY TEAM
========================================================= */

export function MyTeam() {
  const [rows, setRows] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api.get('/employees/team')
      .then((response) => setRows(response.data))
      .catch((error) => {
        toast(errMsg(error), 'err');
        setRows([]);
      });
  }, [toast]);

  return (
    <Page
      title="My team"
      subtitle="View your team members, roles and reporting relationships."
    >
      <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
            <Icon name="users-round" size={23} />
          </div>
          <div>
            <h2 className="font-extrabold text-slate-800">Team directory</h2>
            <p className="mt-1 text-xs text-slate-500">
              Your team's people and reporting information.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stat label="Team members" value={rows?.length ?? '—'} icon="users" tint="indigo" />
        <Stat
          label="Team leads"
          value={rows ? rows.filter((row) => row.role === 'team_leader').length : '—'}
          icon="crown"
          tint="amber"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <SectionHeader
            icon="contact-round"
            title="Team members"
            subtitle={rows ? `${rows.length} members in your team` : 'Loading team members...'}
          />
        </div>

        {/* Mobile team cards */}
        <div className="grid gap-3 p-3 sm:p-4 xl:hidden">
          {rows === null ? (
            <Skeleton lines={4} />
          ) : rows.length ? (
            rows.map((row) => (
              <div key={row._id} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar icon="user-round" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-slate-800">{row.name}</div>
                    <div className="mt-1 text-xs text-slate-400">{row.employeeId || 'No employee ID'}</div>
                  </div>
                  <span className="rounded-lg border border-violet-100 bg-violet-50 px-2 py-1 text-[11px] font-bold text-violet-600">
                    {roleLabel(row.role)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-white p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Designation</div>
                    <div className="mt-1 truncate font-semibold text-slate-700">{row.designation?.name || '—'}</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Team</div>
                    <div className="mt-1 truncate font-semibold text-slate-700">{row.team?.name || '—'}</div>
                  </div>
                  <div className="col-span-2 rounded-xl bg-white p-2.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Manager</div>
                    <div className="mt-1 truncate font-semibold text-slate-700">{row.reportingManager?.name || '—'}</div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <EmptyState icon="users" title="No team members" hint="Your team members will appear here." />
          )}
        </div>

        {/* Desktop team table */}
        <div className="hidden xl:block">
          <Table
            rows={rows}
            columns={[
              { label: 'Employee ID', key: 'employeeId' },
              {
                label: 'Employee',
                render: (row) => (
                  <div className="flex items-center gap-3 py-1">
                    <Avatar icon="user-round" tint="indigo" />
                    <span className="font-bold text-slate-800">{row.name}</span>
                  </div>
                )
              },
              { label: 'Designation', key: 'designation.name' },
              { label: 'Team', key: 'team.name' },
              { label: 'Manager', key: 'reportingManager.name' }
            ]}
          />
        </div>
      </div>
    </Page>
  );
}

/* =========================================================
   EMPLOYEE ONBOARDING
========================================================= */

export function Onboarding() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    return api.get('/onboarding')
      .then((response) => setRows(response.data))
      .catch((error) => toast(errMsg(error), 'err'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (onboarding, item) => {
    try {
      await api.patch(`/onboarding/${onboarding._id}/items/${item._id}`);
      load();
    } catch (error) {
      toast(errMsg(error), 'err');
    }
  };

  const totalItems = rows.reduce(
    (sum, onboarding) => sum + onboarding.items.length,
    0
  );

  const completedItems = rows.reduce(
    (sum, onboarding) => sum + onboarding.items.filter((item) => item.done).length,
    0
  );

  const overallProgress = totalItems
    ? Math.round((completedItems / totalItems) * 100)
    : 0;

  return (
    <Page
      title="Employee onboarding"
      subtitle="Track onboarding activities and monitor employee readiness."
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Onboarding records" value={loading ? '—' : rows.length} icon="users" tint="indigo" />
        <Stat label="Completed activities" value={loading ? '—' : completedItems} icon="check-circle" tint="green" />
        <div className="col-span-2 xl:col-span-1">
          <Stat label="Overall progress" value={loading ? '—' : `${overallProgress}%`} icon="chart-no-axes-combined" tint="violet" />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-slate-800">Onboarding overview</h2>
            <p className="mt-1 text-xs text-slate-400">Combined completion across all employees</p>
          </div>
          <span className="text-2xl font-extrabold text-indigo-600">
            {loading ? '—' : `${overallProgress}%`}
          </span>
        </div>
        <div className="mt-4">
          <ProgressBar value={overallProgress} done={overallProgress === 100} />
        </div>
        <div className="mt-3 flex justify-between text-xs font-semibold text-slate-400">
          <span>{completedItems} completed</span>
          <span>{Math.max(totalItems - completedItems, 0)} remaining</span>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="card space-y-4"><Skeleton className="h-8 w-48" /><Skeleton lines={4} /></div>
          <div className="card space-y-4"><Skeleton className="h-8 w-48" /><Skeleton lines={4} /></div>
        </div>
      ) : rows.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {rows.map((onboarding) => {
            const total = onboarding.items.length;
            const done = onboarding.items.filter((item) => item.done).length;
            const percentage = total ? Math.round((done / total) * 100) : 0;

            return (
              <div key={onboarding._id} className="card card-hover overflow-hidden">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar icon="user-round" size="large" />
                    <div className="min-w-0">
                      <div className="truncate font-extrabold text-slate-800">
                        {onboarding.user?.name || 'Employee'}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {onboarding.user?.employeeId || 'Onboarding record'}
                      </div>
                    </div>
                  </div>
                  <Badge value={onboarding.status} />
                </div>

                <div className="mt-5 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-400">Completion progress</div>
                      <div className="mt-1 text-3xl font-extrabold tracking-tight text-indigo-600">
                        {percentage}%
                      </div>
                    </div>
                    <div className="text-right text-xs font-semibold text-slate-500">
                      {done} of {total} completed
                    </div>
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={percentage} done={percentage === 100} />
                  </div>
                </div>

                <div className="mt-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-700">Checklist</h3>
                    <span className="text-xs font-semibold text-slate-400">{total} tasks</span>
                  </div>

                  <div className="space-y-2">
                    {onboarding.items.map((item) => (
                      <label
                        key={item._id}
                        className={`
                          flex cursor-pointer items-center gap-3 rounded-xl
                          border p-3 transition-all
                          ${item.done
                            ? 'border-emerald-100 bg-emerald-50/50'
                            : 'border-slate-100 bg-white hover:border-indigo-100 hover:bg-indigo-50/40'}
                        `}
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => toggle(onboarding, item)}
                          className="h-4 w-4 shrink-0 accent-indigo-600"
                        />
                        <span className={`min-w-0 flex-1 text-sm font-semibold ${item.done ? 'text-slate-400 line-through' : 'text-slate-700'
                          }`}>
                          {item.title}
                        </span>
                        <Icon
                          name={item.done ? 'check-circle' : 'circle'}
                          size={17}
                          className={`shrink-0 ${item.done ? 'text-emerald-500' : 'text-slate-300'}`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <EmptyState icon="clipboard-check" title="No onboarding records" hint="New employee onboarding checklists will appear here." />
        </div>
      )}
    </Page>
  );
}

/* =========================================================
   ROLES & PERMISSIONS
========================================================= */

export function Roles() {
  const [d, setD] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api.get('/roles')
      .then((response) => setD(response.data))
      .catch((error) => toast(errMsg(error), 'err'));
  }, [toast]);

  if (!d) {
    return (
      <Page title="Roles & permissions">
        <div className="card space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton lines={5} />
        </div>
      </Page>
    );
  }

  return (
    <Page
      title="Roles & permissions"
      subtitle="Understand how access is distributed across your organization."
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stat label="System roles" value={d.roles.length} icon="shield-check" tint="indigo" />
        <Stat label="Available permissions" value={d.allPermissions.length} icon="lock-keyhole" tint="violet" />
      </div>

      <InfoPanel icon="info" title="How roles work">
        Designations (job titles) are separate from system roles. Assign roles
        from the Employees page. A designation like "Team Leader" does not
        automatically grant payroll, billing or settings access.
      </InfoPanel>

      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-3">
            <Avatar icon="shield-check" />
            <div>
              <h2 className="font-extrabold text-slate-800">Permission matrix</h2>
              <p className="mt-1 text-xs text-slate-400">Role-wise access to system capabilities.</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-emerald-600">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50">
              <Icon name="check" size={15} />
            </span>
            Access granted
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-center text-sm">
            <thead>
              <tr className="bg-slate-50/90">
                <th className="sticky left-0 z-20 border-r border-slate-100 bg-slate-50 px-4 py-4 text-left font-extrabold text-slate-600">
                  Permission
                </th>
                {d.roles.map((role) => (
                  <th key={role} className="whitespace-nowrap px-4 py-4 font-extrabold text-indigo-600">
                    {roleLabel(role)}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {d.allPermissions.map((permission, index) => (
                <tr
                  key={permission}
                  className={`border-t border-slate-100 transition-colors hover:bg-indigo-50/30 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/30'
                    }`}
                >
                  <td className={`sticky left-0 z-10 border-r border-slate-100 px-4 py-3 text-left font-semibold text-slate-700 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                    }`}>
                    <span className="inline-flex items-center gap-2">
                      <Icon name="lock-keyhole" size={13} className="text-slate-300" />
                      {permission}
                    </span>
                  </td>

                  {d.roles.map((role) => {
                    const allowed = d.rolePermissions[role].includes(permission);

                    return (
                      <td key={role} className="px-4 py-3">
                        {allowed ? (
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-600">
                            <Icon name="check" size={15} />
                          </span>
                        ) : (
                          <span className="text-slate-200">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs font-semibold text-slate-400">
          <span className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
              <Icon name="check" size={12} />
            </span>
            Permission granted
          </span>
          <span className="flex items-center gap-2">
            <span className="text-slate-300">—</span>
            No access
          </span>
        </div>
      </div>
    </Page>
  );
}

/* =========================================================
   ORGANIZATION TREE NODE
========================================================= */

function Node({ n, depth = 0 }) {
  const [open, setOpen] = useState(depth < 2);
  const hasChildren = (n.children || []).length > 0;

  return (
    <div className={`${depth > 0 ? 'ml-3 border-l-2 border-indigo-100 pl-3 sm:ml-7 sm:pl-5' : ''}`}>
      <div className="my-2 flex min-w-0 items-center gap-2">
        {hasChildren ? (
          <button
            type="button"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white text-slate-400 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Collapse team' : 'Expand team'}
          >
            <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
          </button>
        ) : (
          <span className="h-8 w-8 shrink-0" />
        )}

        <div className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md sm:p-4">
          <Avatar icon={depth === 0 ? 'building-2' : 'user-round'} tint={depth === 0 ? 'indigo' : 'blue'} />

          <div className="min-w-0 flex-1">
            <div className="truncate font-extrabold text-slate-800">{n.name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              {n.designation && <span>{n.designation}</span>}
              {n.department && (
                <>
                  {n.designation && <span>·</span>}
                  <span>{n.department}</span>
                </>
              )}
            </div>
          </div>

          {hasChildren && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-indigo-600">
              <Icon name="users" size={12} />
              {n.children.length}
            </span>
          )}
        </div>
      </div>

      {open && hasChildren && (
        <div>
          {n.children.map((child) => (
            <Node key={child.id} n={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   ORGANIZATION CHART
========================================================= */

export function OrgChart() {
  const [tree, setTree] = useState(null);
  const toast = useToast();

  const load = useCallback(() => {
    setTree(null);

    api.get('/employees/org-tree')
      .then((response) => setTree(response.data))
      .catch((error) => {
        toast(errMsg(error), 'err');
        setTree([]);
      });
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const countNodes = (nodes) => (nodes || []).reduce(
    (total, node) => total + 1 + countNodes(node.children || []),
    0
  );

  const total = tree ? countNodes(tree) : 0;

  return (
    <Page
      title="Organization hierarchy"
      subtitle="Explore your company's reporting structure and team relationships."
      actions={
        tree !== null ? (
          <button type="button" className="btn-ghost w-full justify-center sm:w-auto" onClick={load}>
            <Icon name="refresh-cw" size={15} />
            Refresh view
          </button>
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stat label="Organization members" value={tree ? total : '—'} icon="users" tint="indigo" />
        <Stat label="Top-level reporting units" value={tree?.length ?? '—'} icon="network" tint="violet" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
              <Icon name="network" size={21} />
            </div>
            <div>
              <h2 className="font-extrabold text-slate-800">Reporting structure</h2>
              <p className="mt-1 text-xs text-slate-400">
                Expand or collapse nodes to explore the hierarchy.
              </p>
            </div>
          </div>

          {tree?.length > 0 && (
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {total} members
            </span>
          )}
        </div>

        <div className="p-3 sm:p-5">
          {tree === null ? (
            <div className="space-y-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="ml-8 h-14 w-[90%]" />
              <Skeleton className="ml-14 h-14 w-[80%]" />
              <Skeleton className="ml-8 h-14 w-[90%]" />
            </div>
          ) : tree.length ? (
            <div className="min-w-0 overflow-x-auto py-2">
              {tree.map((node) => <Node key={node.id} n={node} />)}
            </div>
          ) : (
            <EmptyState
              icon="network"
              title="No organization hierarchy"
              hint="Assign reporting managers to employees to build your organization chart."
            />
          )}
        </div>
      </div>
    </Page>
  );
}
