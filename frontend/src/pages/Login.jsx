
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import api, { errMsg } from '../api';
import { useToast, Field } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const FEATURES = [
  {
    icon: 'users',
    title: 'People, perfectly connected',
    description: 'Bring Company Admins, HR, Team Leaders and employees together in one workspace.',
    number: '01',
  },
  {
    icon: 'check-square',
    title: 'Work that moves forward',
    description: 'Organise projects, assign responsibilities and track every task with clarity.',
    number: '02',
  },
  {
    icon: 'shield',
    title: 'Security at every level',
    description: 'Keep company information private, protected and accountable.',
    number: '03',
  },
];

const Shell = ({ title, subtitle, children, mode = 'login' }) => (
  <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f5f6fa] px-4 py-7 sm:px-6 lg:px-8">

    {/* Background */}
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-[#dce5ff]/70 blur-[100px]" />
      <div className="absolute -bottom-48 -right-32 h-[500px] w-[500px] rounded-full bg-[#e9dcff]/60 blur-[110px]" />
      <div className="absolute left-1/2 top-1/2 h-[350px] w-[350px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 blur-[100px]" />
    </div>

    <div className="relative z-10 mx-auto grid w-full max-w-[1120px] overflow-hidden rounded-[30px] border border-white/80 bg-white/65 shadow-[0_30px_100px_rgba(38,50,90,0.10)] backdrop-blur-2xl lg:min-h-[690px] lg:grid-cols-[1.05fr_0.95fr]">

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
              alt="TenantOS"
              className="h-12 w-12 object-contain transition-transform duration-300 group-hover:scale-105"
            />

            <span className="text-[23px] font-bold tracking-tight text-[#17213d]">
              TenantOS<span className="text-indigo-500">.</span>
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
              A thoughtfully designed space to manage your people, projects and everyday operations.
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
          <span className="font-medium tracking-wide">TENANTOS © 2026</span>
        </div>
      </section>

      {/* Right form area */}
      <section className="flex min-w-0 items-center justify-center px-5 py-10 sm:px-10 lg:px-12 xl:px-16">

        <div className="w-full max-w-[390px]">

          {/* Mobile brand */}
          <Link
            to="/login"
            className="mb-10 flex items-center justify-center gap-2.5 lg:hidden"
          >
            <img
              src="/logo.svg"
              alt="TenantOS"
              className="h-11 w-11 object-contain"
            />

            <span className="text-[23px] font-bold tracking-tight text-[#17213d]">
              TenantOS<span className="text-indigo-500">.</span>
            </span>
          </Link>

          <div className="mb-8">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-[16px] border border-indigo-100 bg-indigo-50/80 text-indigo-600 shadow-sm">
              <Icon name={mode === 'login' ? 'lock' : 'building'} size={22} />
            </div>

            <h2 className="text-[30px] font-semibold tracking-[-0.04em] text-[#17213d]">
              {title}
            </h2>

            <p className="mt-2 text-[14px] leading-6 text-slate-500">
              {subtitle}
            </p>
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

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();

  const [f, setF] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);

    try {
      await login(f.email, f.password);
      nav('/');
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title="Welcome back."
      subtitle="Sign in to continue to your workspace."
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
            onChange={(e) => setF({ ...f, email: e.target.value })}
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
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />

            <PasswordToggle
              show={show}
              onToggle={() => setShow(!show)}
            />
          </div>
        </Field>

        <button
          className="btn-primary w-full !mt-7 !rounded-xl !py-3.5 !shadow-[0_8px_20px_rgba(79,70,229,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_25px_rgba(79,70,229,0.25)]"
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

      {import.meta.env.DEV && (
        <div className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Icon name="info" size={14} />
            Development access
          </div>
          <p className="text-[11px] leading-5 text-slate-500">
            Super Admin: <b>superadmin@tenantos.com</b>
            <br />
            Password: <b>SuperAdmin@123</b>
            <br />
            Unless changed in backend/.env.
          </p>
        </div>
      )}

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

export function Register() {
  const toast = useToast();
  const nav = useNavigate();

  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const [f, setF] = useState({
    companyName: '',
    adminName: '',
    email: '',
    phone: '',
    password: '',
  });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);

    try {
      const { data } = await api.post('/auth/register-company', f);
      toast(`Registered (${data.tenantCode}). Please sign in.`);
      nav('/login');
    } catch (er) {
      toast(errMsg(er), 'err');
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <Shell
      title="Create your workspace."
      subtitle="Everything your team needs, in one place."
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

        <Field label="Work email">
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

        <button
          className="btn-primary w-full !mt-6 !rounded-xl !py-3.5 !shadow-[0_8px_20px_rgba(79,70,229,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_25px_rgba(79,70,229,0.25)]"
          disabled={busy}
        >
          {busy ? (
            <>
              <span className="spinner" />
              Creating workspace…
            </>
          ) : (
            <span className="inline-flex items-center justify-center gap-2">
              Create workspace
              <Icon name="chevron" size={16} />
            </span>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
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
