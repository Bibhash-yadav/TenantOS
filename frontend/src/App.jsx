import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';

/* Every page is a separate chunk that is downloaded only when it is opened.
   mod(loader) returns an object whose properties are lazy components of that module (S.Companies, H.Leave ...). */
const mod = (loader) => {
  const cache = {};
  return new Proxy(cache, {
    get: (_, name) => (cache[name] ||= lazy(() => loader().then((m) => ({ default: m[name] })))),
  });
};

const Login = lazy(() => import('./pages/Login.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Tasks = lazy(() => import('./pages/Tasks.jsx'));
const AuthPages = mod(() => import('./pages/Login.jsx'));
const Register = AuthPages.Register;
const S = mod(() => import('./pages/superadmin/SuperAdmin.jsx'));
const H = mod(() => import('./pages/Hr.jsx'));
const O = mod(() => import('./pages/Org.jsx'));
const C = mod(() => import('./pages/Company.jsx'));
const X = mod(() => import('./pages/Modules.jsx'));
const PT = mod(() => import('./pages/ProjectTools.jsx'));
const LC = mod(() => import('./pages/Lifecycle.jsx'));
const Pr = mod(() => import('./pages/Projects.jsx'));
const Tm = mod(() => import('./pages/Teams.jsx'));
const Po = mod(() => import('./pages/Portal.jsx'));
const Ch = mod(() => import('./pages/Chat.jsx'));
const Hd = mod(() => import('./pages/Helpdesk.jsx'));
const ProjectList = Pr.ProjectList, ProjectDetail = Pr.ProjectDetail;
const TeamList = Tm.TeamList, TeamDetail = Tm.TeamDetail;
const Portal = Po.Portal, Analytics = Po.Analytics, Preferences = Po.Preferences;
const Helpdesk = Hd.Helpdesk;
const Chat = Ch.Chat, Assistant = Ch.Assistant;

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Loading">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-indigo-200 border-t-indigo-600" />
    </div>
  );
}

function Guard({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-slate-400">Loading…</div>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();

  // After the first paint, fetch the pages people open most so navigation feels instant.
  useEffect(() => {
    if (!user) return undefined;
    const warm = () => {
      import('./pages/Dashboard.jsx');
      import('./pages/Tasks.jsx');
      import('./pages/Projects.jsx');
      import('./pages/Hr.jsx');
    };
    const id = 'requestIdleCallback' in window ? window.requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2000);
    return () => ('cancelIdleCallback' in window ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, [!!user]);

  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/" /> : <Register />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route index element={<Dashboard />} />
        {/* Super admin */}
        <Route path="sa/companies" element={<S.Companies />} />
        <Route path="sa/plans" element={<S.Plans />} />
        <Route path="sa/users" element={<S.PlatformUsers />} />
        <Route path="sa/approvals" element={<S.PaymentApprovals />} />
        <Route path="sa/invoices" element={<S.Invoices />} />
        <Route path="sa/tickets" element={<S.Tickets />} />
        <Route path="sa/audit" element={<S.Audit />} />
        <Route path="sa/settings" element={<S.Settings />} />
        {/* Employee self-service */}
        <Route path="profile" element={<C.Profile />} />
        <Route path="attendance" element={<H.Attendance />} />
        <Route path="leave" element={<H.Leave />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="projects" element={<ProjectList />} />
        <Route path="projects/:id" element={<ProjectDetail />} />
        <Route path="payslips" element={<H.Payslips />} />
        <Route path="performance" element={<H.Performance />} />
        <Route path="documents" element={<H.Documents />} />
        <Route path="announcements" element={<C.Announcements />} />
        <Route path="hr-requests" element={<Navigate to="/helpdesk" replace />} />
        <Route path="helpdesk" element={<Helpdesk />} />
        <Route path="portal" element={<Portal />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="preferences" element={<Preferences />} />
        <Route path="chat" element={<Chat />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="expenses" element={<X.Expenses />} />
        <Route path="learning" element={<X.Learning />} />
        <Route path="learning/manage" element={<X.LearningAdmin />} />
        <Route path="recognition" element={<X.Recognition />} />
        <Route path="assets" element={<X.Assets />} />
        <Route path="my-assets" element={<X.MyAssets />} />
        <Route path="branches" element={<X.Branches />} />
        <Route path="workflows" element={<X.Workflows />} />
        <Route path="integrations" element={<X.Integrations />} />
        <Route path="calendar" element={<PT.CalendarPage />} />
        <Route path="timesheets" element={<PT.TimesheetsPage />} />
        <Route path="workload" element={<PT.WorkloadPage />} />
        <Route path="joining" element={<LC.MyJoining />} />
        <Route path="offers" element={<LC.Offers />} />
        <Route path="exit" element={<LC.Exit />} />
        <Route path="notifications" element={<C.Notifications />} />
        <Route path="org" element={<O.OrgChart />} />
        {/* Management */}
        <Route path="employees" element={<O.Employees />} />
        <Route path="team" element={<O.MyTeam />} />
        <Route path="onboarding" element={<LC.OnboardingAdmin />} />
        <Route path="departments" element={<O.Departments />} />
        <Route path="designations" element={<O.Designations />} />
        <Route path="teams" element={<TeamList />} />
        <Route path="teams/:id" element={<TeamDetail />} />
        <Route path="roles" element={<O.Roles />} />
        <Route path="recruitment" element={<H.Recruitment />} />
        <Route path="payroll" element={<H.Payroll />} />
        <Route path="reports" element={<C.Reports />} />
        <Route path="company" element={<C.CompanySettings />} />
        <Route path="subscription" element={<C.Subscription />} />
        <Route path="support" element={<C.Support />} />
        <Route path="audit" element={<C.AuditLogs />} />
      </Route>
      <Route path="/client/:token" element={<PT.ClientPortal />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
    </Suspense>
  );
}
