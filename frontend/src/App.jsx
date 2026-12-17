import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login, { Register } from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import * as S from './pages/superadmin/SuperAdmin.jsx';
import * as H from './pages/Hr.jsx';
import * as O from './pages/Org.jsx';
import * as C from './pages/Company.jsx';
import Tasks from './pages/Tasks.jsx';
import { ProjectList, ProjectDetail } from './pages/Projects.jsx';
import { TeamList, TeamDetail } from './pages/Teams.jsx';
import { Portal, Analytics, Preferences } from './pages/Portal.jsx';
import { Helpdesk } from './pages/Helpdesk.jsx';
import { Chat, Assistant } from './pages/Chat.jsx';
import * as X from './pages/Modules.jsx';
import * as PT from './pages/ProjectTools.jsx';
import * as LC from './pages/Lifecycle.jsx';

function Guard({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-slate-400">Loading…</div>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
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
  );
}
