import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

import api, { errMsg } from '../api';
import { useAuth } from '../auth.jsx';
import { usePlatform } from '../platform.jsx';

import {
  Page,
  Stat,
  Table,
  Badge,
  Modal,
  Field,
  Spinner,
  useToast,
  useConfirm,
  fmtDate,
  fmtDateTime,
  money,
  rupee,
  toInputDate,
} from '../components/ui.jsx';

import Icon from '../components/Icon.jsx';
import { roleLabel } from '../lib/policy.js';

/* =========================================================
   Shared Premium UI
========================================================= */

function SectionTitle({ icon, title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20">
          <Icon name={icon} size={19} />
        </div>

        <div>
          <h3 className="font-bold tracking-tight text-slate-800">
            {title}
          </h3>

          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

function GlassCard({ children, className = '' }) {
  return (
    <div
      className={`card rounded-3xl border border-white/70 bg-white/75 shadow-[0_8px_32px_rgba(31,41,90,0.06)] backdrop-blur-xl transition-all duration-300 ${className}`}
    >
      {children}
    </div>
  );
}

function InfoRow({ label, value, icon }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100/80 py-3 last:border-0">
      <div className="flex min-w-0 items-center gap-2 text-sm text-slate-500">
        {icon && <Icon name={icon} size={15} />}
        <span>{label}</span>
      </div>

      <span className="max-w-[60%] truncate text-right text-sm font-semibold text-slate-800">
        {value || '—'}
      </span>
    </div>
  );
}

function EmptyMessage({
  icon = 'inbox',
  title,
  subtitle,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500">
        <Icon name={icon} size={22} />
      </div>

      <p className="text-sm font-semibold text-slate-700">
        {title}
      </p>

      {subtitle && (
        <p className="mt-1 text-xs text-slate-400">
          {subtitle}
        </p>
      )}
    </div>
  );
}

function PageHero({
  icon,
  title,
  description,
  children,
}) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 p-5 text-white shadow-xl shadow-indigo-900/10 sm:p-7">
      <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-violet-300/20 blur-3xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-inner backdrop-blur-md">
            <Icon name={icon} size={26} />
          </div>

          <div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              {title}
            </h2>

            <p className="mt-1 max-w-xl text-sm text-indigo-100">
              {description}
            </p>
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}

/* =========================================================
   Profile
========================================================= */

export function Profile() {
  const { user, reload, logout } = useAuth();
  const toast = useToast();

  const [f, setF] = useState({
    phone: user.phone || '',
    address: user.address || '',
    gender: user.gender || '',
    dob: toInputDate(user.dob),
    emergencyContact: user.emergencyContact || {},
  });

  const [pw, setPw] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [passwordLoading, setPasswordLoading] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [sessions, setSessions] = useState([]);

  const loadS = () =>
    api
      .get('/auth/sessions')
      .then((r) => setSessions(r.data))
      .catch((e) => toast(errMsg(e), 'err'));

  useEffect(() => {
    loadS();
  }, []);

  const save = async (e) => {
    e.preventDefault();

    try {
      await api.put('/employees/me', f);
      toast('Profile updated');
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const change = async (e) => {
    e.preventDefault();

    if (passwordLoading) return;

    if (pw.newPassword !== pw.confirmPassword) {
      return toast(
        'New password and confirm password do not match',
        'err'
      );
    }

    if (pw.newPassword.length < 8) {
      return toast(
        'Password must be at least 8 characters',
        'err'
      );
    }

    setPasswordLoading(true);

    try {
      await api.post('/auth/change-password', {
        currentPassword: pw.currentPassword,
        newPassword: pw.newPassword,
      });

      toast('Password changed — please sign in again');
      await logout();
      window.location.href = '/login';
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setPasswordLoading(false);
    }
  };

  const ec = (k) => (e) =>
    setF((v) => ({
      ...v,
      emergencyContact: {
        ...v.emergencyContact,
        [k]: e.target.value,
      },
    }));

  const teams =
    (user.teams || []).map((t) => t.name).join(', ') ||
    user.team?.name;

  const leaders = [
    ...new Set(
      (user.teams?.length ? user.teams : [user.team])
        .filter(Boolean)
        .map((t) => t.leader?.name)
        .filter(Boolean)
    ),
  ].join(', ');

  const passwordField = (
    label,
    key,
    visible,
    toggle,
    autoComplete,
    hint
  ) => (
    <Field label={label} hint={hint}>
      <div className="relative">
        <input
          className="input pr-12"
          type={visible ? 'text' : 'password'}
          required
          minLength={key === 'currentPassword' ? undefined : 8}
          autoComplete={autoComplete}
          value={pw[key]}
          onChange={(e) =>
            setPw({
              ...pw,
              [key]: e.target.value,
            })
          }
          disabled={passwordLoading}
          placeholder={label}
        />

        <button
          type="button"
          onClick={() => toggle((v) => !v)}
          disabled={passwordLoading}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
        >
          <Icon
            name={visible ? 'eye-off' : 'eye'}
            size={18}
          />
        </button>
      </div>
    </Field>
  );

  return (
    <Page
      title="My profile"
      subtitle="Manage your personal information and account security."
    >
      <PageHero
        icon="user-round"
        title="Your workspace identity"
        description="Keep your employee information and account details up to date."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-md">
          <div className="text-xs text-indigo-100">
            Account role
          </div>

          <div className="mt-1 font-bold">
            {roleLabel(user.role)}
          </div>
        </div>
      </PageHero>

      <div className="grid items-stretch gap-5 xl:grid-cols-2">

        {/* EMPLOYMENT DETAILS */}

        <GlassCard className="overflow-hidden p-0">
          <div className="bg-gradient-to-r from-indigo-50 to-violet-50 p-5">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-2xl font-bold text-white">
                {(user.name || 'U').charAt(0).toUpperCase()}
              </div>

              <div className="min-w-0">
                <h3 className="truncate text-xl font-bold text-slate-800">
                  {user.name}
                </h3>

                <p className="mt-1 truncate text-sm text-slate-500">
                  {user.email}
                </p>

                <span className="mt-2 inline-flex rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-indigo-600">
                  {roleLabel(user.role)}
                </span>
              </div>
            </div>
          </div>

          <div className="p-5">
            <SectionTitle
              icon="briefcase-business"
              title="Employment details"
              subtitle="Information managed by your organization"
            />

            <InfoRow label="Employee ID" value={user.employeeId} />
            <InfoRow label="Designation" value={user.designation?.name} />
            <InfoRow label="Department" value={user.department?.name} />
            <InfoRow label="Teams" value={teams} />
            <InfoRow label="Team Leader(s)" value={leaders} />

            <InfoRow
              label="Reporting manager"
              value={user.reportingManager?.name}
            />

            <InfoRow label="Joined" value={fmtDate(user.joiningDate)} />
          </div>
        </GlassCard>

        {/* PERSONAL INFORMATION */}

        <GlassCard className="p-5">
          <SectionTitle
            icon="user-pen"
            title="Personal information"
            subtitle="Update your contact and personal details"
          />

          <form onSubmit={save} className="space-y-4">
            <Field label="Phone">
              <input
                className="input"
                value={f.phone}
                onChange={(e) =>
                  setF({
                    ...f,
                    phone: e.target.value,
                  })
                }
                placeholder="Enter phone number"
              />
            </Field>

            <Field label="Address">
              <input
                className="input"
                value={f.address}
                onChange={(e) =>
                  setF({
                    ...f,
                    address: e.target.value,
                  })
                }
                placeholder="Enter your address"
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Date of birth">
                <input
                  className="input"
                  type="date"
                  value={f.dob}
                  onChange={(e) =>
                    setF({
                      ...f,
                      dob: e.target.value,
                    })
                  }
                />
              </Field>

              <Field label="Gender">
                <select
                  className="input"
                  value={f.gender}
                  onChange={(e) =>
                    setF({
                      ...f,
                      gender: e.target.value,
                    })
                  }
                >
                  <option value="">Select gender</option>
                  <option>male</option>
                  <option>female</option>
                  <option>other</option>
                </select>
              </Field>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
                <Icon name="shield-alert" size={17} />
                Emergency contact
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Contact name">
                  <input
                    className="input"
                    value={f.emergencyContact.name || ''}
                    onChange={ec('name')}
                    placeholder="Name"
                  />
                </Field>

                <Field label="Phone">
                  <input
                    className="input"
                    value={f.emergencyContact.phone || ''}
                    onChange={ec('phone')}
                    placeholder="Phone"
                  />
                </Field>

                <Field label="Relation">
                  <input
                    className="input"
                    value={f.emergencyContact.relation || ''}
                    onChange={ec('relation')}
                    placeholder="Relation"
                  />
                </Field>
              </div>
            </div>

            <button className="btn-primary w-full sm:w-auto">
              <Icon name="save" size={16} />
              Save changes
            </button>
          </form>
        </GlassCard>

        {/* CHANGE PASSWORD */}

        <GlassCard className="p-5">
          <SectionTitle
            icon="lock-keyhole"
            title="Change password"
            subtitle="Keep your account protected with a strong password"
          />

          <form onSubmit={change} className="space-y-4">
            {passwordField(
              'Current password',
              'currentPassword',
              showCurrentPassword,
              setShowCurrentPassword,
              'current-password'
            )}

            {passwordField(
              'New password',
              'newPassword',
              showNewPassword,
              setShowNewPassword,
              'new-password',
              'Minimum 8 characters, uppercase + lowercase + digit'
            )}

            {passwordField(
              'Confirm new password',
              'confirmPassword',
              showConfirmPassword,
              setShowConfirmPassword,
              'new-password',
              'Re-enter your new password'
            )}

            {pw.confirmPassword && (
              <p
                className={`text-xs font-medium ${
                  pw.newPassword === pw.confirmPassword
                    ? 'text-emerald-600'
                    : 'text-rose-600'
                }`}
              >
                {pw.newPassword === pw.confirmPassword
                  ? '✓ Passwords match'
                  : '✕ Passwords do not match'}
              </p>
            )}

            <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3 text-xs text-amber-800">
              <Icon
                name="info"
                size={14}
                className="mr-1 inline"
              />
              You will be signed out after changing your password.
            </div>

            <button
              type="submit"
              disabled={passwordLoading}
              className="btn-primary w-full justify-center sm:w-auto disabled:opacity-70"
            >
              {passwordLoading ? (
                'Updating password…'
              ) : (
                <>
                  <Icon name="key-round" size={16} />
                  Update password
                </>
              )}
            </button>
          </form>
        </GlassCard>

        {/* ACTIVE SESSIONS */}

        <GlassCard className="flex h-[520px] min-h-0 max-h-[520px] flex-col overflow-hidden p-5">
          <SectionTitle
            icon="monitor-smartphone"
            title="Active sessions"
            subtitle="Manage devices currently signed in to your account"
            action={
              <button
                className="btn-ghost text-xs text-rose-600"
                onClick={async () => {
                  try {
                    await api.post('/auth/logout-all');
                    await logout();
                    window.location.href = '/login';
                  } catch (e) {
                    toast(errMsg(e), 'err');
                  }
                }}
              >
                Sign out everywhere
              </button>
            }
          />

          {/* SCROLLABLE SESSION LIST */}

          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain space-y-2 pr-2 [scrollbar-color:#818cf8_#eef2ff] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-indigo-50 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-indigo-300 hover:[&::-webkit-scrollbar-thumb]:bg-indigo-500">

            {sessions.map((s) => (
              <div
                key={s._id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-indigo-100 hover:bg-indigo-50/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                    <Icon name="monitor" size={18} />
                  </div>

                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-700">
                      {s.userAgent}
                    </div>

                    <div className="mt-1 text-xs text-slate-400">
                      {s.ip}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                  onClick={async () => {
                    try {
                      await api.delete(`/auth/sessions/${s._id}`);
                      loadS();
                      toast('Session revoked');
                    } catch (e) {
                      toast(errMsg(e), 'err');
                    }
                  }}
                >
                  Revoke
                </button>
              </div>
            ))}

            {!sessions.length && (
              <EmptyMessage
                icon="monitor"
                title="No active sessions found"
              />
            )}
          </div>

          <div className="mt-3 shrink-0 border-t border-slate-100 pt-3 text-center text-[11px] text-slate-400">
            {sessions.length} active {sessions.length === 1 ? 'session' : 'sessions'}
            {' · '}Scroll to view all devices
          </div>
        </GlassCard>
      </div>
    </Page>
  );
}


/* =========================================================
   Announcements
========================================================= */

export function Announcements() {
  const { can } = useAuth();
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);
  const [depts, setDepts] = useState([]);

  const load = () =>
    api
      .get('/announcements')
      .then((r) => setRows(r.data))
      .catch((e) => toast(errMsg(e), 'err'));

  useEffect(() => {
    load();

    if (can('announcements.manage')) {
      api
        .get('/departments', { params: { limit: 200 } })
        .then((r) => setDepts(r.data.data))
        .catch((e) => toast(errMsg(e), 'err'));
    }
  }, []);

  const post = async (e) => {
    e.preventDefault();

    try {
      await api.post('/announcements', f);
      setF(null);
      load();
      toast('Announcement sent to employees');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Announcements"
      subtitle="Company updates, important notices and team communications."
      actions={
        can('announcements.manage') && (
          <button
            className="btn-primary"
            onClick={() =>
              setF({
                title: '',
                body: '',
                department: '',
                pinned: false,
              })
            }
          >
            <Icon name="plus" size={16} />
            New announcement
          </button>
        )
      }
    >
      <PageHero
        icon="megaphone"
        title="Company announcements"
        description="Stay informed about important updates and messages from your organization."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-center">
          <div className="text-2xl font-bold">
            {rows.length}
          </div>

          <div className="text-xs text-indigo-100">
            Announcements
          </div>
        </div>
      </PageHero>

      <div className="space-y-4">
        {rows.map((a) => (
          <GlassCard
            key={a._id}
            className="group p-5 transition hover:-translate-y-0.5 hover:shadow-xl"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600">
                  <Icon
                    name={a.pinned ? 'pin' : 'megaphone'}
                    size={19}
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-800">
                      {a.title}
                    </h3>

                    {a.pinned && (
                      <Badge value="pinned" label="Pinned" />
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span>{fmtDate(a.createdAt)}</span>
                    <span>By {a.createdBy?.name}</span>
                    {a.department && (
                      <span>{a.department.name}</span>
                    )}
                  </div>
                </div>
              </div>

              {can('announcements.manage') && (
                <button
                  className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete announcement"
                  onClick={async () => {
                    try {
                      await api.delete(`/announcements/${a._id}`);
                      load();
                    } catch (e) {
                      toast(errMsg(e), 'err');
                    }
                  }}
                >
                  <Icon name="trash-2" size={17} />
                </button>
              )}
            </div>

            <div className="mt-4 whitespace-pre-wrap rounded-2xl bg-slate-50/80 p-4 text-sm leading-7 text-slate-600 sm:ml-14">
              {a.body}
            </div>
          </GlassCard>
        ))}

        {!rows.length && (
          <EmptyMessage
            icon="megaphone"
            title="No announcements yet"
            subtitle="New company announcements will appear here."
          />
        )}
      </div>

      {f && (
        <Modal
          title="Create announcement"
          onClose={() => setF(null)}
        >
          <form onSubmit={post} className="space-y-4">
            <Field label="Announcement title">
              <input
                className="input"
                required
                value={f.title}
                onChange={(e) =>
                  setF({
                    ...f,
                    title: e.target.value,
                  })
                }
              />
            </Field>

            <Field label="Message">
              <textarea
                className="input"
                rows={5}
                value={f.body}
                onChange={(e) =>
                  setF({
                    ...f,
                    body: e.target.value,
                  })
                }
              />
            </Field>

            <Field label="Audience">
              <select
                className="input"
                value={f.department}
                onChange={(e) =>
                  setF({
                    ...f,
                    department: e.target.value,
                  })
                }
              >
                <option value="">Whole company</option>

                {depts.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm">
              <input
                type="checkbox"
                checked={f.pinned}
                onChange={(e) =>
                  setF({
                    ...f,
                    pinned: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-indigo-600"
              />

              <span>
                <b>Pin this announcement</b>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Keep this notice highlighted.
                </span>
              </span>
            </label>

            <button className="btn-primary w-full">
              <Icon name="send" size={16} />
              Publish announcement
            </button>
          </form>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   Notifications
========================================================= */

export function Notifications() {
  const { setUnread } = useAuth();
  const toast = useToast();
  const nav = useNavigate();

  const [rows, setRows] = useState([]);

  useEffect(() => {
    api
      .get('/notifications')
      .then((r) => setRows(r.data.data))
      .catch((e) => toast(errMsg(e), 'err'));
  }, []);

  const goBack = () => {
    // If there is no earlier page (e.g. opened in a new tab), go to Dashboard
    if (window.history.length > 1) nav(-1);
    else nav('/');
  };

  const readAll = async () => {
    try {
      await api.post('/notifications/read');
      setUnread(0);
      setRows((old) =>
        old.map((n) => ({
          ...n,
          read: true,
        }))
      );
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const unreadCount = rows.filter((n) => !n.read).length;

  return (
    <Page
      title="Notifications"
      subtitle="Stay updated on tasks, activities and important workspace events."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-ghost"
            onClick={goBack}
            aria-label="Go back"
          >
            <Icon name="arrow-left" size={16} />
            Back
          </button>

          <button
            type="button"
            className="btn-ghost"
            onClick={readAll}
          >
            <Icon name="check-check" size={16} />
            Mark all read
          </button>
        </div>
      }
    >
      <PageHero
        icon="bell"
        title="Your notifications"
        description="All your latest updates in one place."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-center">
          <div className="text-2xl font-bold">
            {unreadCount}
          </div>

          <div className="text-xs text-indigo-100">
            Unread
          </div>
        </div>
      </PageHero>

      <div className="space-y-3">
        {rows.map((n) => (
          <div
            key={n._id}
            className={`flex items-start gap-3 rounded-3xl border p-4 transition ${
              n.read
                ? 'border-white/70 bg-white/65 opacity-70'
                : 'border-indigo-100 bg-white/90 shadow-[0_6px_24px_rgba(79,70,229,0.08)]'
            }`}
          >
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                n.read
                  ? 'bg-slate-100 text-slate-400'
                  : 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white'
              }`}
            >
              <Icon name="bell" size={19} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-800">
                  {n.title}
                </h3>

                {!n.read && (
                  <span className="h-2 w-2 rounded-full bg-indigo-500" />
                )}
              </div>

              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {n.message}
              </p>

              <p className="mt-2 text-xs text-slate-400">
                {new Date(n.createdAt).toLocaleString()}
              </p>
            </div>

            {!n.read && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase text-indigo-600">
                New
              </span>
            )}
          </div>
        ))}

        {!rows.length && (
          <EmptyMessage
            icon="bell"
            title="You're all caught up"
            subtitle="You don't have any notifications right now."
          />
        )}
      </div>
    </Page>
  );
}

/* =========================================================
   Reports & Analytics
========================================================= */

export function Reports() {
  const [month, setMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );

  const [r, setR] = useState(null);
  const toast = useToast();

  useEffect(() => {
    setR(null);

    api
      .get('/reports/company', {
        params: { month },
      })
      .then((x) => setR(x.data))
      .catch((e) => toast(errMsg(e), 'err'));
  }, [month]);

  if (!r) {
    return (
      <Page title="Reports & analytics">
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading analytics..." />
        </div>
      </Page>
    );
  }

  const obj = (o) =>
    Object.entries(o || {})
      .map(([k, v]) => `${k.replace('_', ' ')}: ${v}`)
      .join(' · ') || '—';

  const reportItems = [
    ['Attendance (month)', obj(r.attendanceMonth), 'calendar-check'],
    ['Attendance today', obj(r.attendanceToday), 'clock'],
    ['Leave requests', obj(r.leaves), 'calendar-days'],
    ['Projects', obj(r.projects), 'folder-kanban'],
    ['Job openings', obj(r.recruitment?.jobs), 'briefcase-business'],
    ['Candidates', obj(r.recruitment?.candidates), 'users'],
    ['Resignations', obj(r.resignations), 'user-minus'],
    [
      'Payroll',
      (r.payroll || [])
        .map(
          (p) =>
            `${p.status}: ${p.count} slips, net ${money(p.net)}`
        )
        .join(' · ') || '—',
      'wallet',
    ],
  ];

  return (
    <Page
      title="Reports & analytics"
      subtitle="Understand your organization's performance through business insights."
      actions={
        <div className="flex items-center gap-2 rounded-2xl border border-white/70 bg-white/80 p-2 shadow-sm">
          <Icon
            name="calendar"
            size={17}
            className="text-indigo-500"
          />

          <input
            type="month"
            className="input w-36 border-0 bg-transparent p-1 shadow-none"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </div>
      }
    >
      <PageHero
        icon="chart-no-axes-combined"
        title="Business intelligence"
        description="A snapshot of workforce, attendance, recruitment and operational performance."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
          <div className="text-xs text-indigo-100">
            Reporting period
          </div>

          <div className="mt-1 font-bold">
            {month}
          </div>
        </div>
      </PageHero>

      <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2 sm:grid-cols-2">
        <Stat
          label="Total employees"
          icon="users"
          value={r.totalEmployees}
          sub={obj(r.employeesByStatus)}
        />

        <Stat
          label="New joiners"
          icon="user-plus"
          value={r.newJoiners}
        />

        <Stat
          label="On leave today"
          icon="calendar-clock"
          value={r.employeesOnLeaveToday}
        />

        <Stat
          label="Avg performance"
          icon="star"
          value={r.performance?.averageRating ?? '—'}
          sub={`${r.performance?.reviews || 0} reviews`}
        />
      </div>

      <div className="mb-6 grid gap-5 xl:grid-cols-2">
        <GlassCard className="p-5">
          <SectionTitle
            icon="building-2"
            title="Department-wise employees"
            subtitle="Employee distribution across departments"
          />

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={r.departmentWise || []}
                margin={{
                  top: 10,
                  right: 10,
                  left: -15,
                  bottom: 35,
                }}
              >
                <defs>
                  <linearGradient
                    id="departmentGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#818cf8" />
                    <stop offset="100%" stopColor="#4f46e5" />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  strokeDasharray="3 5"
                  vertical={false}
                  stroke="#e9eaf3"
                />

                <XAxis
                  dataKey="name"
                  tick={{
                    fontSize: 10,
                    fill: '#64748b',
                  }}
                  interval={0}
                  angle={-25}
                  height={60}
                  textAnchor="end"
                  axisLine={false}
                  tickLine={false}
                />

                <YAxis
                  allowDecimals={false}
                  tick={{
                    fontSize: 11,
                    fill: '#94a3b8',
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                <Tooltip
                  contentStyle={{
                    borderRadius: 14,
                    border: '1px solid #e0e7ff',
                  }}
                />

                <Bar
                  dataKey="count"
                  fill="url(#departmentGradient)"
                  radius={[7, 7, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <SectionTitle
            icon="list-checks"
            title="Tasks by status"
            subtitle="Current task distribution across the organization"
          />

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={Object.entries(r.tasks || {}).map(
                  ([name, value]) => ({
                    name: name.replace('_', ' '),
                    value,
                  })
                )}
                margin={{
                  top: 10,
                  right: 10,
                  left: -15,
                  bottom: 5,
                }}
              >
                <defs>
                  <linearGradient
                    id="taskGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  strokeDasharray="3 5"
                  vertical={false}
                  stroke="#e9eaf3"
                />

                <XAxis
                  dataKey="name"
                  tick={{
                    fontSize: 10,
                    fill: '#64748b',
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                <YAxis
                  allowDecimals={false}
                  tick={{
                    fontSize: 11,
                    fill: '#94a3b8',
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                <Tooltip
                  contentStyle={{
                    borderRadius: 14,
                    border: '1px solid #d1fae5',
                  }}
                />

                <Bar
                  dataKey="value"
                  fill="url(#taskGradient)"
                  radius={[7, 7, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      <SectionTitle
        icon="layout-dashboard"
        title="Detailed business overview"
        subtitle="Additional metrics for the selected reporting period"
      />

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
        {reportItems.map(([k, v, icon]) => (
          <GlassCard
            key={k}
            className="flex min-h-28 items-start gap-3 p-4"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600">
              <Icon name={icon} size={19} />
            </div>

            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {k}
              </div>

              <div className="mt-2 break-words text-sm font-semibold leading-relaxed text-slate-700">
                {v}
              </div>
            </div>
          </GlassCard>
        ))}
      </div>
    </Page>
  );
}

/* =========================================================
   Company logo upload (resized in the browser, stored as a small data URL)
========================================================= */

const readImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image')); };
    img.src = url;
  });

// Scale to fit 256x256 and keep it small so every page load stays fast.
async function makeLogo(file) {
  const img = await readImage(file);
  const scale = Math.min(1, 256 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);

  for (const [type, quality] of [['image/png'], ['image/webp', 0.9], ['image/webp', 0.75], ['image/jpeg', 0.7]]) {
    const out = canvas.toDataURL(type, quality);
    if (out.startsWith(`data:${type}`) && out.length <= 140000) return out;
  }
  throw new Error('Image is too detailed. Please use a simpler or smaller logo.');
}

function LogoField({ value, name, onChange }) {
  const toast = useToast();

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(file.type)) return toast('Choose a PNG, JPG or WebP image', 'err');
    if (file.size > 8 * 1048576) return toast('Image must be under 8 MB', 'err');

    try {
      onChange(await makeLogo(file));
    } catch (er) {
      toast(er.message, 'err');
    }
  };

  return (
    <div className="mb-5 flex flex-wrap items-center gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white bg-white shadow-md">
        {value ? (
          <img src={value} alt="Company logo" className="h-full w-full object-contain p-1.5" />
        ) : (
          <span className="text-3xl font-black text-indigo-500">
            {(name || 'C').trim().charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="font-bold text-slate-800">Company logo</div>
        <p className="mt-0.5 text-xs text-slate-500">
          Shown in the sidebar for everyone in your company. PNG, JPG or WebP; it is resized automatically.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <label className="btn-primary btn-sm cursor-pointer">
            <Icon name="upload" size={15} />
            {value ? 'Change logo' : 'Upload logo'}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={pick} />
          </label>

          {value && (
            <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => onChange('')}>
              Remove
            </button>
          )}
        </div>

        <p className="mt-2 text-[11px] text-slate-400">Click “Save company settings” below to apply.</p>
      </div>
    </div>
  );
}

/* =========================================================
   Company Settings
========================================================= */

export function CompanySettings() {
  const { reload } = useAuth();
  const toast = useToast();

  const [c, setC] = useState(null);

  useEffect(() => {
    api
      .get('/company')
      .then((r) => setC(r.data))
      .catch((e) => toast(errMsg(e), 'err'));
  }, []);

  if (!c) {
    return (
      <Page title="Company profile & policies">
        <div className="flex min-h-64 items-center justify-center">
          <Spinner />
        </div>
      </Page>
    );
  }

  const set = (k) => (e) =>
    setC({
      ...c,
      [k]: e.target.value,
    });

  const ss = (k, num) => (e) =>
    setC({
      ...c,
      settings: {
        ...c.settings,
        [k]: num ? +e.target.value : e.target.value,
      },
    });

  const save = async (e) => {
    e.preventDefault();

    try {
      await api.put('/company', c);
      toast('Saved');
      reload();
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  return (
    <Page
      title="Company profile & policies"
      subtitle="Configure your organization's information and attendance rules."
    >
      <PageHero
        icon="settings-2"
        title="Organization settings"
        description="Manage company details, attendance policies and workforce permissions."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
          <div className="text-xs text-indigo-100">
            Tenant code
          </div>

          <div className="mt-1 font-bold">
            {c.tenantCode}
          </div>
        </div>
      </PageHero>

      <form
        onSubmit={save}
        className="grid gap-5 xl:grid-cols-2"
      >
        <GlassCard className="p-5 sm:p-6">
          <SectionTitle
            icon="building-2"
            title="Company profile"
            subtitle="Your organization's public and contact information"
          />

          <LogoField
            value={c.logo}
            name={c.name}
            onChange={(logo) => setC({ ...c, logo })}
          />

          <div className="space-y-4">
            {[
              ['name', 'Company name'],
              ['email', 'Email'],
              ['phone', 'Phone'],
              ['address', 'Address'],
              ['website', 'Website'],
              ['industry', 'Industry'],
            ].map(([k, l]) => (
              <Field key={k} label={l}>
                <input
                  className="input"
                  value={c[k] || ''}
                  onChange={set(k)}
                />
              </Field>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="p-5 sm:p-6">
          <SectionTitle
            icon="calendar-clock"
            title="Attendance policy"
            subtitle="Define working hours and attendance calculation rules"
          />

          <div className="space-y-4">
            <Field label="Work start time">
              <input
                className="input"
                type="time"
                value={c.settings?.workStart || ''}
                onChange={ss('workStart')}
              />
            </Field>

            <Field label="Late after (minutes grace)">
              <input
                className="input"
                type="number"
                min="0"
                value={c.settings?.lateAfterMinutes ?? 0}
                onChange={ss('lateAfterMinutes', true)}
              />
            </Field>

            <Field label="Half-day if worked less than (minutes)">
              <input
                className="input"
                type="number"
                min="0"
                value={c.settings?.halfDayMinutes ?? 0}
                onChange={ss('halfDayMinutes', true)}
              />
            </Field>

            <Field label="Currency">
              <input
                className="input"
                value={c.settings?.currency || ''}
                onChange={ss('currency')}
              />
            </Field>
          </div>

          <div className="my-5 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-violet-50/80 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-indigo-600"
                checked={!!c.settings?.allowTeamLeaderPasswordReset}
                onChange={(e) =>
                  setC({
                    ...c,
                    settings: {
                      ...c.settings,
                      allowTeamLeaderPasswordReset: e.target.checked,
                    },
                  })
                }
              />

              <span>
                <b className="text-sm text-slate-800">
                  Allow Team Leaders to reset employee passwords
                </b>

                <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                  Team Leaders can reset only the passwords of employees in their own teams. Off by default.
                </span>
              </span>
            </label>
          </div>

          <div className="mb-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            <Icon
              name="info"
              size={14}
              className="mr-1 inline text-indigo-500"
            />
            Leave types and balances are managed under Leave policies via the API (/leave/types).
          </div>

          <button className="btn-primary w-full sm:w-auto">
            <Icon name="save" size={16} />
            Save company settings
          </button>
        </GlassCard>
      </form>
    </Page>
  );
}

/* =========================================================
   Payment Details Shared by Subscription and Request Modal
========================================================= */

function PayDetails({
  d,
  instructions,
  compact = false,
}) {
  const toast = useToast();
  const { supportEmail } = usePlatform();

  d = d || {};

  const rows = [
    ['UPI ID', d.upiId],
    ['Account name', d.accountName],
    ['Bank', d.bankName],
    ['Account number', d.accountNumber],
    ['IFSC', d.ifsc],
  ].filter(([, value]) => value);

  const copy = async (value) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }

      await navigator.clipboard.writeText(String(value));
      toast('Copied to clipboard');
    } catch {
      toast(
        'Unable to copy. Please select and copy manually.',
        'err'
      );
    }
  };

  if (!rows.length && !d.qr && !instructions) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900">
        Payment details have not been added by the platform team yet.
        Please contact support
        {supportEmail ? (
          <>
            {' '}
            at{' '}
            <a
              className="font-semibold underline"
              href={`mailto:${supportEmail}`}
            >
              {supportEmail}
            </a>
          </>
        ) : (
          ''
        )}
        {' '}to get the bank or UPI details.
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-indigo-100 bg-indigo-50/80 p-4 text-sm ${
        compact ? 'mb-4' : 'mb-6'
      }`}
    >
      <div className="mb-2 flex items-center gap-2 font-bold text-indigo-950">
        <Icon name="wallet" size={17} />
        Payment instructions
      </div>

      <div className="flex flex-wrap items-start gap-4">
        {d.qr && (
          <div className="text-center">
            <img
              src={d.qr}
              alt="Payment QR code"
              className="h-40 w-40 rounded-xl border border-white bg-white object-contain p-1"
            />

            <div className="mt-1 text-xs text-slate-500">
              Scan to pay
            </div>
          </div>
        )}

        {!!rows.length && (
          <dl className="min-w-0 flex-1 space-y-2">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100/80 pb-2 last:border-0"
              >
                <dt className="text-slate-500">
                  {label}
                </dt>

                <dd className="flex min-w-0 items-center gap-2 font-semibold text-slate-800">
                  <span className="break-all">
                    {value}
                  </span>

                  <button
                    type="button"
                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-white"
                    onClick={() => copy(value)}
                  >
                    Copy
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {instructions && (
        <p className="mt-3 whitespace-pre-wrap leading-relaxed text-slate-700">
          {instructions}
        </p>
      )}

      <p className="mt-3 text-xs text-slate-500">
        After paying, select a paid plan, enter the transaction ID and upload your payment proof.
      </p>
    </div>
  );
}

/* =========================================================
   Subscription
========================================================= */

export function Subscription() {
  const toast = useToast();
  const confirm = useConfirm();
  const { reload } = useAuth();

  const [cur, setCur] = useState(null);
  const [plans, setPlans] = useState([]);
  const [inv, setInv] = useState(null);
  const [req, setReq] = useState(null);
  const [term, setTerm] = useState(null);

  const load = () => {
    api
      .get('/subscription')
      .then((r) => setCur(r.data))
      .catch((e) => toast(errMsg(e), 'err'));

    api
      .get('/subscription/plans')
      .then((r) => setPlans(r.data))
      .catch((e) => toast(errMsg(e), 'err'));

    api
      .get('/subscription/invoices')
      .then((r) => setInv(r.data))
      .catch(() => setInv([]));
  };

  useEffect(() => {
    load();
  }, []);

  if (!cur) {
    return (
      <Page title="Subscription">
        <div className="flex min-h-64 items-center justify-center">
          <Spinner label="Loading subscription..." />
        </div>
      </Page>
    );
  }

  const pending = cur.pendingRequest;

  // Plans are grouped by billing term (Monthly, Quarterly, ...) so the page shows a handful of cards at a time.
  const TERM_NAMES = { 30: 'Monthly', 90: 'Quarterly', 183: 'Half-Yearly', 365: 'Yearly', 1095: '3 Years' };
  const termLabel = (d) => TERM_NAMES[d] || `${d} days`;
  const paidPlans = plans.filter((p) => p.price > 0);
  const terms = [...new Set(paidPlans.map((p) => p.durationDays))].sort((a, b) => a - b);
  const freePlans = plans.filter((p) => p.price <= 0);
  const curPaid = cur.plan?.price > 0 ? cur.plan.durationDays : null;
  const tabs = [...(freePlans.length ? ['free'] : []), ...terms];            // Free trial is its own tab
  const curTab = cur.plan && cur.plan.price <= 0 ? 'free' : curPaid;
  const activeTerm = tabs.includes(term) ? term : tabs.includes(curTab) ? curTab : (terms[0] ?? tabs[0]);
  const visiblePlans =
    activeTerm === 'free'
      ? freePlans
      : paidPlans
          .filter((p) => p.durationDays === activeTerm)
          .sort((a, b) => a.price - b.price);

  const rejected =
    !pending && cur.lastRequest?.status === 'rejected'
      ? cur.lastRequest
      : null;

  const choose = async (p) => {
    if (p.price > 0) {
      return setReq(p);
    }

    if (
      !(await confirm({
        title: `Switch to ${p.name}?`,
        message: 'This free plan takes effect immediately.',
        confirmText: 'Switch plan',
      }))
    ) {
      return;
    }

    try {
      await api.post('/subscription/change', {
        planId: p._id,
      });

      toast('Plan updated');
      load();
      reload();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const cancel = async () => {
    if (
      !(await confirm({
        title: 'Cancel this request?',
        message: 'Your plan stays unchanged.',
        danger: true,
        confirmText: 'Cancel request',
      }))
    ) {
      return;
    }

    try {
      await api.delete(
        `/subscription/requests/${pending._id}`
      );

      toast('Request cancelled');
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Subscription"
      subtitle="Manage your plan, usage and payment history."
    >
      <PageHero
        icon="credit-card"
        title="Plans & subscription"
        description="Choose the right plan for your growing organization."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
          <div className="text-xs text-indigo-100">
            Current plan
          </div>

          <div className="mt-1 font-bold">
            {cur.plan?.name}
          </div>
        </div>
      </PageHero>

      {pending && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
            <Icon name="clock" size={22} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="font-bold text-amber-900">
              Pending approval · {pending.planName}
            </div>

            <div className="mt-1 text-xs text-amber-800">
              Request {pending.requestNo} · txn {pending.transactionId} · submitted {fmtDateTime(pending.createdAt)}. Your plan has not changed yet.
            </div>
          </div>

          <button
            className="btn-ghost btn-sm"
            onClick={cancel}
          >
            Cancel request
          </button>
        </div>
      )}

      {rejected && (
        <div className="mb-5 rounded-3xl border border-rose-200 bg-gradient-to-r from-rose-50 to-orange-50 p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <Icon name="alert-triangle" size={21} />
            </div>

            <div>
              <div className="font-bold text-rose-900">
                Payment request rejected · {rejected.planName}
              </div>

              <div className="mt-1 text-sm text-rose-800">
                Reason: {rejected.rejectionReason || 'No reason given'}
              </div>

              <div className="mt-1 text-xs text-rose-600">
                Your subscription was not activated. You can submit a new request.
              </div>
            </div>
          </div>
        </div>
      )}

      {cur.suspended && cur.suspendedReason === 'subscription_expired' && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">
          Your subscription expired, so this workspace is suspended and employees cannot sign in.
          Request a paid plan below. It is reactivated as soon as the Super Admin approves your payment.
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Stat
          label="Current plan"
          icon="award"
          value={cur.plan?.name}
          sub={
            cur.suspended
              ? 'SUSPENDED'
              : cur.expired
              ? 'EXPIRED'
              : cur.daysLeft > 3000
                ? 'No expiry'
                : `${cur.daysLeft} days left`
          }
        />

        <Stat
          label="Employees"
          icon="users"
          value={`${cur.usage?.employees ?? 0} / ${cur.usage?.maxEmployees ?? 0}`}
        />

        <Stat
          label="Expires"
          icon="calendar"
          value={
            cur.daysLeft > 3000 || cur.daysLeft == null
              ? '—'
              : fmtDate(cur.expiresAt)
          }
        />
      </div>

      <PayDetails
        d={cur.paymentDetails}
        instructions={cur.paymentInstructions}
      />

      <SectionTitle
        icon="layers"
        title="Available plans"
        subtitle="Compare plans and choose the features your company needs"
      />

      {tabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Billing term"
          className="mb-5 flex flex-wrap gap-2"
        >
          {tabs.map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={d === activeTerm}
              onClick={() => setTerm(d)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                d === activeTerm
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25'
                  : 'border border-slate-200 bg-white/70 text-slate-600 hover:border-indigo-200 hover:text-indigo-600'
              }`}
            >
              {d === 'free' ? 'Free trial' : termLabel(d)}
              {d === curTab && (
                <span className="ml-2 text-[10px] uppercase opacity-80">current</span>
              )}
            </button>
          ))}
        </div>
      )}

      {!visiblePlans.length && (
        <EmptyMessage
          icon="package"
          title="No plans available"
          subtitle="Plans will appear here once the platform team adds them."
        />
      )}

      <div className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {visiblePlans.map((p) => {
          const isCur = p._id === cur.plan?._id;

          return (
            <GlassCard
              key={p._id}
              className={`relative flex flex-col overflow-hidden p-5 transition hover:-translate-y-1 hover:shadow-xl ${
                isCur
                  ? 'border-indigo-300 ring-2 ring-indigo-500/30'
                  : ''
              }`}
            >
              {isCur && (
                <div className="absolute right-0 top-0 rounded-bl-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-white">
                  Current plan
                </div>
              )}

              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-100 to-violet-100 text-indigo-600">
                <Icon name="package" size={22} />
              </div>

              <h3 className="text-xl font-bold text-slate-800">
                {p.name}
              </h3>

              <div className="mt-3 text-3xl font-extrabold text-slate-900">
                {rupee(p.price || 0)}

                <span className="ml-1 text-xs font-medium text-slate-400">
                  {p.price
                    ? `/ ${termLabel(p.durationDays).toLowerCase()}`
                    : `Free trial · ${p.durationDays || 3} days`}
                </span>
              </div>

              <div className="my-4 rounded-2xl bg-slate-50 p-3 text-sm font-semibold text-slate-700">
                <Icon
                  name="users"
                  size={16}
                  className="mr-2 inline text-indigo-500"
                />
                Up to {p.maxEmployees} employees
              </div>

              <div className="mb-5 flex-1">
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Included modules
                </div>

                <div className="flex flex-wrap gap-2">
                  {(p.modules || []).map((m) => (
                    <span
                      key={m}
                      className="rounded-full border border-indigo-100 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium capitalize text-indigo-700"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <button
                className={`mt-auto w-full ${
                  isCur && !cur.expired
                    ? 'btn-ghost'
                    : 'btn-primary'
                }`}
                disabled={
                  (isCur && !cur.expired) ||
                  (p.price <= 0 && !isCur) ||
                  (!!pending && p.price > 0)
                }
                onClick={() => choose(p)}
              >
                {isCur
                  ? cur.expired
                    ? 'Renew plan'
                    : 'Current plan'
                  : p.price
                    ? 'Request this plan'
                    : 'Trial only'}
              </button>
            </GlassCard>
          );
        })}
      </div>

      <SectionTitle
        icon="receipt"
        title="Payment history"
        subtitle="Review your previous subscription requests and transactions"
      />

      <GlassCard className="overflow-hidden p-2 sm:p-4">
        <Table
          rows={inv}
          columns={[
            {
              label: 'Request',
              render: (r) => r.requestNo || r.invoiceNo,
            },
            {
              label: 'Plan',
              key: 'planName',
            },
            {
              label: 'Amount',
              render: (r) => rupee(r.amount),
            },
            {
              label: 'Txn ID',
              key: 'transactionId',
            },
            {
              label: 'Period',
              render: (r) =>
                r.periodStart
                  ? `${fmtDate(r.periodStart)} – ${fmtDate(r.periodEnd)}`
                  : '—',
            },
            {
              label: 'Status',
              render: (r) => (
                <Badge
                  value={
                    r.status === 'paid'
                      ? 'approved'
                      : r.status
                  }
                />
              ),
            },
            {
              label: 'Note',
              render: (r) => r.rejectionReason || '',
            },
          ]}
        />
      </GlassCard>

      {req && (
        <RequestModal
          plan={req}
          instructions={cur.paymentInstructions}
          details={cur.paymentDetails}
          onClose={() => setReq(null)}
          onDone={() => {
            setReq(null);
            load();
          }}
        />
      )}
    </Page>
  );
}

/* =========================================================
   Request Modal
========================================================= */

function RequestModal({
  plan,
  instructions,
  details,
  onClose,
  onDone,
}) {
  const toast = useToast();

  const [f, setF] = useState({
    transactionId: '',
    method: 'bank_transfer',
    notes: '',
  });

  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const pick = (e) => {
    const x = e.target.files?.[0];

    if (x && x.size > 5 * 1048576) {
      toast('File must be under 5 MB', 'err');
      e.target.value = '';
      return;
    }

    setFile(x || null);
  };

  const submit = async (e) => {
    e.preventDefault();

    if (!file) {
      return toast('Upload your payment proof', 'err');
    }

    setBusy(true);

    try {
      const fd = new FormData();

      fd.append('planId', plan._id);

      Object.entries(f).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });

      fd.append('proof', file);

      await api.post('/subscription/request', fd);

      toast('Request submitted for approval');
      onDone();
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Request ${plan.name} plan`}
      onClose={onClose}
    >
      <div className="mb-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 p-4 text-white">
        <div className="text-xs text-indigo-100">
          Amount to pay
        </div>

        <div className="mt-1 text-3xl font-extrabold">
          {rupee(plan.price)}
        </div>

        <div className="mt-2 text-xs text-indigo-100">
          {plan.durationDays} days subscription
        </div>
      </div>

      <PayDetails
        d={details}
        instructions={instructions}
        compact
      />

      <form onSubmit={submit} className="space-y-4">
        <Field label="Transaction / reference ID">
          <input
            className="input"
            required
            minLength={4}
            maxLength={64}
            value={f.transactionId}
            onChange={(e) =>
              setF({
                ...f,
                transactionId: e.target.value,
              })
            }
            placeholder="Enter transaction reference"
          />
        </Field>

        <Field label="Payment method">
          <select
            className="input"
            value={f.method}
            onChange={(e) =>
              setF({
                ...f,
                method: e.target.value,
              })
            }
          >
            <option value="bank_transfer">Bank transfer</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </select>
        </Field>

        <Field
          label="Payment proof"
          hint="Screenshot or receipt: PNG, JPG or PDF, max 5 MB"
        >
          <input
            type="file"
            required
            accept=".png,.jpg,.jpeg,.pdf"
            onChange={pick}
            className="block w-full rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
          />

          {file && (
            <div className="mt-2 flex items-center gap-2 text-xs text-emerald-600">
              <Icon name="file-check" size={15} />
              {file.name}
            </div>
          )}
        </Field>

        <Field label="Notes (optional)">
          <textarea
            className="input"
            rows={3}
            maxLength={500}
            value={f.notes}
            onChange={(e) =>
              setF({
                ...f,
                notes: e.target.value,
              })
            }
            placeholder="Add any additional payment details..."
          />
        </Field>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-3 text-xs text-amber-800">
          <Icon
            name="shield-check"
            size={15}
            className="mr-1 inline"
          />
          Submitting creates a pending request. Your plan is activated only after the Super Admin verifies the payment.
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            className="btn-primary"
            disabled={busy}
          >
            {busy ? 'Submitting...' : 'Submit request'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* =========================================================
   Support
========================================================= */

export function Support() {
  const { supportEmail } = usePlatform();
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [f, setF] = useState(null);
  const [sel, setSel] = useState(null);
  const [text, setText] = useState('');

  const load = () =>
    api
      .get('/tickets')
      .then((r) => setRows(r.data))
      .catch((e) => toast(errMsg(e), 'err'));

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();

    try {
      await api.post('/tickets', f);
      setF(null);
      load();
      toast('Ticket created');
    } catch (er) {
      toast(errMsg(er), 'err');
    }
  };

  const reply = async () => {
    if (!text.trim()) return;

    try {
      const { data } = await api.post(
        `/tickets/${sel._id}/reply`,
        { text }
      );

      setSel(data);
      setText('');
      load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <Page
      title="Support"
      subtitle={
        supportEmail ? (
          <>
            You can also email{' '}
            <a
              className="font-medium text-indigo-600 hover:underline"
              href={`mailto:${supportEmail}`}
            >
              {supportEmail}
            </a>
          </>
        ) : (
          'Get help with your workspace and track your support requests.'
        )
      }
      actions={
        <button
          className="btn-primary"
          onClick={() =>
            setF({
              subject: '',
              description: '',
              priority: 'medium',
            })
          }
        >
          <Icon name="plus" size={16} />
          New ticket
        </button>
      }
    >
      <PageHero
        icon="headset"
        title="How can we help?"
        description="Create a support ticket and our team will help you resolve your issue."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-center">
          <div className="text-2xl font-bold">
            {rows.length}
          </div>

          <div className="text-xs text-indigo-100">
            Your tickets
          </div>
        </div>
      </PageHero>

      <SectionTitle
        icon="ticket"
        title="Your support tickets"
        subtitle="Click a ticket to view its conversation"
      />

      <GlassCard className="overflow-hidden p-2 sm:p-4">
        <Table
          rows={rows}
          onRowClick={setSel}
          columns={[
            {
              label: 'Subject',
              key: 'subject',
            },
            {
              label: 'Priority',
              render: (r) => <Badge value={r.priority} />,
            },
            {
              label: 'Status',
              render: (r) => <Badge value={r.status} />,
            },
            {
              label: 'Replies',
              render: (r) => r.replies?.length || 0,
            },
            {
              label: 'Created',
              render: (r) => fmtDate(r.createdAt),
            },
          ]}
        />
      </GlassCard>

      {!rows.length && (
        <div className="mt-4">
          <EmptyMessage
            icon="message-circle"
            title="No support tickets yet"
            subtitle="Create a ticket if you need assistance."
          />
        </div>
      )}

      {f && (
        <Modal
          title="Create support ticket"
          onClose={() => setF(null)}
        >
          <form onSubmit={create} className="space-y-4">
            <Field label="Subject">
              <input
                className="input"
                required
                value={f.subject}
                onChange={(e) =>
                  setF({
                    ...f,
                    subject: e.target.value,
                  })
                }
                placeholder="Briefly describe your issue"
              />
            </Field>

            <Field label="Priority">
              <select
                className="input"
                value={f.priority}
                onChange={(e) =>
                  setF({
                    ...f,
                    priority: e.target.value,
                  })
                }
              >
                <option>low</option>
                <option>medium</option>
                <option>high</option>
              </select>
            </Field>

            <Field label="Description">
              <textarea
                className="input"
                rows={5}
                required
                value={f.description}
                onChange={(e) =>
                  setF({
                    ...f,
                    description: e.target.value,
                  })
                }
                placeholder="Explain your issue in detail..."
              />
            </Field>

            <button className="btn-primary w-full">
              <Icon name="send" size={16} />
              Submit ticket
            </button>
          </form>
        </Modal>
      )}

      {sel && (
        <Modal
          wide
          title={sel.subject}
          onClose={() => setSel(null)}
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge value={sel.priority} />
            <Badge value={sel.status} />
          </div>

          <div className="mb-4 rounded-2xl bg-indigo-50/70 p-4 text-sm leading-relaxed text-slate-700">
            {sel.description}
          </div>

          <div className="mb-4 max-h-64 space-y-3 overflow-auto rounded-2xl bg-slate-50/70 p-3">
            {(sel.replies || []).map((r, i) => (
              <div
                key={i}
                className="rounded-2xl border border-white bg-white p-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-sm text-slate-800">
                    {r.userName}
                  </b>

                  <span className="text-xs text-slate-400">
                    {new Date(r.at).toLocaleString()}
                  </span>
                </div>

                <div className="mt-2 whitespace-pre-wrap text-sm text-slate-600">
                  {r.text}
                </div>
              </div>
            ))}

            {!sel.replies?.length && (
              <p className="py-5 text-center text-sm text-slate-400">
                No replies yet.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="input flex-1"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a reply..."
            />

            <button
              className="btn-primary"
              disabled={!text.trim()}
              onClick={reply}
            >
              <Icon name="send" size={16} />
              Send
            </button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

/* =========================================================
   Audit Logs
========================================================= */

export function AuditLogs() {
  const [rows, setRows] = useState(null);
  const [action, setAction] = useState('');

  useEffect(() => {
    setRows(null);

    api
      .get('/audit', {
        params: {
          action: action || undefined,
        },
      })
      .then((r) => setRows(r.data))
      .catch(() => setRows([]));
  }, [action]);

  return (
    <Page
      title="Company audit log"
      subtitle="Track sensitive operations and changes across your organization."
      actions={
        <select
          className="input sm:w-56"
          aria-label="Filter action"
          value={action}
          onChange={(e) => setAction(e.target.value)}
        >
          <option value="">All actions</option>
          <option value="reset_password">Password resets</option>
          <option value="reset_password_denied">Denied resets</option>
          <option value="create">Create</option>
          <option value="update">Update</option>
          <option value="delete">Delete</option>
        </select>
      }
    >
      <PageHero
        icon="shield-check"
        title="Security & activity history"
        description="Review sensitive operations, administrative changes and account activity."
      >
        <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
          <div className="text-xs text-indigo-100">
            Visible records
          </div>

          <div className="mt-1 text-xl font-bold">
            {rows?.length ?? '...'}
          </div>
        </div>
      </PageHero>

      <GlassCard className="overflow-hidden p-2 sm:p-4">
        <SectionTitle
          icon="history"
          title="Activity records"
          subtitle="Password resets, team changes, task changes and other operations"
        />

        <Table
          rows={rows}
          columns={[
            {
              label: 'When',
              render: (r) => new Date(r.createdAt).toLocaleString(),
            },
            {
              label: 'User',
              key: 'userName',
            },
            {
              label: 'Action',
              render: (r) => (
                <Badge
                  value={
                    r.action === 'reset_password_denied'
                      ? 'rejected'
                      : 'active'
                  }
                  label={r.action}
                />
              ),
            },
            {
              label: 'Entity',
              key: 'entity',
            },
            {
              label: 'Details',
              render: (r) =>
                r.meta ? (
                  <code className="break-all text-xs text-slate-500">
                    {JSON.stringify(r.meta).slice(0, 120)}
                  </code>
                ) : (
                  ''
                ),
            },
            {
              label: 'IP',
              key: 'ip',
            },
          ]}
        />
      </GlassCard>
    </Page>
  );
}