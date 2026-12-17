# TenantOS — Multi-Tenant B2B SaaS (MERN)

One platform, many companies. Each company gets an isolated workspace with HRMS, org hierarchy, projects/tasks, payroll, subscriptions and analytics.

**Stack:** React 18 + Vite + Tailwind + React Router + Axios + Recharts · Node + Express + JWT + bcrypt + Socket.IO · MongoDB + Mongoose

## Quick start (3 steps)
1. **Start MongoDB** (local `mongod`, or `docker run -d -p 27017:27017 mongo:7`, or an Atlas URL in `backend/.env` as `MONGO_URI`).
2. **Backend** (port 5050):
```bash
cd backend
cp .env.example .env      # optional but recommended: set JWT_SECRET
npm install
npm run dev
```
   On every start the API creates the 4 subscription plans and the Super Admin automatically — no seed step needed. Check `http://localhost:5050/api/health` → `{"ok":true,"db":true,"superAdminExists":true,...}`.
3. **Frontend** (port 5173), in a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 and sign in on the normal login page.

**Super Admin:** `superadmin@tenantos.com` / `SuperAdmin@123` (change via `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` in `backend/.env` *before the first start*; the account is only created once).
**Company:** click *Register your company* on the login page, then add employees from **Employees**.

**Troubleshooting**
| Symptom | Fix |
|---|---|
| "Cannot reach the API server" | Backend not running, MongoDB not running, or port mismatch (`PORT` in backend/.env must equal `VITE_PROXY_TARGET` in frontend/.env). |
| Port already in use | On macOS port 5000 is taken by AirPlay — this project uses 5050. Change `PORT` if 5050 is also taken. |
| "Invalid email or password" for super admin | Check `/api/health` shows `superAdminExists:true`; you must use the email/password from `backend/.env` that was set when the account was first created. To reset: delete the user in MongoDB (`db.users.deleteOne({role:"super_admin"})`) and restart the backend. |
| Blank page / red overlay | Run `npm install` again in `frontend`; read the error in the terminal running `npm run dev`. |

**Docker:** create a `.env` next to `docker-compose.yml` with `JWT_SECRET=...` and `SUPER_ADMIN_PASSWORD=...`, run `docker compose up --build`. App on http://localhost:8080.

**Tests:** `cd backend && npm test` (tenant-isolation tests; downloads an in-memory mongod on first run).

## How multi-tenancy works (Phase 3)
1. Every company has a `Tenant` (`TEN001`, `TEN002`, …). Every tenant-owned collection has `tenantId`.
2. `protect` middleware verifies JWT, user status, token version, token↔tenant match, tenant `active`, and plan expiry, then runs the request inside an `AsyncLocalStorage` tenant context.
3. `src/plugins/tenantPlugin.js` is applied to every tenant model. With a context active it auto-injects `tenantId` into find/update/delete/count/aggregate, stamps it on create, strips any `tenantId` from updates, and blocks cross-tenant saves. A forgotten filter in a controller cannot leak data.
4. Uploaded files live in `uploads/<tenantId>/` with random names; downloads are permission-checked and path-jailed to the tenant folder.
5. Super admin requests run with no tenant context and only reach `/api/platform/*`.

## Roles vs designations
Designations (the 50 sample titles, editable per company) are plain data. **Permissions come from roles** (`company_admin, ceo, hr, dept_head, manager, team_leader, employee`) plus optional per-user extra permissions — see `backend/src/constants/permissions.js`. A "Team Leader" designation grants nothing by itself. Managers, team leaders and department heads are scoped to their reporting chain (department for HODs).

## Module map (development plan → code)
| Phase | Where |
|---|---|
| 1 DB design | `backend/src/models/*` |
| 2 Auth | `controllers/auth.controller.js` (register company, login, refresh rotation, sessions, lockout) |
| 3 Isolation | `plugins/tenantPlugin.js`, `middleware/auth.js`, `context.js` |
| 4 Dashboards | `frontend/src/pages/Dashboard.jsx`, `pages/superadmin/*` |
| 5–6 Org | `employee.controller.js`, `company.controller.js`, `pages/Org.jsx` (hierarchy tree, departments, designations, teams) |
| 7 HRMS | `attendance|leave|payroll|hr.controller.js`, `pages/Hr.jsx` (attendance + corrections, leave + balances + calendar, recruitment + interviews, onboarding, payroll + payslips + CSV, performance, documents, exit, HR requests) |
| 8 Projects | `work.controller.js`, `pages/Work.jsx` |
| 9 Subscriptions | `subscription.controller.js`, plan module gating (`requireModule`), employee limits, invoices |
| 10 Notifications/Reports | `utils/notify.js` + `socket.js`, `report.controller.js` |
| 11 Security | helmet, rate limits, Mongo-operator sanitizer, zod validation, bcrypt(12), audit logs, upload whitelist, tests |

## Security checklist implemented
JWT access (30m) + rotating hashed refresh tokens · bcrypt cost 12 · account lockout · password policy · token versioning (role change/reset/deactivate force re-login) · RBAC on every route · tenant plugin · input whitelisting on CRUD · zod on auth/employee/platform inputs · helmet · CORS allow-list · rate limiting · upload type/size limits + random filenames · CSV-injection guard · audit trail for sensitive actions.

## Hierarchy, tasks, teams, approvals (v3)
- **Hierarchy:** Super Admin → Company Admin → HR → Team Leader → Employee. Rules live in `backend/src/policies.js` (pure, unit-tested) and are enforced in controllers; the UI only mirrors them.
- **Tasks** (`/tasks`, module `tasks`): Company Admin → HR (Incoming Tasks) → Team Leader (Received Tasks) → Employee (My Tasks). Transfers keep title, description, deadline, priority and attachments; every step is stored in `Task.history`. Employees submit work for review; the assigner approves or returns it.
- **Password resets:** one service (`utils/passwordReset.js`) used by employee and platform APIs. Allowed targets: Super Admin → all, Company Admin → everyone in the company, HR → Team Leaders and Employees, Team Leader → employees of own team only when *Company settings → Allow Team Leaders to reset passwords* is on. Allowed and denied attempts are written to the audit log (`reset_password`, `reset_password_denied`).
- **Teams** (`/teams`, HR `teams.manage`): name, description, department, one Team Leader, min. 2 employees at creation, add/remove members, change leader, full history, details page `/teams/:id`.
- **Subscription approvals:** `POST /subscription/request` creates a `pending` Invoice record. `POST /platform/invoices/:id/approve|reject` (Super Admin only) is atomic and duplicate-safe (unique partial indexes on transaction ID).
- **Tests:** `cd backend && npm install && npm test` (policy unit tests plus a five-role integration workflow using mongodb-memory-server).

## v3.2 changes
- **Tasks and Projects are core features.** They are no longer blocked by a plan's module list (before, a Free-plan company got "module not in plan" errors on Projects). They only stop when the subscription has expired.
- **Multi-team employees:** `User.teams[]` holds every team (`User.team` mirrors the first one). Adding an employee to a team never removes them from another. A one-time migration (`migration:multi-team`) fills `teams` from the old `team` field on first start.
- **Projects:** project page `/projects/:id` with Overview, Tasks (create and track tasks inside a project) and Members tabs. Any project member can add more people (`POST /projects/:id/members`); only the manager, creator or admins can remove them or edit/delete the project. HR and Team Leaders can now create projects. Project members can view and discuss the tasks of their project.
- **Task progress:** the holder can add a short note with each progress update, which is posted to the task discussion and notifies the assigner. The discussion is now a chat-style thread.
- **UI:** stronger glass design (aurora background, frosted cards, gradient buttons), footer, and a Ctrl/Cmd+K quick-navigation palette.

## Upgrading an existing database
No new environment variables. On start the backend adds the `tasks` module to the default plans (one-time migration) and creates the new Invoice indexes. If you have old Invoice documents with the same `transactionId`, drop the conflicting index or clean the data. Custom plans need the `tasks` module ticked in Super Admin → Plans. Set payment instructions in Super Admin → Settings.

## Known limitations / next steps
- **No payment gateway is integrated.** Paid plans use a manual flow: the Company Admin submits a *pending* request (transaction ID + proof), and only the Super Admin can approve it (`/sa/approvals`). Nothing activates automatically. To add Razorpay/Stripe later, create the order server-side, mark the request paid only from a signature-verified webhook, and reuse the same atomic approval claim.
- Temporary passwords are shown once in the UI; there is no email sending or forgot-password flow yet (add Nodemailer/SES).
- Tokens are stored in `localStorage` for simplicity; for stricter XSS posture move the refresh token to an httpOnly cookie.
- Leave policy UI for creating leave types is minimal (API: `/api/leave/types`).
- The code was syntax-checked but this archive was produced without network access, so `npm install`, the test suite and a live run are the first thing to do on your machine.

---

## v4 — new modules

**New dependencies — run `npm install` in both `backend/` (nodemailer, web-push) and `frontend/` (qrcode).** Both backend packages are only loaded when SMTP / VAPID env vars are set. See `backend/.env.example` for the optional variables.

| Area | What you get | Where |
|---|---|---|
| Self-service portal | profile, payslips + PDF, tax documents, attendance/leave, task dashboard, profile-correction requests (HR applies them) | **My Portal** |
| HR analytics | attendance & payroll trends, department performance, turnover, productivity, auto-generated monthly insights/report | **Analytics** |
| Smart attendance | office / GPS-geofence / QR / work-from-home, breaks, late & overtime, regularization, rotating daily office QR, biometric punch API | **Attendance** |
| AI HR assistant | policy Q&A, leave/payroll/attendance answers (own data only), JD / task / performance summary / HR report generators | **AI Assistant** |
| Messaging | 1:1, groups, department & team channels, file sharing, read receipts, online status (Socket.IO) | **Messages** |
| Payroll | auto overtime, bonus/incentive/deduction adjustments, payslip PDF, payment history | **Payroll / Payslips** |
| Onboarding / offboarding | joining form, document verification, offer & appointment letter PDFs, exit interview, department clearance, asset-return gate | **Joining, Onboarding, Offer Letters, Resignation** |
| Assets | inventory, assign/return, maintenance log, history, reports; exit blocked while assets are held | **Assets / My Assets** |
| Expenses | claims + receipts, multi-level approval chain (workflow-rule driven), reimbursement tracking | **Expenses** |
| Learning | courses, assignment, lessons, server-graded quizzes, completion tracking, PDF certificates | **Learning / Learning Admin** |
| Helpdesk | categories, priority, assignment (auto-routing rules), comments, attachments, resolution time | **Helpdesk** |
| Recognition | peer kudos, badges, employee of the month, points, department leaderboard | **Recognition** |
| Projects | Kanban drag-and-drop, Gantt, milestones, dependencies (enforced), recurring tasks, timesheets, budget & costs, calendar, workload, public client portal link | **Projects**, Calendar, Timesheets, Workload |
| SaaS | multi-branch, workflow rule builder, API keys & webhooks (Slack / Teams / generic HMAC), notification preferences + reminders, English/Hindi/Kannada, installable PWA | Branches, Workflows, Integrations, Preferences |

### Honest notes
* Google Workspace / accounting / Teams are integrated through **webhooks and API keys**, not native OAuth connectors.
* Language switching translates navigation, page titles and form labels; other text falls back to English.
* The workflow builder covers **expense approvals and ticket routing**. Leave approvals still use the built-in manager/HR policy.
* Email/push need SMTP/VAPID configuration. In-app notifications always work. Task due-date reminders run every 15 minutes on the API process.
* PWA service worker is registered in production builds only (`npm run build`).
* Biometric devices call `POST /api/integrations/biometric/punch` with header `x-api-key` and body `{ "employeeId": "EMP-0001" }`.

### New API surface (all tenant-scoped; permissions enforced server-side)
`/portal/me`, `/reports/analytics`, `/workload`, `/me/preferences`, `/me/push/*`, `/branches`, `/assets`, `/recognition`, `/expenses`, `/workflow/rules`, `/learning/*`, `/chat/*`, `/ai/*`, `/helpdesk` (+ `/hr-requests` aliases), `/payroll/adjustments|history|:id/pdf`, `/attendance/break/*|qr`, `/projects/:id/milestones|finance|budget|costs|client-link`, `/projects/calendar`, `/timesheets`, `/integrations/*`, `/onboarding/me/*`, `/exit/:id/interview|clearance`, `/recruitment/candidates/:id/offer|letter`, public: `/public/projects/:token`, `/integrations/biometric/punch`.
