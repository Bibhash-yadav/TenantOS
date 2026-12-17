// AI HR Assistant. With ANTHROPIC_API_KEY set it uses Claude; otherwise a deterministic rule/template engine answers
// from the company's policies and the REQUESTING USER'S OWN data. It never exposes other employees' private data.
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const M = require('../models');
const { P } = require('../constants/permissions');
const { inScope } = require('../utils/scope');
const { todayStr } = require('../utils/dates');
const insights = require('./insights.controller');

const DEFAULT_POLICIES = [
  { title: 'Working hours', content: 'Standard working hours start at the configured office start time. Check-ins after the grace period are marked late; fewer than the half-day minutes worked is counted as a half day.' },
  { title: 'Leave policy', content: 'Apply for leave in the Leave section. Requests need approval from your manager / HR. Paid leave types do not reduce salary; unpaid leave causes loss of pay.' },
  { title: 'Payroll', content: 'Salary is processed monthly. Payslips appear in the Payslips section once paid. Overtime and bonuses are added by HR before payroll processing.' },
  { title: 'Expense reimbursement', content: 'Submit claims with receipts in Expenses. Claims go through manager and HR approval before reimbursement.' },
  { title: 'Resignation', content: 'Submit resignation under Exit. Notice period applies; all assets must be returned and clearance completed before your last working day.' },
];
const STOP = new Set('the a an is are to of for my me i what how do does can in on and or with at be it this that about your our please tell show'.split(' '));
const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));

async function policies(req) { return [...(req.tenant.knowledge?.length ? req.tenant.knowledge : []), ...DEFAULT_POLICIES]; }
function searchPolicies(list, q) {
  const qw = words(q); if (!qw.length) return [];
  return list.map((p) => { const t = words(p.title + ' ' + p.content); const s = qw.reduce((n, w) => n + (t.includes(w) ? 1 : 0) + (words(p.title).includes(w) ? 2 : 0), 0); return { p, s }; }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 2).map((x) => x.p);
}
async function myFacts(req) {
  const year = new Date().getFullYear(), ym = todayStr().slice(0, 7);
  const [bal, slip, att, tasks] = await Promise.all([
    M.LeaveBalance.find({ user: req.user._id, year }).populate('leaveType', 'name'),
    M.Payslip.findOne({ user: req.user._id, status: 'paid' }).sort('-month'),
    M.Attendance.find({ user: req.user._id, date: new RegExp('^' + ym) }),
    M.Task.find({ assignee: req.user._id, status: { $ne: 'done' } }).select('title dueDate'),
  ]);
  return { bal, slip, att, tasks };
}
async function callLlm(system, prompt) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key || typeof fetch !== 'function') return null;
  try {
    const r = await fetch(process.env.AI_BASE_URL || 'https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-sonnet-5-5', max_tokens: 900, system, messages: [{ role: 'user', content: prompt }] }), signal: AbortSignal.timeout(25000) });
    if (!r.ok) return null; const j = await r.json(); return j.content?.map((c) => c.text).join('') || null;
  } catch { return null; }
}
const SYSTEM = 'You are the HR assistant of a company using TenantOS. Answer briefly and only from the supplied policies and the employee\'s own data. If the answer is not there, say you are not sure and suggest raising a helpdesk ticket. Never reveal other employees\' data.';

exports.chat = asyncHandler(async (req, res) => {
  const q = String(req.body.message || '').trim(); if (!q) throw new ApiError(400, 'Ask a question');
  if (q.length > 1000) throw new ApiError(400, 'Question too long');
  const [pol, f] = await Promise.all([policies(req), myFacts(req)]);
  const hits = searchPolicies(pol, q);
  const lower = q.toLowerCase(); const parts = []; const sources = [];
  if (/leave|vacation|holiday|time off/.test(lower)) { parts.push(f.bal.length ? 'Your leave balance: ' + f.bal.map((b) => `${b.leaveType?.name}: ${b.allocated - b.used} of ${b.allocated} days left`).join('; ') + '.' : 'No leave balance is set up for you yet.'); sources.push('Your leave balances'); }
  if (/salary|payslip|payroll|pay slip|net pay|ctc/.test(lower)) { parts.push(f.slip ? `Your latest paid payslip is ${f.slip.month}: net pay ${f.slip.net} (gross ${f.slip.gross}). Download it from Payslips.` : 'No paid payslip is available yet.'); sources.push('Your payslips'); }
  if (/attendance|late|present|absent|check.?in/.test(lower)) { const c = (s) => f.att.filter((a) => a.status === s).length; parts.push(`This month you have ${c('present')} present, ${c('late')} late, ${c('half_day')} half-day and ${c('absent')} absent days.`); sources.push('Your attendance'); }
  if (/task|pending|due|work/.test(lower) && /my|due|pending|todo|tasks/.test(lower)) { parts.push(f.tasks.length ? `You have ${f.tasks.length} open task(s). Next: ${f.tasks.slice(0, 3).map((t) => t.title).join(', ')}.` : 'You have no open tasks.'); sources.push('Your tasks'); }
  hits.forEach((h) => { parts.push(`${h.title}: ${h.content}`); sources.push(`Policy: ${h.title}`); });
  const context = parts.join('\n');
  const llm = await callLlm(SYSTEM, `Company policies:\n${pol.map((p) => `- ${p.title}: ${p.content}`).join('\n')}\n\nEmployee's own data:\n${context || 'n/a'}\n\nQuestion: ${q}`);
  const answer = llm || (parts.length ? parts.join('\n\n') : "I couldn't find this in the company policies. Try rephrasing, or raise a ticket in the Helpdesk and HR will help.");
  res.json({ answer, sources, engine: llm ? 'llm' : 'rules' });
});

const GEN = {
  job_description: (b) => `# ${b.title || 'Role'}${b.department ? ` — ${b.department}` : ''}\n\n**Location:** ${b.location || 'TBD'}  |  **Type:** ${b.employmentType || 'Full-time'}  |  **Experience:** ${b.experience || '2+ years'}\n\n## About the role\nWe are looking for a ${b.title || 'team member'} to join ${b.department || 'our team'} and help us deliver high-quality results.\n\n## Responsibilities\n- Own and deliver core ${b.title || 'role'} work end to end\n- Collaborate with cross-functional teams\n- Improve processes and share knowledge\n- Report progress and risks proactively\n\n## Requirements\n- ${b.experience || '2+ years'} of relevant experience\n${(b.skills ? String(b.skills).split(',') : ['Strong communication', 'Problem solving']).map((s) => `- ${s.trim()}`).join('\n')}\n\n## Benefits\n- Competitive pay, learning budget, flexible work`,
  task_description: (b) => `**Objective:** ${b.title || 'Task'}\n\n**Context:** ${b.context || 'Describe why this task matters.'}\n\n**Deliverables**\n- Completed ${b.title || 'work'} meeting the acceptance criteria\n- Short progress note on completion\n\n**Acceptance criteria**\n- Reviewed and approved by the assigner\n- Documented where relevant\n\n**Suggested steps**\n1. Clarify scope and constraints\n2. Plan and estimate\n3. Execute and update progress %\n4. Submit work for review`,
};
exports.generate = asyncHandler(async (req, res) => {
  const { kind } = req.body; const b = req.body.input || {};
  let text, prompt;
  if (kind === 'job_description') { if (!req.user.can(P.RECRUITMENT_MANAGE)) throw new ApiError(403, 'Forbidden'); text = GEN.job_description(b); prompt = `Write a job description in markdown. Details: ${JSON.stringify(b)}`; }
  else if (kind === 'task_description') { if (!req.user.can(P.TASKS_ASSIGN)) throw new ApiError(403, 'Forbidden'); text = GEN.task_description(b); prompt = `Write a clear task description with objective, deliverables, acceptance criteria and steps. Details: ${JSON.stringify(b)}`; }
  else if (kind === 'performance_summary') {
    const uid = b.user || req.user._id;
    if (String(uid) !== String(req.user._id) && !(await inScope(req.user, uid)) ) throw new ApiError(403, 'Forbidden');
    const [u, rv, tasks, goals, rec] = await Promise.all([M.User.findById(uid).select('name'), M.Review.find({ user: uid }).sort('-createdAt').limit(4), M.Task.find({ assignee: uid }).select('status dueDate completedAt'), M.Goal.find({ user: uid }), M.Recognition.countDocuments({ to: uid })]);
    if (!u) throw new ApiError(404, 'Employee not found');
    const done = tasks.filter((t) => t.status === 'done'), onTime = done.filter((t) => !t.dueDate || t.completedAt <= t.dueDate);
    const avg = rv.length ? (rv.reduce((s, r) => s + r.rating, 0) / rv.length).toFixed(1) : null;
    text = `**Performance summary — ${u.name}**\n\n- Reviews: ${rv.length ? `${rv.length} recent, average rating ${avg}/5` : 'none yet'}\n- Tasks: ${done.length}/${tasks.length} completed, ${onTime.length} on time (${done.length ? Math.round((onTime.length / done.length) * 100) : 0}%)\n- Goals: ${goals.filter((g) => g.status === 'completed').length}/${goals.length} completed\n- Recognitions received: ${rec}\n${rv[0]?.strengths ? `- Strengths noted: ${rv[0].strengths}\n` : ''}${rv[0]?.improvements ? `- Areas to improve: ${rv[0].improvements}\n` : ''}`;
    prompt = `Write a concise, balanced performance summary (max 120 words) from this data:\n${text}`;
  } else if (kind === 'hr_report') {
    if (!req.user.can(P.REPORTS_VIEW)) throw new ApiError(403, 'Forbidden');
    const fake = { json: (d) => { text = `**Monthly HR report — ${todayStr().slice(0, 7)}**\n\n- Active headcount: ${d.headcount.active}\n${d.insights.map((i) => `- ${i}`).join('\n')}\n- Task throughput (last month): ${d.productivity.at(-1)?.tasksCompleted ?? 0} tasks completed`; } };
    await insights.analytics.handler?.(req, fake) ?? await new Promise((ok, no) => insights.analytics(req, fake, (e) => (e ? no(e) : ok())));
    prompt = `Turn this into a short executive HR report with recommendations:\n${text}`;
  } else throw new ApiError(400, 'Unknown generator');
  const llm = await callLlm('You write crisp HR documents. Use markdown.', prompt);
  res.json({ text: llm || text, engine: llm ? 'llm' : 'template' });
});
exports.knowledge = asyncHandler(async (req, res) => res.json({ items: req.tenant.knowledge || [], defaults: DEFAULT_POLICIES, llm: !!process.env.ANTHROPIC_API_KEY }));
exports.saveKnowledge = asyncHandler(async (req, res) => {
  const items = (Array.isArray(req.body.items) ? req.body.items : []).filter((i) => i.title && i.content).slice(0, 100).map((i) => ({ title: String(i.title).slice(0, 120), content: String(i.content).slice(0, 4000) }));
  await M.Tenant.updateOne({ _id: req.user.tenantId }, { $set: { knowledge: items } });
  require('../utils/audit')(req, 'update', 'Knowledge', null, { count: items.length }); res.json({ items });
});
