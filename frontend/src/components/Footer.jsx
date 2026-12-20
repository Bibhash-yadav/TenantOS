
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Icon from './Icon.jsx';

export default function Footer() {
  const { user } = useAuth();
  const sa = user?.role === 'super_admin';

  return (
    <footer
      role="contentinfo"
      className="
        tos-footer
        relative z-40
        block w-full min-w-0
        shrink-0
        overflow-visible
        rounded-2xl
        border border-slate-200/80
        bg-white/95
        px-4 py-4
        shadow-[0_-4px_20px_rgba(15,23,42,0.06)]
        backdrop-blur-xl

        sm:fixed
        sm:bottom-0
        sm:left-0
        sm:right-0
        sm:z-50
        sm:rounded-none
        sm:border-x-0
        sm:border-b-0
        sm:px-6
        sm:py-3

        lg:left-[var(--sidebar-width,260px)]
        lg:w-[calc(100%-var(--sidebar-width,260px))]
      "
    >
      <div
        className="
          flex w-full min-w-0
          flex-col items-center
          gap-4
          text-center

          sm:flex-row
          sm:justify-between
          sm:gap-3
          sm:text-left
        "
      >
        {/* BRAND */}

        <div
          className="
            flex min-w-0
            flex-col items-center gap-2
            sm:flex-row sm:gap-3
          "
        >
          <img
            src="/logo.svg"
            alt="TenantOS"
            width="34"
            height="34"
            className="h-8 w-8 shrink-0 object-contain"
          />

          <div
            className="
              min-w-0
              text-[11px] font-medium
              text-slate-500
            "
          >
            <p>
              © {new Date().getFullYear()}{' '}
              <strong className="font-extrabold text-slate-800">
                TenantOS
              </strong>
            </p>

            {user?.tenant?.name && (
              <p
                className="
                  mt-0.5 max-w-full
                  break-words text-[10px]
                  text-slate-400
                "
              >
                {user.tenant.name}
              </p>
            )}
          </div>
        </div>

        {/* FOOTER LINKS */}

        <nav
          aria-label="Footer navigation"
          className="
            flex w-full min-w-0
            flex-wrap items-center
            justify-center
            gap-x-4 gap-y-2
            sm:w-auto
            sm:gap-x-4
            lg:gap-x-5
          "
        >
          <Link
            to="/"
            className="
              inline-flex items-center gap-1.5
              whitespace-nowrap
              text-[11px] font-semibold
              text-slate-500
              transition-colors
              hover:text-indigo-600
            "
          >
            <Icon name="layout-dashboard" size={14} />
            <span>Dashboard</span>
          </Link>

          {!sa && (
            <Link
              to="/support"
              className="
                inline-flex items-center gap-1.5
                whitespace-nowrap
                text-[11px] font-semibold
                text-slate-500
                transition-colors
                hover:text-indigo-600
              "
            >
              <Icon name="life-buoy" size={14} />
              <span>Help & Support</span>
            </Link>
          )}

          {sa && (
            <Link
              to="/sa/tickets"
              className="
                inline-flex items-center gap-1.5
                whitespace-nowrap
                text-[11px] font-semibold
                text-slate-500
                transition-colors
                hover:text-indigo-600
              "
            >
              <Icon name="headset" size={14} />
              <span>Support</span>
            </Link>
          )}

          <Link
            to="/notifications"
            className="
              inline-flex items-center gap-1.5
              whitespace-nowrap
              text-[11px] font-semibold
              text-slate-500
              transition-colors
              hover:text-indigo-600
            "
          >
            <Icon name="bell" size={14} />
            <span>Notifications</span>
          </Link>
        </nav>

        {/* SYSTEM STATUS */}

        <div
          className="
            flex min-w-0
            flex-wrap items-center
            justify-center
            gap-2
            whitespace-nowrap
            text-[10px] font-semibold
            text-slate-500
          "
        >
          <span
            className="
              h-2 w-2 shrink-0
              rounded-full bg-emerald-500
              shadow-[0_0_0_3px_rgba(16,185,129,0.12)]
            "
          />

          <span>All systems operational</span>

          <span className="text-slate-300">·</span>

          <span
            className="
              inline-flex items-center gap-1
              text-slate-500
            "
          >
            <Icon
              name="shield-check"
              size={13}
              className="text-emerald-600"
            />
            <span>Tenant-isolated</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
