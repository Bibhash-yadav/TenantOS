const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Course, Enrollment, User, Counter } = require('../models');
const { notify } = require('../utils/notify');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const buildPdf = require('../utils/pdf');

const F = ['title', 'description', 'category', 'skill', 'durationMin', 'lessons', 'quiz', 'passMark', 'mandatory', 'active'];
const strip = (c) => { const o = c.toObject ? c.toObject() : c; if (o.quiz) o.quiz = o.quiz.map(({ answer, ...q }) => q); return o; };   // quiz answers never leave the server

exports.list = asyncHandler(async (req, res) => {
  const mgr = req.user.can(P.LMS_MANAGE);
  const courses = await Course.find(mgr ? {} : { active: true }).sort('-createdAt');
  const enr = await Enrollment.find({ user: req.user._id });
  const em = Object.fromEntries(enr.map((e) => [String(e.course), e]));
  res.json(courses.map((c) => ({ ...(mgr ? c.toObject() : strip(c)), enrollment: em[String(c._id)] || null })));
});
exports.get = asyncHandler(async (req, res) => {
  const c = await Course.findById(req.params.id); if (!c) throw new ApiError(404, 'Course not found');
  const mgr = req.user.can(P.LMS_MANAGE);
  if (!mgr && !c.active) throw new ApiError(404, 'Course not found');
  res.json({ course: mgr ? c : strip(c), enrollment: await Enrollment.findOne({ course: c._id, user: req.user._id }) });
});
const clean = (b) => {
  const o = {}; F.forEach((k) => { if (b[k] !== undefined) o[k] = b[k]; });
  if (o.quiz) o.quiz = o.quiz.filter((q) => q.q && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(+q.answer) && +q.answer >= 0 && +q.answer < q.options.length).map((q) => ({ q: String(q.q), options: q.options.map(String), answer: +q.answer }));
  if (o.lessons) o.lessons = o.lessons.filter((l) => l.title).map((l) => ({ title: String(l.title), content: l.content, url: l.url }));
  if (o.passMark != null) o.passMark = Math.min(100, Math.max(1, +o.passMark || 60));
  return o;
};
exports.save = asyncHandler(async (req, res) => {
  const body = clean(req.body);
  if (!req.params.id && !body.title) throw new ApiError(400, 'Title is required');
  const c = req.params.id ? await Course.findByIdAndUpdate(req.params.id, { $set: body }, { new: true }) : await Course.create({ ...body, createdBy: req.user._id });
  if (!c) throw new ApiError(404, 'Course not found');
  audit(req, req.params.id ? 'update' : 'create', 'Course', c._id); res.status(req.params.id ? 200 : 201).json(c);
});
exports.remove = asyncHandler(async (req, res) => {
  if (await Enrollment.countDocuments({ course: req.params.id })) { await Course.updateOne({ _id: req.params.id }, { active: false }); return res.json({ message: 'Course has enrollments, so it was archived instead of deleted' }); }
  await Course.deleteOne({ _id: req.params.id }); audit(req, 'delete', 'Course', req.params.id); res.json({ message: 'Course deleted' });
});
exports.assign = asyncHandler(async (req, res) => {
  const c = await Course.findById(req.params.id); if (!c) throw new ApiError(404, 'Course not found');
  const { userIds, department, all, dueDate } = req.body;
  const q = { status: 'active' };
  if (all) { /* everyone */ } else if (department) q.department = department; else if (Array.isArray(userIds) && userIds.length) q._id = { $in: userIds }; else throw new ApiError(400, 'Choose employees, a department or everyone');
  const users = await User.find(q).select('_id'); let added = 0;
  for (const u of users) {
    const r = await Enrollment.updateOne({ course: c._id, user: u._id }, { $setOnInsert: { course: c._id, user: u._id, assignedBy: req.user._id, dueDate: dueDate || undefined } }, { upsert: true });
    if (r.upsertedCount) { added++; notify(u._id, { title: 'New training assigned', message: c.title, type: 'lms', link: '/learning' }); }
  }
  audit(req, 'assign', 'Course', c._id, { added }); res.json({ assigned: added });
});
exports.enroll = asyncHandler(async (req, res) => {   // self-enrol
  const c = await Course.findOne({ _id: req.params.id, active: true }); if (!c) throw new ApiError(404, 'Course not found');
  await Enrollment.updateOne({ course: c._id, user: req.user._id }, { $setOnInsert: { course: c._id, user: req.user._id } }, { upsert: true });
  res.json(await Enrollment.findOne({ course: c._id, user: req.user._id }));
});
const recompute = (c, e) => {
  const total = (c.lessons?.length || 0) + (c.quiz?.length ? 1 : 0) || 1;
  const done = e.completedLessons.length + (e.passed ? 1 : 0) * (c.quiz?.length ? 1 : 0);
  e.progress = Math.min(100, Math.round((done / total) * 100));
  const lessonsDone = e.completedLessons.length >= (c.lessons?.length || 0);
  if (lessonsDone && (!c.quiz?.length || e.passed)) { e.progress = 100; if (e.status !== 'completed') { e.status = 'completed'; e.completedAt = new Date(); } }
  else e.status = e.progress > 0 ? 'in_progress' : 'assigned';
};
const myEnrollment = async (req) => {
  const e = await Enrollment.findOne({ course: req.params.id, user: req.user._id }); if (!e) throw new ApiError(400, 'Enrol in this course first');
  const c = await Course.findById(req.params.id); return { e, c };
};
exports.completeLesson = asyncHandler(async (req, res) => {
  const { e, c } = await myEnrollment(req); const i = +req.body.index;
  if (!Number.isInteger(i) || i < 0 || i >= (c.lessons?.length || 0)) throw new ApiError(400, 'Invalid lesson');
  if (!e.completedLessons.includes(i)) e.completedLessons.push(i);
  recompute(c, e); await finalize(e, c); await e.save(); res.json(e);
});
exports.submitQuiz = asyncHandler(async (req, res) => {
  const { e, c } = await myEnrollment(req);
  if (!c.quiz?.length) throw new ApiError(400, 'This course has no assessment');
  const ans = req.body.answers || [];
  const correct = c.quiz.reduce((n, q, i) => n + (Number(ans[i]) === q.answer ? 1 : 0), 0);   // graded on the server
  const score = Math.round((correct / c.quiz.length) * 100);
  e.attempts += 1; e.score = Math.max(e.score || 0, score); if (score >= c.passMark) e.passed = true;
  recompute(c, e); await finalize(e, c); await e.save();
  res.json({ score, passed: score >= c.passMark, correct, total: c.quiz.length, enrollment: e });
});
async function finalize(e, c) {
  if (e.status === 'completed' && !e.certificateNo) e.certificateNo = `CERT-${String(await Counter.next(`${e.tenantId}:cert`)).padStart(5, '0')}`;
}
exports.mine = asyncHandler(async (req, res) => res.json(await Enrollment.find({ user: req.user._id }).populate('course', 'title category skill durationMin mandatory').sort('-updatedAt')));
exports.certificate = asyncHandler(async (req, res) => {
  const e = await Enrollment.findOne({ _id: req.params.id, user: req.user._id, status: 'completed' }).populate('course', 'title skill');
  if (!e || !e.certificateNo) throw new ApiError(404, 'Certificate not available');
  const t = req.tenant.name;
  const ops = [
    { t: 'rect', x: 30, y: 30, w: 535, h: 782, fill: [0.97, 0.97, 1] }, { t: 'line', x1: 45, y1: 45, x2: 550, y2: 45, w: 2 }, { t: 'line', x1: 45, y1: 797, x2: 550, y2: 797, w: 2 },
    { t: 'text', x: 150, y: 700, s: 'CERTIFICATE OF COMPLETION', size: 22, bold: true, color: [0.2, 0.2, 0.6] },
    { t: 'text', x: 210, y: 640, s: 'This is to certify that', size: 13 },
    { t: 'text', x: 100, y: 590, s: req.user.name, size: 28, bold: true },
    { t: 'text', x: 170, y: 540, s: 'has successfully completed the course', size: 13 },
    { t: 'text', x: 80, y: 495, s: e.course.title, size: 20, bold: true, color: [0.2, 0.2, 0.6] },
    { t: 'text', x: 80, y: 450, s: `Score: ${e.score ?? 'n/a'}%   Completed: ${new Date(e.completedAt).toDateString()}`, size: 12 },
    { t: 'text', x: 80, y: 120, s: `${t}`, size: 14, bold: true }, { t: 'text', x: 80, y: 100, s: `Certificate No: ${e.certificateNo}`, size: 10 },
  ];
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${e.certificateNo}.pdf"`);
  res.send(buildPdf([ops]));
});
exports.report = asyncHandler(async (req, res) => {
  const enr = await Enrollment.find().populate('user', 'name employeeId department').populate('course', 'title mandatory');
  const bySkill = {}; (await Course.find()).forEach(() => {});
  const per = {}; enr.forEach((e) => { const k = e.course?.title || '—'; const x = (per[k] ||= { course: k, assigned: 0, completed: 0 }); x.assigned++; if (e.status === 'completed') x.completed++; });
  res.json({ totalEnrollments: enr.length, completed: enr.filter((e) => e.status === 'completed').length, overdue: enr.filter((e) => e.status !== 'completed' && e.dueDate && e.dueDate < new Date()).length, courses: Object.values(per),
    rows: enr.map((e) => ({ _id: e._id, user: e.user?.name, course: e.course?.title, status: e.status, progress: e.progress, score: e.score, dueDate: e.dueDate })) });
});
