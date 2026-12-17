// Designations (job titles) are DATA. Permissions come from ROLES (+ optional extras).
// A Team Leader designation never grants payroll/billing access by itself.
const P = {
  COMPANY_MANAGE: 'company.manage',
  ROLES_MANAGE: 'roles.manage',
  EMPLOYEES_READ: 'employees.read',
  EMPLOYEES_WRITE: 'employees.write',
  ORG_MANAGE: 'org.manage',
  ATTENDANCE_VIEW_ALL: 'attendance.view_all',
  ATTENDANCE_MANAGE: 'attendance.manage',
  LEAVE_APPROVE: 'leave.approve',
  LEAVE_MANAGE: 'leave.manage',
  RECRUITMENT_MANAGE: 'recruitment.manage',
  PAYROLL_MANAGE: 'payroll.manage',
  PERFORMANCE_MANAGE: 'performance.manage',
  PROJECTS_READ_ALL: 'projects.read_all',
  PROJECTS_MANAGE: 'projects.manage',
  TASKS_ASSIGN: 'tasks.assign',
  ANNOUNCEMENTS_MANAGE: 'announcements.manage',
  REPORTS_VIEW: 'reports.view',
  SUBSCRIPTION_MANAGE: 'subscription.manage',
  DOCUMENTS_MANAGE: 'documents.manage',
  EXIT_MANAGE: 'exit.manage',
  HR_REQUESTS_MANAGE: 'hr_requests.manage',
  AUDIT_VIEW: 'audit.view',
  TEAMS_MANAGE: 'teams.manage',
  ASSETS_MANAGE: 'assets.manage',
  LMS_MANAGE: 'lms.manage',
  EXPENSES_APPROVE: 'expenses.approve',
  WORKFLOW_MANAGE: 'workflow.manage',
  INTEGRATIONS_MANAGE: 'integrations.manage',
  BRANCH_MANAGE: 'branch.manage',
};
const ALL = Object.values(P);

const ROLE_PERMISSIONS = {
  company_admin: ALL,
  ceo: [P.EMPLOYEES_READ, P.ATTENDANCE_VIEW_ALL, P.PROJECTS_READ_ALL, P.REPORTS_VIEW, P.ANNOUNCEMENTS_MANAGE],
  hr: [
    P.EMPLOYEES_READ, P.EMPLOYEES_WRITE, P.ATTENDANCE_VIEW_ALL, P.ATTENDANCE_MANAGE, P.LEAVE_APPROVE,
    P.LEAVE_MANAGE, P.RECRUITMENT_MANAGE, P.PAYROLL_MANAGE, P.PERFORMANCE_MANAGE, P.DOCUMENTS_MANAGE,
    P.EXIT_MANAGE, P.HR_REQUESTS_MANAGE, P.ANNOUNCEMENTS_MANAGE, P.REPORTS_VIEW, P.TEAMS_MANAGE, P.TASKS_ASSIGN, P.PROJECTS_MANAGE,
    P.ASSETS_MANAGE, P.LMS_MANAGE, P.EXPENSES_APPROVE,
  ],
  dept_head: [P.LEAVE_APPROVE, P.PROJECTS_MANAGE, P.TASKS_ASSIGN, P.REPORTS_VIEW],
  manager: [P.LEAVE_APPROVE, P.PROJECTS_MANAGE, P.TASKS_ASSIGN],
  team_leader: [P.TASKS_ASSIGN, P.PROJECTS_MANAGE],
  employee: [],
};

// Hierarchy: Super Admin > Company Admin > (CEO) > HR > (Dept Head / Manager) > Team Leader > Employee
const ROLE_RANK = { super_admin: 100, company_admin: 80, ceo: 70, hr: 60, dept_head: 50, manager: 50, team_leader: 40, employee: 10 };

const COMPANY_ROLES = Object.keys(ROLE_PERMISSIONS);
// Roles whose holders get a "team scope" (self + reporting chain [+ department for dept_head])
const SCOPED_ROLES = ['dept_head', 'manager', 'team_leader'];

module.exports = { P, ALL, ROLE_PERMISSIONS, ROLE_RANK, COMPANY_ROLES, SCOPED_ROLES };
