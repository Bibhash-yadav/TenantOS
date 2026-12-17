
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Icon from './Icon.jsx';

export default function Footer() {
  const { user } = useAuth();
  const sa = user?.role === 'super_admin';

  return (
    <footer className="app-footer" role="contentinfo">
      <div className="footer-inner">

        {/* BRAND */}

        <div className="footer-brand">
          <img
            src="/logo.svg"
            alt="TenantOS"
            className="footer-logo"
          />

          <span className="footer-copy">
            © {new Date().getFullYear()} <strong>TenantOS</strong>

            {user?.tenant?.name && (
              <span className="footer-tenant">
                <span className="footer-separator">·</span>
                {user.tenant.name}
              </span>
            )}
          </span>
        </div>

        {/* LINKS */}

        <nav
          aria-label="Footer navigation"
          className="footer-links"
        >
          <Link to="/">
            <Icon name="layout-dashboard" size={14} />
            <span>Dashboard</span>
          </Link>

          {!sa && (
            <Link to="/support">
              <Icon name="life-buoy" size={14} />
              <span>Help & Support</span>
            </Link>
          )}

          {sa && (
            <Link to="/sa/tickets">
              <Icon name="headset" size={14} />
              <span>Support</span>
            </Link>
          )}

          <Link to="/notifications">
            <Icon name="bell" size={14} />
            <span>Notifications</span>
          </Link>
        </nav>

        {/* SYSTEM STATUS */}

        <div className="footer-status">
          <span className="status-dot" aria-hidden="true" />

          <span>All systems operational</span>

          <span className="footer-security">
            <span className="footer-separator">·</span>
            <Icon name="shield-check" size={13} />
            <span>Tenant-isolated</span>
          </span>
        </div>

      </div>
    </footer>
  );
}
