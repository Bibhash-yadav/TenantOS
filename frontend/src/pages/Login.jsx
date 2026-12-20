
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import api, { errMsg } from '../api';
import { useToast, Field } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { ThemeToggle } from '../theme.jsx';
import { usePlatform } from '../platform.jsx';

const FEATURES = [
  {
    icon: 'users',
    title: 'Role-based workspaces',
    description:
      'Company Admin, HR, Team Leaders and employees each get their own view.',
    number: '01',
  },
  {
    icon: 'check-square',
    title: 'Task hierarchy',
    description:
      'Assign, transfer and track work with a full history.',
    number: '02',
  },
  {
    icon: 'shield',
    title: 'Tenant-isolated & audited',
    description:
      'Every company is walled off; sensitive actions are logged.',
    number: '03',
  },
];

const Shell = ({
  title,
  subtitle,
  children,
  mode = 'login',
}) => {
  const {
    platformName,
    supportEmail,
    maintenanceMode,
    maintenanceMessage,
  } = usePlatform();

  const brandName = platformName || 'TenantOS';

  return (
    <main className="tos-auth relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f5f6fa] px-4 py-7 sm:px-6 lg:px-8">
      <ThemeToggle className="auth-theme" />

      {/* Background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-[#dce5ff]/70 blur-[100px]" />
        <div className="absolute -bottom-48 -right-32 h-[500px] w-[500px] rounded-full bg-[#e9dcff]/60 blur-[110px]" />
        <div className="absolute left-1/2 top-1/2 h-[350px] w-[350px] -translate-x-1/2 -translate-y-1/2 -translate-y-1/2 rounded-full bg-white/80 blur-[100px]" />
      </div>

     

      <div className="tos-auth-card relative z-10 mx-auto grid w-full max-w-[1120px] overflow-hidden rounded-[30px] border border-white/80 bg-white/65 shadow-[0_30px_100px_rgba(38,50,90,0.10)] backdrop-blur-2xl lg:min-h-[690px] lg:grid-cols-[1.05fr_0.95fr]">

        {/* Left showcase */}
        <section className="relative hidden flex-col justify-between overflow-hidden border-r border-white/70 bg-white/35 p-10 lg:flex xl:p-14">

          {/* Decorative elements */}
          <div className="absolute -right-20 top-20 h-72 w-72 rounded-full border border-indigo-100/80" />
          <div className="absolute -right-8 top-32 h-48 w-48 rounded-full border border-indigo-100/80" />
          <div className="absolute bottom-20 right-10 h-64 w-64 rounded-full bg-gradient-to-br from-indigo-100/70 to-purple-100/50 blur-3xl" />

          <div className="relative">
            <Link to="/login" className="group inline-flex items-center gap-3">
              <img
                src="/logo.svg"
                alt={brandName}
                className="h-12 w-12 object-contain transition-transform duration-300 group-hover:scale-105"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />

              <span className="text-[23px] font-bold tracking-tight text-[#17213d]">
                {brandName}
                <span className="text-indigo-500">.</span>
              </span>
            </Link>

            <div className="mt-20 max-w-md">
              <span className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/75 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-600 shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                The modern workspace
              </span>

              <h1 className="mt-7 text-[43px] font-semibold leading-[1.15] tracking-[-0.045em] text-[#17213d] xl:text-[50px]">
                One platform.
                <br />
                Every team.
                <br />
                <span className="bg-gradient-to-r from-indigo-600 to-violet-500 bg-clip-text text-transparent">
                  In sync.
                </span>
              </h1>

              <p className="mt-5 max-w-sm text-[15px] leading-7 text-slate-500">
                A thoughtfully designed space to manage your people,
                projects and everyday operations.
              </p>
            </div>
          </div>

          {/* Feature cards */}
          <div className="relative mt-12 space-y-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.number}
                className="group flex items-center gap-4 rounded-2xl border border-white/90 bg-white/55 p-4 shadow-[0_5px_20px_rgba(30,50,100,0.035)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/90 hover:shadow-[0_12px_30px_rgba(30,50,100,0.07)]"
              >
                <div className="feature-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]">
                  <Icon name={feature.icon} size={20} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-[#202944]">
                    {feature.title}
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    {feature.description}
                  </p>
                </div>

                <span className="self-start text-[10px] font-semibold tracking-widest text-slate-300">
                  {feature.number}
                </span>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="relative mt-8 flex items-center justify-between text-[11px] text-slate-400">
            <span>Designed for better work.</span>
            <span className="font-medium tracking-wide">
              {brandName.toUpperCase()} © {new Date().getFullYear()}
            </span>
          </div>
        </section>

        {/* Right form area */}
        <section className="flex min-w-0 items-center justify-center px-5 py-12 sm:px-10 lg:px-12 xl:px-16">

          <div className="w-full max-w-[390px]">

            {/* Mobile brand */}
            <Link
              to="/login"
              className="mb-9 flex items-center justify-center gap-2.5 lg:hidden"
            >
              <img
                src="/logo.svg"
                alt={brandName}
                className="h-11 w-11 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />

              <span className="text-[23px] font-bold tracking-tight text-[#17213d]">
                {brandName}
                <span className="text-indigo-500">.</span>
              </span>
            </Link>

            {/* Maintenance notice */}
            {maintenanceMode && (
              <div
                className="mb-6 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-amber-800 shadow-sm"
                role="status"
              >
                <div className="mt-0.5 shrink-0">
                  <Icon name="tool" size={19} />
                </div>

                <div className="min-w-0 text-xs leading-5">
                  <p className="font-bold">Under maintenance</p>

                  <p className="mt-1 text-amber-700">
                    {maintenanceMessage ||
                      'Only Super Admins can sign in right now.'}
                  </p>

                  {supportEmail && (
                    <p className="mt-1">
                      Contact{' '}
                      <a
                        href={`mailto:${supportEmail}`}
                        className="font-bold underline underline-offset-2"
                      >
                        {supportEmail}
                      </a>
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="mb-8">
              <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-[16px] border border-indigo-100 bg-indigo-50/80 text-indigo-600 shadow-sm">
                <Icon
                  name={
                    mode === 'login'
                      ? 'lock'
                      : mode === 'verify'
                        ? 'mail'
                        : 'building'
                  }
                  size={22}
                />
              </div>

              <h2 className="text-[30px] font-semibold tracking-[-0.04em] text-[#17213d]">
                {title}
              </h2>

              {subtitle && (
                <p className="mt-2 text-[14px] leading-6 text-slate-500">
                  {subtitle}
                </p>
              )}
            </div>

            {children}

            <div className="mt-8 border-t border-slate-200/70 pt-5">
              <p className="text-center text-[11px] leading-5 text-slate-400">
                Secure workspace access
                <span className="mx-2 text-slate-300">·</span>
                Built for modern teams
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};

/* Password visibility toggle */
const PasswordToggle = ({ show, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    className="absolute inset-y-0 right-3 flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition-colors hover:text-indigo-600"
    aria-label={show ? 'Hide password' : 'Show password'}
  >
    <Icon name="eye" size={16} />
    {show ? 'Hide' : 'Show'}
  </button>
);

/* =========================================================
   LOGIN
========================================================= */

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();

  const [f, setF] = useState({
    email: '',
    password: '',
  });

  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  // Multiple company accounts
  const [companies, setCompanies] = useState(null);

  const submit = async (e, tenantCode) => {
    e?.preventDefault();
    if (busy) return;

    setBusy(true);

    try {
      const result = await login(
        f.email.trim(),
        f.password,
        tenantCode
      );

      if (result?.chooseCompany) {
        setCompanies(result.companies || []);
      } else {
        nav('/');
      }
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  // Company selection screen
  if (companies) {
    return (
      <Shell
        title="Choose your company."
        subtitle={`${f.email} has accounts in ${companies.length} companies. Select a workspace to continue.`}
        mode="login"
      >
        {companies.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white/70 p-5 text-center">
            <Icon name="building" size={28} />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              No companies found
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {companies.map((company) => (
              <button
                key={company.tenantCode}
                type="button"
                disabled={busy}
                onClick={() => submit(null, company.tenantCode)}
                className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/75 p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-white hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100">
                    <Icon name="building" size={20} />
                  </span>

                  <span className="min-w-0">
                    <b className="block truncate text-sm text-slate-800">
                      {company.name}
                    </b>

                    <span className="mt-1 block text-xs text-slate-400">
                      {company.tenantCode}
                    </span>
                  </span>
                </span>

                <Icon
                  name="chevron"
                  size={17}
                />
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          className="mt-6 text-sm font-semibold text-indigo-600 transition-colors hover:text-indigo-800"
          onClick={() => setCompanies(null)}
        >
          ← Use a different account
        </button>
      </Shell>
    );
  }

  return (
    <Shell
      title="Welcome back."
      subtitle="Sign in to continue to your workspace."
      mode="login"
    >
      <form onSubmit={submit} className="space-y-5">

        <Field label="Email address">
          <input
            className="input"
            type="email"
            placeholder="you@company.com"
            autoComplete="username"
            required
            value={f.email}
            onChange={(e) =>
              setF({ ...f, email: e.target.value })
            }
          />
        </Field>

        <Field label="Password">
          <div className="relative">
            <input
              className="input pr-20"
              type={show ? 'text' : 'password'}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              value={f.password}
              onChange={(e) =>
                setF({ ...f, password: e.target.value })
              }
            />

            <PasswordToggle
              show={show}
              onToggle={() => setShow(!show)}
            />
          </div>
        </Field>

        <button
          className="btn-primary w-full !mt-7 !rounded-xl !py-3.5 !shadow-[0_8px_20px_rgba(79,70,229,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_25px_rgba(79,70,229,0.25)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={busy}
        >
          {busy ? (
            <>
              <span className="spinner" />
              Signing in…
            </>
          ) : (
            <span className="inline-flex items-center justify-center gap-2">
              Sign in to TenantOS
              <Icon name="chevron" size={16} />
            </span>
          )}
        </button>
      </form>


      <p className="mt-7 text-center text-sm text-slate-500">
        New company?{' '}
        <Link
          className="font-semibold text-indigo-600 transition-colors hover:text-indigo-800"
          to="/register"
        >
          Create an account
        </Link>
      </p>
    </Shell>
  );
}

/* =========================================================
   REGISTER
========================================================= */

export function Register() {
  const toast = useToast();
  const nav = useNavigate();

  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [f, setF] = useState({
    companyName: '',
    adminName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  const [step, setStep] = useState(1);
  const [otp, setOtp] = useState('');
  const [info, setInfo] = useState({});
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;

    const timer = setTimeout(() => {
      setWait((current) => Math.max(0, current - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [wait]);

  const set = (key) => (e) => {
    setF((prev) => ({
      ...prev,
      [key]: e.target.value,
    }));
  };

  /* Register and send OTP */
  const submit = async (e) => {
    e.preventDefault();

    if (busy) return;

    if (f.password !== f.confirmPassword) {
      toast('Passwords do not match.', 'err');
      return;
    }

    if (
      !/[A-Z]/.test(f.password) ||
      !/[a-z]/.test(f.password) ||
      !/[0-9]/.test(f.password) ||
      f.password.length < 8
    ) {
      toast(
        'Password must contain at least 8 characters, uppercase, lowercase and a digit.',
        'err'
      );
      return;
    }

    setBusy(true);

    try {
      // Confirm password is frontend-only.
      // Existing backend payload remains unchanged.
      const {
        confirmPassword,
        ...payload
      } = f;

      const { data } = await api.post(
        '/auth/register-company',
        payload
      );

      setInfo(data);
      setStep(2);
      setWait(30);
      setOtp('');

      toast('Verification code sent to your email');
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  /* Verify OTP */
  const verify = async (e) => {
    e.preventDefault();

    if (busy || otp.length !== 6) return;

    setBusy(true);

    try {
      const { data } = await api.post(
        '/auth/register-company/verify',
        {
          email: f.email.trim(),
          otp,
        }
      );

      toast(
        `Registered (${data.tenantCode}). Please sign in.`
      );

      nav('/login');
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  /* Resend OTP */
  const resend = async () => {
    if (wait > 0 || busy) return;

    setBusy(true);

    try {
      await api.post(
        '/auth/register-company/resend',
        {
          email: f.email.trim(),
        }
      );

      setWait(30);
      setOtp('');

      toast('A new code has been sent');
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  /* OTP verification screen */
  if (step === 2) {
    return (
      <Shell
        title="Verify your email."
        subtitle={`Enter the 6-digit code we sent to ${info.maskedEmail || f.email}`}
        mode="verify"
      >
        <form onSubmit={verify} className="space-y-5">

          <Field
            label="Verification code"
            hint={`Expires in ${info.expiresInMinutes || 10} minutes`}
          >
            <input
              className="input text-center text-2xl font-semibold tracking-[0.5em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              autoFocus
              value={otp}
              onChange={(e) =>
                setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="••••••"
            />
          </Field>

          <button
            className="btn-primary w-full !rounded-xl !py-3.5 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busy || otp.length !== 6}
          >
            {busy ? (
              <>
                <span className="spinner" />
                Verifying…
              </>
            ) : (
              <span className="inline-flex items-center justify-center gap-2">
                Verify & create workspace
                <Icon name="chevron" size={16} />
              </span>
            )}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
          <button
            type="button"
            className="font-semibold text-indigo-600 transition-colors hover:text-indigo-800"
            onClick={() => {
              setStep(1);
              setOtp('');
            }}
          >
            ← Change details
          </button>

          <button
            type="button"
            className="font-semibold text-indigo-600 transition-colors hover:text-indigo-800 disabled:cursor-not-allowed disabled:text-slate-400"
            disabled={wait > 0 || busy}
            onClick={resend}
          >
            {wait > 0
              ? `Resend code in ${wait}s`
              : 'Resend code'}
          </button>
        </div>
      </Shell>
    );
  }

  /* Registration screen */
  return (
    <Shell
      title="Create your workspace."
      subtitle="Start on the Free plan. Upgrade any time."
      mode="register"
    >
      <form onSubmit={submit} className="space-y-3.5">

        <Field label="Company name">
          <input
            className="input"
            placeholder="Your company name"
            required
            value={f.companyName}
            onChange={set('companyName')}
          />
        </Field>

        <Field label="Your full name">
          <input
            className="input"
            placeholder="Enter your name"
            required
            value={f.adminName}
            onChange={set('adminName')}
          />
        </Field>

        <Field
          label="Work email"
          hint="We'll send a verification code to this address."
        >
          <input
            className="input"
            type="email"
            placeholder="you@company.com"
            autoComplete="username"
            required
            value={f.email}
            onChange={set('email')}
          />
        </Field>

        <Field label="Phone number">
          <input
            className="input"
            type="tel"
            placeholder="Enter phone number"
            value={f.phone}
            onChange={set('phone')}
          />
        </Field>

        <Field
          label="Create password"
          hint="Minimum 8 characters, including uppercase, lowercase and a digit."
        >
          <div className="relative">
            <input
              className="input pr-20"
              type={show ? 'text' : 'password'}
              placeholder="Create a strong password"
              autoComplete="new-password"
              required
              minLength={8}
              value={f.password}
              onChange={set('password')}
            />

            <PasswordToggle
              show={show}
              onToggle={() => setShow(!show)}
            />
          </div>
        </Field>

        <Field label="Confirm password">
          <div className="relative">
            <input
              className="input pr-20"
              type={showConfirm ? 'text' : 'password'}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              required
              minLength={8}
              value={f.confirmPassword}
              onChange={set('confirmPassword')}
            />

            <PasswordToggle
              show={showConfirm}
              onToggle={() => setShowConfirm(!showConfirm)}
            />
          </div>

          {f.confirmPassword && (
            <p
              className={`mt-1.5 text-xs font-medium ${
                f.password === f.confirmPassword
                  ? 'text-emerald-600'
                  : 'text-red-500'
              }`}
            >
              {f.password === f.confirmPassword
                ? '✓ Passwords match'
                : 'Passwords do not match'}
            </p>
          )}
        </Field>

        <button
          className="btn-primary w-full !mt-6 !rounded-xl !py-3.5 !shadow-[0_8px_20px_rgba(79,70,229,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_25px_rgba(79,70,229,0.25)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={
            busy ||
            !f.password ||
            !f.confirmPassword ||
            f.password !== f.confirmPassword
          }
        >
          {busy ? (
            <>
              <span className="spinner" />
              Sending verification code…
            </>
          ) : (
            <span className="inline-flex items-center justify-center gap-2">
              Continue
              <Icon name="chevron" size={16} />
            </span>
          )}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-slate-500">
        Already have an account?{' '}
        <Link
          className="font-semibold text-indigo-600 transition-colors hover:text-indigo-800"
          to="/login"
        >
          Sign in
        </Link>
      </p>
    </Shell>
  );
}
