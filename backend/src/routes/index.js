const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { protect, requireRole, requirePerm, requireModule, requireActivePlan, tenantOnly } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const sanitize = require('../middleware/sanitize');
const teamCtl = require('../controllers/team.controller');
const crud = require('../utils/crud');
const { P } = require('../constants/permissions');
const M = require('../models');
const auth = require('../controllers/auth.controller');
const emp = require('../controllers/employee.controller');
const company = require('../controllers/company.controller');
const att = require('../controllers/attendance.controller');
const leave = require('../controllers/leave.controller');
const pay = require('../controllers/payroll.controller');
const work = require('../controllers/work.controller');
const hr = require('../controllers/hr.controller');
const report = require('../controllers/report.controller');
const sub = require('../controllers/subscription.controller');
const platform = require('../controllers/platform.controller');
const helpdesk = require('../controllers/helpdesk.controller');
const assets = require('../controllers/assets.controller');
const recog = require('../controllers/recognition.controller');
const branchCtl = require('../controllers/branch.controller');
const expense = require('../controllers/expense.controller');
const lms = require('../controllers/lms.controller');
const chat = require('../controllers/chat.controller');
const insights = require('../controllers/insights.controller');
const ai = require('../controllers/ai.controller');
const px = require('../controllers/projectx.controller');
const plx = require('../controllers/platformx.controller');
const { COMPANY_ROLES, ROLE_PERMISSIONS, ALL } = require('../constants/permissions');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts, try later' } });

// ================= PUBLIC =================
router.get('/health', async (_req, res) => {
  const sa = await M.User.exists({ role: 'super_admin' }).catch(() => null);
  res.json({ ok: true, db: require('mongoose').connection.readyState === 1, superAdminExists: !!sa, plans: await M.Plan.countDocuments().catch(() => 0) });
});
router.get('/platform-info', async (_req, res) => res.json(await require('../utils/platformConfig').publicInfo()));   // name, support email, maintenance flag (no secrets)
router.get('/plans/public', async (_req, res) => res.json(await M.Plan.find({ active: true }).sort('price')));
router.post('/auth/register-company', authLimiter, validate(auth.schemas.register), auth.registerCompany);
router.post('/auth/register-company/verify', authLimiter, validate(auth.schemas.verifyRegistration), auth.verifyRegistration);
router.post('/auth/register-company/resend', authLimiter, validate(auth.schemas.resendRegistration), auth.resendRegistrationOtp);
router.post('/auth/login', authLimiter, validate(auth.schemas.login), auth.login);
router.post('/auth/refresh', authLimiter, auth.refresh);
router.post('/auth/logout', auth.logout);

// Public, narrowly scoped endpoints (no session): read-only client portal link and API-key authenticated device punch
const publicLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests' } });
router.get('/public/projects/:token', publicLimiter, px.publicView);
router.post('/integrations/biometric/punch', publicLimiter, plx.biometricPunch);

// ================= AUTHENTICATED =================
router.use(protect);
router.get('/auth/me', auth.me);
router.post('/auth/change-password', validate(auth.schemas.changePw), auth.changePassword);
router.post('/auth/logout-all', auth.logoutAll);
router.get('/auth/sessions', auth.sessions);
router.delete('/auth/sessions/:id', auth.revokeSession);
router.get('/notifications', hr.myNotifications);
router.post('/notifications/read', hr.markRead);
router.post('/notifications/:id/read', hr.markRead);

// ================= SUPER ADMIN (platform) =================
const sa = require('express').Router();
sa.use(requireRole('super_admin'));
sa.get('/stats', report.platform);
sa.get('/tenants', platform.listTenants);
sa.post('/tenants', platform.createTenant);
sa.put('/tenants/:id', platform.updateTenant);
sa.patch('/tenants/:id/status', platform.setStatus);
sa.get('/users', platform.listUsers);
sa.get('/plans', platform.listPlans);
sa.post('/plans', platform.savePlan);
sa.put('/plans/:id', platform.savePlan);
sa.get('/invoices', platform.invoices);
sa.get('/invoices/:id/proof', platform.invoiceProof);
sa.post('/invoices/:id/approve', platform.approveInvoice);
sa.post('/invoices/:id/reject', platform.rejectInvoice);
sa.post('/users/:id/reset-password', platform.resetUserPassword);
sa.get('/audit', platform.audit);
sa.get('/settings', platform.settings);
sa.put('/settings', platform.saveSettings);
sa.get('/tickets', platform.tickets);
sa.post('/tickets/:id/reply', platform.ticketReply);
router.use('/platform', sa);

// ================= COMPANY (tenant) =================
router.use(tenantOnly);
const mod = requireModule;
const perm = requirePerm;
const anyone = [];                       // authenticated tenant member
const active = (m) => [mod(m)];          // module gate only

// -- Company profile, subscription, tickets
router.get('/company', company.get);
router.put('/company', perm(P.COMPANY_MANAGE), company.update);
router.get('/subscription', sub.current);
router.get('/subscription/plans', sub.plans);
router.post('/subscription/change', perm(P.SUBSCRIPTION_MANAGE), sub.change);                       // free plan only
router.post('/subscription/request', perm(P.SUBSCRIPTION_MANAGE), upload.single('proof'), sanitize, sub.request);   // paid plan -> PENDING request
router.delete('/subscription/requests/:id', perm(P.SUBSCRIPTION_MANAGE), sub.cancelRequest);
router.get('/subscription/invoices', perm(P.SUBSCRIPTION_MANAGE), sub.invoices);
router.get('/tickets', perm(P.COMPANY_MANAGE), platform.myTickets);
router.post('/tickets', perm(P.COMPANY_MANAGE), platform.createTicket);
router.post('/tickets/:id/reply', perm(P.COMPANY_MANAGE), platform.myTicketReply);

// -- Roles & permissions
router.get('/roles', perm(P.ROLES_MANAGE), (_req, res) => res.json({ roles: COMPANY_ROLES, rolePermissions: ROLE_PERMISSIONS, allPermissions: ALL }));
router.patch('/employees/:id/role', perm(P.ROLES_MANAGE, P.TEAMS_MANAGE), emp.setRole);

// -- Plan-expiry guard for everything below
router.use((req, res, next) => (req.planExpired ? res.status(402).json({ message: 'Subscription expired. Please renew your plan.' }) : next()));

// -- Organization: departments, designations, teams
const orgRead = [], orgWrite = [perm(P.ORG_MANAGE)];
const dept = crud(M.Department, { fields: ['name', 'description', 'head', 'manager'], searchFields: ['name'], populate: [{ path: 'head', select: 'name' }, { path: 'manager', select: 'name' }], sort: 'name',
  beforeDelete: async (req, d) => { if (await M.User.countDocuments({ department: d._id })) throw new (require('../utils/ApiError'))(400, 'Department has employees; reassign them first'); } });
const desig = crud(M.Designation, { fields: ['name', 'level', 'rank', 'description'], searchFields: ['name'], filterFields: ['level'], sort: 'rank',
  beforeDelete: async (req, d) => { if (await M.User.countDocuments({ designation: d._id })) throw new (require('../utils/ApiError'))(400, 'Designation is in use'); } });
router.get('/departments/:id/detail', company.departmentDetail);
router.use('/departments', crud.router(dept, { read: orgRead, write: orgWrite }));
router.use('/designations', crud.router(desig, { read: orgRead, write: orgWrite }));
const teamsWrite = perm(P.TEAMS_MANAGE, P.ORG_MANAGE);
router.get('/teams', teamCtl.list);
router.post('/teams', teamsWrite, teamCtl.create);
router.get('/teams/:id/detail', teamCtl.detail);
router.put('/teams/:id', teamsWrite, teamCtl.update);
router.delete('/teams/:id', teamsWrite, teamCtl.remove);
router.post('/teams/:id/members', teamsWrite, teamCtl.addMembers);
router.delete('/teams/:id/members/:userId', teamsWrite, teamCtl.removeMember);
router.put('/teams/:id/leader', teamsWrite, teamCtl.setLeader);

// -- Employees
router.get('/employees/directory', emp.directory);
router.get('/employees/team', emp.team);
router.get('/employees/org-tree', emp.orgTree);
router.put('/employees/me', emp.updateMe);
router.get('/employees', perm(P.EMPLOYEES_READ), emp.list);
router.post('/employees', perm(P.EMPLOYEES_WRITE), validate(emp.schemas.create), emp.create);
router.get('/employees/:id', emp.get);
router.put('/employees/:id', perm(P.EMPLOYEES_WRITE), emp.update);
router.post('/employees/:id/reset-password', emp.resetPassword);   // hierarchy enforced by policies.canResetPassword
router.get('/onboarding', perm(P.EMPLOYEES_WRITE), emp.onboarding);
router.get('/onboarding/me', emp.myOnboarding);
router.post('/onboarding/me/form', plx.submitJoiningForm);
router.post('/onboarding/me/docs', plx.attachOnboardingDoc);
router.patch('/onboarding/:id/docs/:docId', perm(P.EMPLOYEES_WRITE), plx.verifyOnboardingDoc);
router.get('/employees/:id/letter', perm(P.EMPLOYEES_WRITE), plx.employeeLetter);
router.patch('/onboarding/:id/items/:itemId', perm(P.EMPLOYEES_WRITE), emp.toggleOnboardingItem);
router.patch('/onboarding/:id', perm(P.EMPLOYEES_WRITE), emp.updateOnboarding);
router.post('/onboarding/:id/items', perm(P.EMPLOYEES_WRITE), emp.addOnboardingItem);
router.delete('/onboarding/:id/items/:itemId', perm(P.EMPLOYEES_WRITE), emp.removeOnboardingItem);

// -- Attendance
router.use('/attendance', mod('attendance'));
router.post('/attendance/check-in', att.checkIn);
router.post('/attendance/check-out', att.checkOut);
router.post('/attendance/break/start', att.breakStart);
router.post('/attendance/break/end', att.breakEnd);
router.get('/attendance/qr', perm(P.ATTENDANCE_MANAGE), att.qrToday);
router.get('/attendance/today', att.today);
router.get('/attendance/me', att.mine);
router.get('/attendance', att.list);
router.get('/attendance/board', att.board);
router.post('/attendance/correction', att.requestCorrection);
router.get('/attendance/corrections/pending', perm(P.ATTENDANCE_MANAGE), att.pendingCorrections);
router.patch('/attendance/:id/correction', perm(P.ATTENDANCE_MANAGE), att.resolveCorrection);

// -- Leave
router.use('/leave', mod('leave'));
const lt = crud(M.LeaveType, { fields: ['name', 'code', 'daysPerYear', 'paid'], sort: 'name' });
router.use('/leave/types', crud.router(lt, { read: [], write: [perm(P.LEAVE_MANAGE)] }));
router.get('/leave/balances', leave.balances);
router.post('/leave/apply', leave.apply);
router.get('/leave/mine', leave.mine);
router.get('/leave/pending', perm(P.LEAVE_APPROVE), leave.pending);
router.get('/leave/calendar', leave.calendar);
router.patch('/leave/:id/decision', perm(P.LEAVE_APPROVE), leave.decide);
router.patch('/leave/:id/cancel', leave.cancel);

// -- Recruitment
router.use('/recruitment', mod('recruitment'), perm(P.RECRUITMENT_MANAGE));
const jobs = crud(M.JobOpening, { fields: ['title', 'department', 'designation', 'description', 'location', 'employmentType', 'openings', 'status'], searchFields: ['title'], filterFields: ['status'], populate: [{ path: 'department', select: 'name' }, { path: 'designation', select: 'name' }], beforeCreate: (req, b) => { b.postedBy = req.user._id; } });
const cands = crud(M.Candidate, { fields: ['job', 'name', 'email', 'phone', 'experienceYears', 'notes', 'status'], searchFields: ['name', 'email'], filterFields: ['job', 'status'], populate: [{ path: 'job', select: 'title' }, { path: 'interviews.interviewer', select: 'name' }] });
router.get('/recruitment/stats', hr.recruitmentStats);
router.use('/recruitment/jobs', crud.router(jobs, { read: [], write: [] }));
router.post('/recruitment/candidates/:id/offer', plx.saveOffer);
router.get('/recruitment/candidates/:id/letter', plx.candidateLetter);
router.post('/recruitment/candidates/:id/interviews', hr.scheduleInterview);
router.patch('/recruitment/candidates/:id/interviews/:interviewId', hr.interviewResult);
router.use('/recruitment/candidates', crud.router(cands, { read: [], write: [] }));

// -- Payroll
router.get('/payroll/mine', mod('payroll'), pay.mine);
router.get('/payroll/structure/me', mod('payroll'), pay.myStructure);
router.get('/payroll/history', mod('payroll'), pay.history);
router.get('/payroll/:id/pdf', mod('payroll'), pay.pdf);
router.use('/payroll', mod('payroll'), perm(P.PAYROLL_MANAGE));
router.get('/payroll/structures', pay.structures);
router.put('/payroll/structures', pay.saveStructure);
router.post('/payroll/generate', pay.generate);
router.post('/payroll/mark-paid', pay.markPaid);
router.get('/payroll/export', pay.exportCsv);
router.get('/payroll/adjustments', pay.adjustments);
router.post('/payroll/adjustments', pay.addAdjustment);
router.delete('/payroll/adjustments/:id', pay.deleteAdjustment);
router.get('/payroll', pay.list);

// -- Performance
router.use('/performance', mod('performance'));
router.get('/performance/goals', hr.listGoals);
router.post('/performance/goals', hr.createGoal);
router.patch('/performance/goals/:id', hr.updateGoal);
router.get('/performance/reviews', hr.listReviews);
router.post('/performance/reviews', hr.createReview);
router.get('/performance/mine', async (req, res) => res.json({ goals: await M.Goal.find({ user: req.user._id }), reviews: await M.Review.find({ user: req.user._id }).populate('reviewer', 'name') }));

// -- Documents
router.use('/documents', mod('documents'));
router.get('/documents', hr.listDocs);
router.post('/documents', upload.single('file'), hr.uploadDoc);
router.get('/documents/:id/download', hr.downloadDoc);
router.delete('/documents/:id', hr.deleteDoc);

// -- Exit
router.use('/exit', mod('exit'));
router.post('/exit', hr.submitResignation);
router.get('/exit/mine', hr.myExit);
router.post('/exit/:id/interview', plx.exitInterview);
router.patch('/exit/:id/clearance', perm(P.EXIT_MANAGE), plx.clearDept);
router.get('/exit', perm(P.EXIT_MANAGE), hr.listExit);
router.patch('/exit/:id', perm(P.EXIT_MANAGE), hr.decideExit);

// -- HR requests & announcements
const hdUp = upload.array('files', 5);
router.post('/helpdesk', hdUp, sanitize, helpdesk.create);
router.get('/helpdesk', helpdesk.list);
router.get('/helpdesk/stats', perm(P.HR_REQUESTS_MANAGE), helpdesk.stats);
router.get('/helpdesk/:id', helpdesk.get);
router.post('/helpdesk/:id/comments', hdUp, sanitize, helpdesk.comment);
router.get('/helpdesk/:id/files/:fileId', helpdesk.download);
router.patch('/helpdesk/:id', perm(P.HR_REQUESTS_MANAGE), helpdesk.update);
// legacy aliases
router.post('/hr-requests', hdUp, sanitize, helpdesk.create);
router.get('/hr-requests', helpdesk.list);
router.patch('/hr-requests/:id', perm(P.HR_REQUESTS_MANAGE), helpdesk.update);
router.get('/announcements', hr.listAnnouncements);
router.post('/announcements', perm(P.ANNOUNCEMENTS_MANAGE), hr.createAnnouncement);
router.delete('/announcements/:id', perm(P.ANNOUNCEMENTS_MANAGE), hr.deleteAnnouncement);

// -- Projects & tasks
router.use('/projects', requireActivePlan);   // projects are a core feature too (Free plan included)
router.use('/tasks', requireActivePlan);   // tasks are a core feature: never blocked by a plan's module list
router.get('/projects', work.listProjects);
router.post('/projects', perm(P.PROJECTS_MANAGE), work.createProject);
router.put('/projects/:id', perm(P.PROJECTS_MANAGE), work.updateProject);
router.delete('/projects/:id', perm(P.PROJECTS_MANAGE), work.deleteProject);
router.get('/projects/calendar', px.calendar);
router.get('/projects/:id', work.getProject);
router.get('/projects/:id/report', work.projectReport);
router.post('/projects/:id/members', work.addProjectMembers);
router.delete('/projects/:id/members/:userId', work.removeProjectMember);
router.get('/tasks', work.listTasks);
router.get('/tasks/assignable', perm(P.TASKS_ASSIGN), work.assignable);
router.get('/tasks/team-progress', perm(P.TASKS_ASSIGN), work.teamProgress);
router.post('/tasks', perm(P.TASKS_ASSIGN), upload.array('files', 5), sanitize, work.createTask);
router.get('/tasks/:id', work.getTask);
router.put('/tasks/:id', work.updateTask);
router.post('/tasks/:id/transfer', perm(P.TASKS_ASSIGN), work.transferTask);
router.post('/tasks/:id/submit', upload.array('files', 5), sanitize, work.submitWork);
router.post('/tasks/:id/review', work.reviewTask);
router.post('/tasks/:id/comments', work.commentTask);
router.get('/tasks/:id/files/:fileId', work.downloadFile);
router.delete('/tasks/:id', work.deleteTask);

// ================= v4 modules (core features: not gated by a plan's module list, only by an active plan) =================
router.get('/portal/me', insights.portal);
router.get('/reports/analytics', perm(P.REPORTS_VIEW), insights.analytics);
router.get('/workload', insights.workload);
router.get('/me/preferences', plx.getPrefs);
router.put('/me/preferences', plx.savePrefs);
router.post('/me/push/subscribe', plx.pushSubscribe);
router.post('/me/push/unsubscribe', plx.pushUnsubscribe);

// Branches
router.get('/branches', branchCtl.list);
router.post('/branches', perm(P.BRANCH_MANAGE), branchCtl.save);
router.put('/branches/:id', perm(P.BRANCH_MANAGE), branchCtl.save);
router.delete('/branches/:id', perm(P.BRANCH_MANAGE), branchCtl.remove);
router.post('/branches/:id/assign', perm(P.BRANCH_MANAGE), branchCtl.assign);

// Assets
router.get('/assets/mine', assets.mine);
router.get('/assets/report', perm(P.ASSETS_MANAGE), assets.report);
router.get('/assets', perm(P.ASSETS_MANAGE), assets.list);
router.post('/assets', perm(P.ASSETS_MANAGE), assets.create);
router.get('/assets/:id', perm(P.ASSETS_MANAGE), assets.get);
router.put('/assets/:id', perm(P.ASSETS_MANAGE), assets.update);
router.post('/assets/:id/assign', perm(P.ASSETS_MANAGE), assets.assign);
router.post('/assets/:id/return', perm(P.ASSETS_MANAGE), assets.giveBack);
router.post('/assets/:id/maintenance', perm(P.ASSETS_MANAGE), assets.addMaintenance);
router.patch('/assets/:id/status', perm(P.ASSETS_MANAGE), assets.setStatus);

// Recognition
router.get('/recognition', recog.feed);
router.get('/recognition/leaderboard', recog.leaderboard);
router.get('/recognition/mine', recog.mine);
router.post('/recognition', recog.give);

// Expenses & workflow rules
router.get('/expenses/mine', expense.mine);
router.get('/expenses/queue', expense.queue);
router.get('/expenses/history', perm(P.EXPENSES_APPROVE), expense.history);
router.post('/expenses', upload.array('receipts', 5), sanitize, expense.create);
router.post('/expenses/:id/decision', expense.decide);
router.post('/expenses/:id/reimburse', perm(P.EXPENSES_APPROVE), expense.reimburse);
router.get('/expenses/:id/receipts/:fileId', expense.receipt);
router.delete('/expenses/:id', expense.cancel);
router.get('/workflow/rules', perm(P.WORKFLOW_MANAGE), expense.rules);
router.post('/workflow/rules', perm(P.WORKFLOW_MANAGE), expense.saveRule);
router.put('/workflow/rules/:id', perm(P.WORKFLOW_MANAGE), expense.saveRule);
router.delete('/workflow/rules/:id', perm(P.WORKFLOW_MANAGE), expense.deleteRule);

// Learning
router.get('/learning/courses', lms.list);
router.post('/learning/courses', perm(P.LMS_MANAGE), lms.save);
router.get('/learning/mine', lms.mine);
router.get('/learning/report', perm(P.LMS_MANAGE), lms.report);
router.get('/learning/certificates/:id', lms.certificate);
router.get('/learning/courses/:id', lms.get);
router.put('/learning/courses/:id', perm(P.LMS_MANAGE), lms.save);
router.delete('/learning/courses/:id', perm(P.LMS_MANAGE), lms.remove);
router.post('/learning/courses/:id/assign', perm(P.LMS_MANAGE), lms.assign);
router.post('/learning/courses/:id/enroll', lms.enroll);
router.post('/learning/courses/:id/lessons', lms.completeLesson);
router.post('/learning/courses/:id/quiz', lms.submitQuiz);

// Chat
const chatUp = upload.array('files', 5);
router.get('/chat/conversations', chat.list);
router.get('/chat/directory', chat.directory);
router.post('/chat/direct', chat.openDirect);
router.post('/chat/groups', chat.createGroup);
router.get('/chat/:id/messages', chat.messages);
router.post('/chat/:id/messages', chatUp, sanitize, chat.send);
router.post('/chat/:id/read', chat.read);
router.get('/chat/messages/:msgId/files/:fileId', chat.file);

// AI assistant
const aiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Slow down a little' } });
router.post('/ai/chat', aiLimiter, ai.chat);
router.post('/ai/generate', aiLimiter, ai.generate);
router.get('/ai/knowledge', ai.knowledge);
router.put('/ai/knowledge', perm(P.COMPANY_MANAGE), ai.saveKnowledge);

// Advanced projects
router.use('/timesheets', requireActivePlan);
router.post('/projects/:id/milestones', px.addMilestone);
router.put('/projects/:id/milestones/:mid', px.updateMilestone);
router.delete('/projects/:id/milestones/:mid', px.deleteMilestone);
router.put('/projects/:id/finance', px.saveFinance);
router.get('/projects/:id/budget', px.budget);
router.post('/projects/:id/costs', px.addCost);
router.delete('/projects/:id/costs/:cid', px.deleteCost);
router.post('/projects/:id/client-link', px.createClientLink);
router.delete('/projects/:id/client-link', px.revokeClientLink);
router.get('/timesheets', px.timesheet);
router.post('/timesheets', px.logTime);
router.delete('/timesheets/:id', px.deleteTime);

// Integrations
router.get('/integrations/keys', perm(P.INTEGRATIONS_MANAGE), plx.listKeys);
router.post('/integrations/keys', perm(P.INTEGRATIONS_MANAGE), plx.createKey);
router.delete('/integrations/keys/:id', perm(P.INTEGRATIONS_MANAGE), plx.revokeKey);
router.get('/integrations/webhooks', perm(P.INTEGRATIONS_MANAGE), plx.listHooks);
router.post('/integrations/webhooks', perm(P.INTEGRATIONS_MANAGE), plx.saveHook);
router.put('/integrations/webhooks/:id', perm(P.INTEGRATIONS_MANAGE), plx.saveHook);
router.delete('/integrations/webhooks/:id', perm(P.INTEGRATIONS_MANAGE), plx.deleteHook);
router.post('/integrations/webhooks/test', perm(P.INTEGRATIONS_MANAGE), plx.testHook);

// -- Reports & audit
router.get('/reports/company', mod('reports'), perm(P.REPORTS_VIEW), report.company);
router.get('/audit', perm(P.AUDIT_VIEW), async (req, res) => res.json(await M.AuditLog.find(req.query.action ? { action: String(req.query.action) } : {}).sort('-createdAt').limit(200)));

module.exports = router;
