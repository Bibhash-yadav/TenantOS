
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import api from '../api';
import Icon from './Icon.jsx';
import Footer from './Footer.jsx';
import CommandPalette from './CommandPalette.jsx';
import { Avatar, useConfirm } from './ui.jsx';
import { useT, LangSwitch } from '../i18n.jsx';
import { InstallButton } from '../pwa.jsx';
import { ThemeToggle } from '../theme.jsx';
import { roleLabel } from '../lib/policy.js';

/* =========================================================
   ROLE-AWARE NAVIGATION
========================================================= */

function buildNav({ user, can, hasModule }) {
  const role = user.role;

  if (role === 'super_admin') {
    return [
      {
        items: [
          { to: '/', label: 'Dashboard', icon: 'home' },
        ],
      },
      {
        title: 'Platform',
        items: [
          { to: '/sa/companies', label: 'Companies', icon: 'building' },
          {
            to: '/sa/approvals',
            label: 'Payment Approvals',
            icon: 'check-circle',
            badge: 'pending',
          },
          { to: '/sa/plans', label: 'Subscription Plans', icon: 'tag' },
          { to: '/sa/invoices', label: 'Payments', icon: 'card' },
          { to: '/sa/users', label: 'Users & Admins', icon: 'users' },
        ],
      },
      {
        title: 'Monitoring',
        items: [
          { to: '/sa/tickets', label: 'Support Tickets', icon: 'lifebuoy' },
          { to: '/sa/audit', label: 'Audit Logs', icon: 'activity' },
          { to: '/sa/settings', label: 'Settings', icon: 'sliders' },
          {
            to: '/profile',
            label: 'My Profile & Password',
            icon: 'user',
          },
        ],
      },
    ];
  }

  const taskLabel = {
    hr: 'Incoming Tasks',
    team_leader: 'Received Tasks',
    employee: 'My Tasks',
  }[role] || 'Tasks';

  const teamLabel = can('teams.manage')
    ? 'Team Management'
    : role === 'team_leader'
      ? 'My Teams'
      : 'My Team';

  const lead = can('tasks.assign');

  const sec = (title, items) => ({
    title,
    items: items.filter(Boolean),
  });

  return [
    {
      items: [
        { to: '/', label: 'Dashboard', icon: 'home' },
      ],
    },

    sec('Work', [
      hasModule('tasks') && {
        to: '/tasks',
        label: taskLabel,
        icon: role === 'employee' ? 'check-square' : 'inbox',
      },
      { to: '/projects', label: 'Projects', icon: 'folder' },
      { to: '/calendar', label: 'Calendar', icon: 'calendar' },
      { to: '/timesheets', label: 'Timesheets', icon: 'clock' },
      lead && {
        to: '/workload',
        label: 'Workload',
        icon: 'activity',
      },
      { to: '/teams', label: teamLabel, icon: 'users' },
      lead && !can('employees.read') && {
        to: '/team',
        label: 'Team Members',
        icon: 'user-check',
      },
    ]),

    sec('My space', [
      { to: '/portal', label: 'My Portal', icon: 'grid' },
      { to: '/chat', label: 'Messages', icon: 'message' },
      { to: '/assistant', label: 'AI Assistant', icon: 'cpu' },
      { to: '/profile', label: 'My Profile', icon: 'user' },

      hasModule('attendance') && {
        to: '/attendance',
        label: 'Attendance',
        icon: 'clock',
      },
      hasModule('leave') && {
        to: '/leave',
        label: 'Leave',
        icon: 'calendar',
      },
      hasModule('payroll') && {
        to: '/payslips',
        label: 'Payslips',
        icon: 'dollar',
      },
      hasModule('performance') && {
        to: '/performance',
        label: 'Performance',
        icon: 'award',
      },
      hasModule('documents') && {
        to: '/documents',
        label: 'Documents',
        icon: 'file',
      },

      { to: '/announcements', label: 'Announcements', icon: 'megaphone' },
      { to: '/joining', label: 'Joining', icon: 'user-plus' },
      { to: '/helpdesk', label: 'Helpdesk', icon: 'lifebuoy' },
      { to: '/expenses', label: 'Expenses', icon: 'receipt' },
      { to: '/learning', label: 'Learning', icon: 'book' },
      { to: '/recognition', label: 'Recognition', icon: 'gift' },
      { to: '/my-assets', label: 'My Assets', icon: 'monitor' },
      { to: '/preferences', label: 'Preferences', icon: 'sliders' },

      hasModule('exit') && {
        to: '/exit',
        label: 'Resignation',
        icon: 'logout',
      },
    ]),

    sec('Organization', [
      { to: '/org', label: 'Org Chart', icon: 'branch' },
      { to: '/departments', label: 'Departments', icon: 'layers' },
      { to: '/designations', label: 'Designations', icon: 'briefcase' },

      can('employees.read') && {
        to: '/employees',
        label: 'Employees',
        icon: 'users',
      },

      can('employees.write') && {
        to: '/onboarding',
        label: 'Onboarding',
        icon: 'user-plus',
      },

      can('recruitment.manage') && hasModule('recruitment') && {
        to: '/recruitment',
        label: 'Recruitment',
        icon: 'target',
      },

      can('recruitment.manage') && hasModule('recruitment') && {
        to: '/offers',
        label: 'Offer Letters',
        icon: 'file',
      },

      can('payroll.manage') && hasModule('payroll') && {
        to: '/payroll',
        label: 'Payroll',
        icon: 'dollar',
      },

      can('assets.manage') && {
        to: '/assets',
        label: 'Assets',
        icon: 'monitor',
      },

      can('lms.manage') && {
        to: '/learning/manage',
        label: 'Learning Admin',
        icon: 'book',
      },

      { to: '/branches', label: 'Branches', icon: 'map-pin' },
    ]),

    sec('Administration', [
      can('reports.view') && {
        to: '/analytics',
        label: 'Analytics',
        icon: 'chart',
      },

      can('reports.view') && hasModule('reports') && {
        to: '/reports',
        label: 'Reports',
        icon: 'chart',
      },

      can('workflow.manage') && {
        to: '/workflows',
        label: 'Workflows',
        icon: 'zap',
      },

      can('integrations.manage') && {
        to: '/integrations',
        label: 'Integrations',
        icon: 'plug',
      },

      can('roles.manage') && {
        to: '/roles',
        label: 'Roles & Access',
        icon: 'shield',
      },

      can('company.manage') && {
        to: '/company',
        label: 'Company Settings',
        icon: 'sliders',
      },

      can('subscription.manage') && {
        to: '/subscription',
        label: 'Subscription',
        icon: 'card',
      },

      can('company.manage') && {
        to: '/support',
        label: 'Support',
        icon: 'lifebuoy',
      },

      can('audit.view') && {
        to: '/audit',
        label: 'Audit Logs',
        icon: 'activity',
      },
    ]),
  ].filter((section) => !section.title || section.items.length);
}

/* =========================================================
   WORKSPACE CARD (the single place the company name is shown)
   3D tilt follows the pointer; a soft light sheen tracks it.
========================================================= */

function WorkspaceCard({ name, code, platform, logo, status }) {
  const [tilt, setTilt] = useState({ x: 0, y: 0, mx: 50, my: 30, on: false });

  // Never label an unknown tenant status as active.
  const normalizedStatus = String(status || '').trim().toLowerCase();
  const isSuspended = [
    'suspended',
    'inactive',
    'disabled',
    'blocked',
    'deactivated',
  ].includes(normalizedStatus);
  const isActive = ['active', 'approved', 'trialing'].includes(normalizedStatus);
  const statusLabel = platform
    ? 'Platform'
    : isSuspended
      ? 'Suspended workspace'
      : isActive
        ? 'Active workspace'
        : 'Workspace status unavailable';
  const statusColor = isSuspended
    ? '#fca5a5'
    : isActive || platform
      ? '#34d399'
      : '#cbd5e1';

  const move = (event) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const box = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - box.left) / box.width;
    const py = (event.clientY - box.top) / box.height;

    setTilt({
      x: (0.5 - py) * 14,
      y: (px - 0.5) * 16,
      mx: px * 100,
      my: py * 100,
      on: true,
    });
  };

  const leave = () => setTilt({ x: 0, y: 0, mx: 50, my: 30, on: false });

  const initial = (name || 'T').trim().charAt(0).toUpperCase();

  return (
    <div className="mb-6 shrink-0" style={{ perspective: '800px' }}>
      <div
        onMouseMove={move}
        onMouseLeave={leave}
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) translateZ(0)`,
          transition: tilt.on ? 'transform 90ms ease-out' : 'transform 450ms cubic-bezier(.2,.8,.2,1)',
          transformStyle: 'preserve-3d',
        }}
        className="
          tos-ws-card relative overflow-hidden rounded-2xl
          bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800
          p-4 text-white
          shadow-[0_22px_40px_-16px_rgba(79,70,229,0.7),inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-12px_24px_rgba(30,27,75,0.25)]
          ring-1 ring-white/15
        "
      >
        {/* depth blobs */}
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-8 h-28 w-28 rounded-full bg-sky-300/25 blur-2xl" />

        {/* pointer sheen */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: tilt.on ? 1 : 0,
            background: `radial-gradient(180px circle at ${tilt.mx}% ${tilt.my}%, rgba(255,255,255,0.28), transparent 60%)`,
          }}
        />

        <div className="relative flex items-center gap-3" style={{ transform: 'translateZ(24px)' }}>
          <div
            className="
              flex h-12 w-12 shrink-0 items-center justify-center
              rounded-xl bg-white/20 text-[22px] font-black text-white
              shadow-[0_8px_16px_-4px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.45)]
              ring-1 ring-white/30 backdrop-blur-md
            "
          >
            {platform ? (
              <Icon name="shield" size={22} />
            ) : logo ? (
              <img
                src={logo}
                alt={`${name} logo`}
                className="h-full w-full rounded-xl bg-white object-contain p-1"
                draggable="false"
              />
            ) : (
              initial
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p
              title={name}
              className={`font-extrabold leading-tight text-white [overflow-wrap:anywhere] ${
                name && name.length > 28 ? 'text-[12px]' : name && name.length > 18 ? 'text-[13.5px]' : 'text-[15px]'
              }`}
            >
              {name}
            </p>

            <p className="mt-1 break-words text-[11px] font-semibold tracking-wide text-white/70 [overflow-wrap:anywhere]">
              {platform ? 'Super Admin' : code ? `Code · ${code}` : 'Your organization'}
            </p>
          </div>
        </div>

        <div
          className="relative mt-3.5 flex items-center justify-between"
          style={{ transform: 'translateZ(14px)' }}
        >
          <span
            className="
              inline-flex items-center gap-1.5 rounded-full
              bg-black/20 px-2.5 py-1
              text-[9px] font-extrabold uppercase tracking-[1.2px] text-white/90
              ring-1 ring-white/15
            "
            title={statusLabel}
            aria-label={statusLabel}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              {isActive && !platform && (
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50"
                  style={{ backgroundColor: statusColor }}
                />
              )}
              <span
                className="relative inline-flex h-2 w-2 rounded-full"
                style={{ backgroundColor: statusColor }}
              />
            </span>
            {statusLabel}
          </span>

          <Icon name="sparkles" size={15} className="text-white/70" />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   SIDEBAR NAVIGATION
========================================================= */

function SidebarNav({ sections, pending, onNavigate, t }) {
  return (
    <nav
      aria-label="Workspace navigation"
      className="
        flex-1 min-h-0 min-w-0
        overflow-x-hidden overflow-y-auto
        overscroll-contain
        px-2 pb-5
        space-y-6
      "
    >
      {sections.map((section, index) => (
        <div key={index}>
          {section.title && (
            <div className="mb-2.5 flex items-center gap-2 px-3 pt-1">
              <span className="
                text-[10px] font-extrabold
                uppercase tracking-[2px]
                text-slate-400
              ">
                {t(section.title)}
              </span>

              <span className="h-px flex-1 bg-slate-200/70" />
            </div>
          )}

          <div className="space-y-1">
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onNavigate}
                className={({ isActive }) => `
                  group relative flex min-w-0
                  items-center gap-3
                  overflow-hidden
                  rounded-xl px-3 py-2.5
                  text-[13px] font-semibold
                  transition-all duration-200
                  ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-indigo-700'
                  }
                `}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="
                        absolute inset-y-2 left-0
                        w-[3px] rounded-r-full
                        bg-white
                      " />
                    )}

                    <span
                      className={`
                        flex h-9 w-9 shrink-0
                        items-center justify-center
                        rounded-lg transition-colors
                        ${
                          isActive
                            ? 'bg-white/15 text-white'
                            : 'bg-slate-100 text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600'
                        }
                      `}
                    >
                      <Icon name={item.icon} size={17} />
                    </span>

                    <span className="min-w-0 flex-1 truncate">
                      {t(item.label)}
                    </span>

                    {item.badge === 'pending' && pending > 0 && (
                      <span
                        className={`
                          rounded-full px-2 py-0.5
                          text-[10px] font-extrabold
                          ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-rose-100 text-rose-600'
                          }
                        `}
                      >
                        {pending > 99 ? '99+' : pending}
                      </span>
                    )}

                    {isActive && (
                      <Icon
                        name="chevron-right"
                        size={15}
                        className="shrink-0"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

/* =========================================================
   MAIN APPLICATION LAYOUT
========================================================= */

export default function Layout() {
  const { user, logout, can, hasModule, unread } = useAuth();
  const { t, setLang } = useT();

  const nav = useNavigate();
  const loc = useLocation();
  const confirm = useConfirm();

  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const [pal, setPal] = useState(false);

  const sa = user.role === 'super_admin';

  /* Notifications page state */

  const onNotifications = loc.pathname === '/notifications';

  const closeNotifications = () => {
    if (window.history.length > 1) {
      nav(-1);
    } else {
      nav('/');
    }
  };

  const sections = buildNav({
    user,
    can,
    hasModule,
  });

  // Header shows where you are (not the company, which lives in the sidebar card)
  const pageTitle = (() => {
    const items = sections.flatMap((section) => section.items);
    const match = items
      .filter((item) => item.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(item.to))
      .sort((a, b) => b.to.length - a.to.length)[0];

    if (match) return t(match.label);
    if (loc.pathname.startsWith('/notifications')) return t('Notifications');
    return t('Dashboard');
  })();

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  /* =======================================================
     RESET PAGE SCROLL ON ROUTE CHANGES
  ======================================================= */

  useLayoutEffect(() => {
    const main = document.getElementById('app-main');

    if (main) {
      main.scrollTop = 0;
      main.scrollLeft = 0;
    }

    window.scrollTo(0, 0);
  }, [loc.pathname]);

  /* =======================================================
     RESTORE SAVED LANGUAGE PREFERENCE
  ======================================================= */

  useEffect(() => {
    try {
      if (!localStorage.getItem('tos_lang') && user.language) {
        setLang(user.language);
      }
    } catch {}
  }, [user._id]);

  /* =======================================================
     QUICK SEARCH KEYBOARD SHORTCUT
  ======================================================= */

  useEffect(() => {
    const handleKey = (event) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        setPal((value) => !value);
      }
    };

    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  /* =======================================================
     CLOSE SIDEBAR AFTER NAVIGATION
  ======================================================= */

  useEffect(() => {
    setOpen(false);
  }, [loc.pathname]);

  /* =======================================================
     ESCAPE KEY SUPPORT
     1. Close mobile sidebar.
     2. Otherwise close notifications page.
  ======================================================= */

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key !== 'Escape') return;

      if (pal) return;

      if (open) {
        setOpen(false);
        return;
      }

      if (onNotifications) {
        closeNotifications();
      }
    };

    window.addEventListener('keydown', handleKey);

    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onNotifications, pal]);

  /* =======================================================
     PREVENT BACKGROUND SCROLLING ON MOBILE
  ======================================================= */

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  /* =======================================================
     SUPER ADMIN PENDING APPROVALS
  ======================================================= */

  useEffect(() => {
    if (!sa) {
      setPending(0);
      return;
    }

    let cancelled = false;

    api.get('/platform/stats')
      .then((response) => {
        if (!cancelled) {
          setPending(response.data.pendingApprovals || 0);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [sa, loc.pathname]);

  /* =======================================================
     LOGOUT
  ======================================================= */

  const doLogout = async () => {
    const approved = await confirm({
      title: 'Sign out?',
      message: 'You will need to sign in again to continue.',
      confirmText: 'Sign out',
    });

    if (approved) {
      await logout();
      nav('/login');
    }
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div
      className="
        tos-shell
        relative flex
        h-[100vh] h-[100dvh]
        w-full min-w-0
        overflow-hidden
        bg-[#f5f7fc]
        text-slate-800
      "
    >
      {/* AMBIENT BACKGROUND */}

      <div className="
        pointer-events-none fixed inset-0
        z-0 overflow-hidden
      ">
        <div className="
          absolute -left-40 -top-40
          h-[480px] w-[480px]
          rounded-full bg-indigo-300/15
          blur-[110px]
        " />

        <div className="
          absolute -bottom-48 -right-32
          h-[520px] w-[520px]
          rounded-full bg-blue-300/15
          blur-[120px]
        " />

        <div className="
          absolute right-[28%] top-[25%]
          h-72 w-72 rounded-full
          bg-violet-200/15 blur-[100px]
        " />
      </div>

      {/* MOBILE BACKDROP */}

      {open && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="
            fixed inset-0 z-40
            cursor-default
            bg-slate-950/40
            backdrop-blur-sm
            lg:hidden
          "
          onClick={() => setOpen(false)}
        />
      )}

      {/* ===================================================
          SIDEBAR
      =================================================== */}

      <aside
        aria-label="Main navigation"
        className={`
          tos-sidebar
          fixed inset-y-0 left-0 z-50
          flex w-[280px] max-w-[88vw]
          flex-col
          border-r border-slate-200/70
          bg-white/95
          p-4
          shadow-[8px_0_35px_rgba(15,23,42,0.07)]
          transition-transform duration-300
          ease-out
          backdrop-blur-2xl
          lg:translate-x-0
          ${open ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {/* BRAND */}

        <div className="
          mb-7 flex shrink-0
          items-center gap-3
          px-1 pt-1
        ">
          <Link
            to="/"
            className="
              group flex min-w-0
              flex-1 items-center gap-3
            "
          >
            <img
              src="/logo.svg"
              alt="TenantOS Logo"
              width="48"
              height="48"
              className="
                h-12 w-12 shrink-0
                object-contain
                transition-transform duration-300
                group-hover:scale-105
              "
              onError={(event) => {
                event.currentTarget.style.display = 'none';
              }}
            />

            <div className="min-w-0 flex-1">
              <h1 className="
                text-[21px] font-extrabold
                tracking-tight text-slate-900
              ">
                TenantOS<span className="text-indigo-500">.</span>
              </h1>

              <p className="
                mt-0.5 text-[9px] font-bold
                uppercase tracking-[2.5px]
                text-slate-400
              ">
                People & Workspace
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="
              flex h-9 w-9 shrink-0
              items-center justify-center
              rounded-lg text-slate-400
              transition hover:bg-slate-100
              hover:text-slate-700
              lg:hidden
            "
            aria-label="Close menu"
          >
            <Icon name="x" size={19} />
          </button>
        </div>

        {/* WORKSPACE */}

        <WorkspaceCard
          platform={sa}
          name={sa ? 'Platform Administration' : user.tenant?.name || 'My Workspace'}
          code={user.tenant?.tenantCode}
          logo={user.tenant?.logo}
          status={
            user.tenant?.status ??
            user.tenant?.tenantStatus ??
            user.tenant?.subscription?.status ??
            (user.tenant?.isSuspended === true || user.tenant?.suspended === true
              ? 'suspended'
              : undefined)
          }
        />

        {/* NAVIGATION HEADING */}

        <div className="
          mb-3 flex shrink-0
          items-center justify-between px-3
        ">
          <span className="
            text-[10px] font-extrabold
            uppercase tracking-[2px]
            text-slate-400
          ">
            Workspace Menu
          </span>

          <span className="
            rounded-md bg-slate-100
            px-2 py-1 text-[9px]
            font-bold text-slate-400
          ">
            MENU
          </span>
        </div>

        {/* NAVIGATION */}

        <SidebarNav
          sections={sections}
          pending={pending}
          onNavigate={() => setOpen(false)}
          t={t}
        />

        {/* USER PROFILE */}

        <div className="
          mt-3 shrink-0
          border-t border-slate-200/70
          pt-4
        ">
          <div className="
            group flex items-center gap-3
            rounded-xl border border-slate-100
            bg-white p-3 shadow-sm
            transition
            hover:border-indigo-100
            hover:shadow-md
          ">
            <div className="relative shrink-0">
              <Avatar name={user.name} size={40} />

              <span className="
                absolute -bottom-0.5 -right-0.5
                h-3 w-3 rounded-full
                border-2 border-white
                bg-emerald-500
              " />
            </div>

            <div className="min-w-0 flex-1">
              <p className="
                truncate text-[13px]
                font-extrabold text-slate-800
              ">
                {user.name}
              </p>

              <p className="
                mt-0.5 truncate text-[10px]
                font-medium text-slate-400
              ">
                {roleLabel(user.role)}
              </p>
            </div>

            <Icon
              name="chevron-right"
              size={16}
              className="
                text-slate-300
                transition
                group-hover:translate-x-0.5
                group-hover:text-indigo-500
              "
            />
          </div>
        </div>
      </aside>

      {/* ===================================================
          MAIN APPLICATION
      =================================================== */}

      <div className="
        tos-frame
        relative z-10
        flex h-full min-h-0 min-w-0
        flex-1 flex-col
        lg:ml-[280px]
      ">

        {/* TOP NAVIGATION */}

        <header className="
          tos-topbar
          relative z-30
          flex h-[72px] min-h-[72px]
          shrink-0 items-center
          justify-between gap-3
          border-b border-slate-200/70
          bg-white/90
          px-3 shadow-sm
          backdrop-blur-xl
          sm:px-6 lg:px-8
        ">

          {/* LEFT SIDE */}

          <div className="
            flex min-w-0 items-center gap-3
          ">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="
                flex h-10 w-10 shrink-0
                items-center justify-center
                rounded-lg border border-slate-200
                bg-white text-slate-600
                shadow-sm transition
                hover:border-indigo-200
                hover:bg-indigo-50
                hover:text-indigo-600
                lg:hidden
              "
              aria-label="Open menu"
              aria-expanded={open}
            >
              <Icon name="menu" size={20} />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="
                  hidden h-2 w-2
                  rounded-full bg-indigo-500
                  sm:block
                " />

                <p className="
                  truncate text-[13px]
                  font-extrabold text-slate-800
                  sm:text-sm
                ">
                  {pageTitle}
                </p>
              </div>

              <p className="
                mt-0.5 hidden truncate
                text-[11px] font-medium
                text-slate-400 sm:block
              ">
                {today}
              </p>
            </div>
          </div>

          {/* RIGHT SIDE */}

          <div className="
            flex shrink-0
            items-center gap-2 sm:gap-3
          ">

            {/* QUICK SEARCH */}

            <button
              type="button"
              onClick={() => setPal(true)}
              aria-label="Quick search"
              className="
                hidden md:flex h-10 items-center gap-2
                rounded-lg border border-slate-200 bg-white
                px-3 text-xs font-semibold text-slate-500
                shadow-sm transition hover:border-indigo-200
                hover:bg-indigo-50 hover:text-indigo-600
              "
            >
              <Icon name="search" size={16} />

              <span>Search...</span>

              <kbd className="
                rounded bg-slate-100
                px-1.5 py-0.5 text-[10px]
              ">
                Ctrl K
              </kbd>
            </button>

            {/* NOTIFICATIONS / CLOSE BUTTON */}

            {onNotifications ? (
              <button
                type="button"
                onClick={closeNotifications}
                title="Close notifications (Esc)"
                aria-label="Close notifications"
                className="
                  group relative
                  flex h-10 w-10
                  items-center justify-center
                  rounded-lg border border-rose-200
                  bg-rose-50 text-rose-500
                  shadow-sm transition
                  hover:border-rose-500
                  hover:bg-rose-500
                  hover:text-white
                "
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => nav('/notifications')}
                className="
                  group relative
                  flex h-10 w-10
                  items-center justify-center
                  rounded-lg border border-slate-200
                  bg-white text-slate-500
                  shadow-sm transition
                  hover:border-indigo-200
                  hover:bg-indigo-50
                  hover:text-indigo-600
                "
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
              >
                <Icon name="bell" size={19} />

                {unread > 0 && (
                  <span className="
                    absolute -right-1 -top-1
                    flex h-[19px] min-w-[19px]
                    items-center justify-center
                    rounded-full border-2
                    border-white bg-rose-500
                    px-1 text-[9px]
                    font-extrabold text-white
                  ">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </button>
            )}

            {/* DIVIDER */}

            <div className="
              mx-1 hidden h-8 w-px
              bg-slate-200 sm:block
            " />

            {/* THEME */}

            <ThemeToggle />

            {/* PWA INSTALL */}

            <InstallButton />

            {/* LANGUAGE */}

            <LangSwitch
              onChange={(language) =>
                api.put('/me/preferences', { language }).catch(() => {})
              }
              className="hidden sm:block"
            />

            {/* LOGOUT */}

            <button
              type="button"
              onClick={doLogout}
              className="
                group flex h-10
                items-center justify-center
                gap-2 rounded-lg
                border border-rose-100
                bg-rose-50 px-3
                text-[11px] font-extrabold
                text-rose-500
                transition
                hover:border-rose-500
                hover:bg-rose-500
                hover:text-white
                sm:px-4 sm:text-xs
              "
            >
              <Icon name="logout" size={16} />

              <span className="hidden sm:inline">
                {t('Sign out')}
              </span>
            </button>
          </div>
        </header>

        {/* =================================================
            SCROLLABLE PAGE AREA WITH FOOTER
        ================================================= */}

        <main
          id="app-main"
          className="
            tos-main
            relative z-10
            flex-1 min-h-0 min-w-0
            overflow-x-hidden
            overflow-y-auto
            overscroll-y-contain
            p-3
            pb-[calc(7rem+env(safe-area-inset-bottom,0px))]
            sm:p-5
            sm:pb-28
            lg:p-7
            lg:pb-28
            xl:p-8
            xl:pb-28
          "
          style={{
            WebkitOverflowScrolling: 'touch',
            scrollPaddingBottom:
              'calc(7rem + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div
            className="
              mx-auto flex min-h-full
              w-full max-w-[1800px]
              min-w-0 flex-col
            "
          >
            {/* PAGE CONTENT */}

            <div className="min-w-0 flex-1">
              <Suspense
                fallback={
                  <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Loading">
                    <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-indigo-200 border-t-indigo-600" />
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </div>

            {/* FOOTER */}

            <div className="
              mt-6 w-full min-w-0 shrink-0
              sm:mt-8
            ">
              <Footer />
            </div>
          </div>
        </main>

        {/* COMMAND PALETTE */}

        <CommandPalette
          sections={sections}
          open={pal}
          onClose={() => setPal(false)}
        />
      </div>
    </div>
  );
}
