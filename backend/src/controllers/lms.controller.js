
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Course, Enrollment, User, Counter } = require('../models');
const { notify } = require('../utils/notify');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const buildPdf = require('../utils/pdf');

const F = [
  'title',
  'description',
  'category',
  'skill',
  'durationMin',
  'lessons',
  'quiz',
  'passMark',
  'mandatory',
  'active'
];

const strip = (c) => {
  const o = c.toObject ? c.toObject() : c;
  if (o.quiz) {
    o.quiz = o.quiz.map(({ answer, ...q }) => q);
  }
  return o;
};

// Remove unsafe or excessive text before adding it to PDF content.
const pdfText = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const formatDate = (value) => {
  if (!value) return 'Not available';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Not available';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
};

// Approximate centered positioning for the standard Helvetica PDF font.
const centeredText = (text, y, size, options = {}) => {
  const value = pdfText(text, 150);
  const estimatedWidth = value.length * size * 0.48;

  return {
    t: 'text',
    x: Math.max(45, (595 - estimatedWidth) / 2),
    y,
    s: value,
    size,
    ...options
  };
};

exports.list = asyncHandler(async (req, res) => {
  const mgr = req.user.can(P.LMS_MANAGE);

  const courses = await Course.find(
    mgr ? {} : { active: true }
  ).sort('-createdAt');

  const enr = await Enrollment.find({
    user: req.user._id
  });

  const em = Object.fromEntries(
    enr.map((e) => [String(e.course), e])
  );

  res.json(
    courses.map((c) => ({
      ...(mgr ? c.toObject() : strip(c)),
      enrollment: em[String(c._id)] || null
    }))
  );
});

exports.get = asyncHandler(async (req, res) => {
  const c = await Course.findById(req.params.id);

  if (!c) throw new ApiError(404, 'Course not found');

  const mgr = req.user.can(P.LMS_MANAGE);

  if (!mgr && !c.active) {
    throw new ApiError(404, 'Course not found');
  }

  res.json({
    course: mgr ? c : strip(c),
    enrollment: await Enrollment.findOne({
      course: c._id,
      user: req.user._id
    })
  });
});

const clean = (b) => {
  const o = {};

  F.forEach((k) => {
    if (b[k] !== undefined) o[k] = b[k];
  });

  if (o.quiz) {
    o.quiz = o.quiz
      .filter(
        (q) =>
          q.q &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          Number.isInteger(+q.answer) &&
          +q.answer >= 0 &&
          +q.answer < q.options.length
      )
      .map((q) => ({
        q: String(q.q),
        options: q.options.map(String),
        answer: +q.answer
      }));
  }

  if (o.lessons) {
    o.lessons = o.lessons
      .filter((l) => l.title)
      .map((l) => ({
        title: String(l.title),
        content: l.content,
        url: l.url
      }));
  }

  if (o.passMark != null) {
    o.passMark = Math.min(
      100,
      Math.max(1, +o.passMark || 60)
    );
  }

  return o;
};

exports.save = asyncHandler(async (req, res) => {
  const body = clean(req.body);

  if (!req.params.id && !body.title) {
    throw new ApiError(400, 'Title is required');
  }

  const c = req.params.id
    ? await Course.findByIdAndUpdate(
        req.params.id,
        { $set: body },
        { new: true }
      )
    : await Course.create({
        ...body,
        createdBy: req.user._id
      });

  if (!c) throw new ApiError(404, 'Course not found');

  audit(
    req,
    req.params.id ? 'update' : 'create',
    'Course',
    c._id
  );

  res
    .status(req.params.id ? 200 : 201)
    .json(c);
});

exports.remove = asyncHandler(async (req, res) => {
  if (
    await Enrollment.countDocuments({
      course: req.params.id
    })
  ) {
    await Course.updateOne(
      { _id: req.params.id },
      { active: false }
    );

    return res.json({
      message:
        'Course has enrollments, so it was archived instead of deleted'
    });
  }

  await Course.deleteOne({
    _id: req.params.id
  });

  audit(req, 'delete', 'Course', req.params.id);

  res.json({
    message: 'Course deleted'
  });
});

exports.assign = asyncHandler(async (req, res) => {
  const c = await Course.findById(req.params.id);

  if (!c) throw new ApiError(404, 'Course not found');

  const { userIds, department, all, dueDate } = req.body;

  const q = { status: 'active' };

  if (all) {
    // Everyone in the current tenant.
  } else if (department) {
    q.department = department;
  } else if (Array.isArray(userIds) && userIds.length) {
    q._id = { $in: userIds };
  } else {
    throw new ApiError(
      400,
      'Choose employees, a department or everyone'
    );
  }

  const users = await User.find(q).select('_id');

  let added = 0;

  for (const u of users) {
    const r = await Enrollment.updateOne(
      {
        course: c._id,
        user: u._id
      },
      {
        $setOnInsert: {
          course: c._id,
          user: u._id,
          assignedBy: req.user._id,
          dueDate: dueDate || undefined
        }
      },
      { upsert: true }
    );

    if (r.upsertedCount) {
      added++;

      notify(u._id, {
        title: 'New training assigned',
        message: c.title,
        type: 'lms',
        link: '/learning'
      });
    }
  }

  audit(req, 'assign', 'Course', c._id, { added });

  res.json({ assigned: added });
});

exports.enroll = asyncHandler(async (req, res) => {
  const c = await Course.findOne({
    _id: req.params.id,
    active: true
  });

  if (!c) throw new ApiError(404, 'Course not found');

  await Enrollment.updateOne(
    {
      course: c._id,
      user: req.user._id
    },
    {
      $setOnInsert: {
        course: c._id,
        user: req.user._id
      }
    },
    { upsert: true }
  );

  res.json(
    await Enrollment.findOne({
      course: c._id,
      user: req.user._id
    })
  );
});

const recompute = (c, e) => {
  const total =
    (c.lessons?.length || 0) +
    (c.quiz?.length ? 1 : 0) ||
    1;

  const done =
    e.completedLessons.length +
    (e.passed ? 1 : 0) * (c.quiz?.length ? 1 : 0);

  e.progress = Math.min(
    100,
    Math.round((done / total) * 100)
  );

  const lessonsDone =
    e.completedLessons.length >=
    (c.lessons?.length || 0);

  if (lessonsDone && (!c.quiz?.length || e.passed)) {
    e.progress = 100;

    if (e.status !== 'completed') {
      e.status = 'completed';
      e.completedAt = new Date();
    }
  } else {
    e.status = e.progress > 0
      ? 'in_progress'
      : 'assigned';
  }
};

const myEnrollment = async (req) => {
  const e = await Enrollment.findOne({
    course: req.params.id,
    user: req.user._id
  });

  if (!e) {
    throw new ApiError(
      400,
      'Enrol in this course first'
    );
  }

  const c = await Course.findById(req.params.id);

  if (!c) throw new ApiError(404, 'Course not found');

  return { e, c };
};

exports.completeLesson = asyncHandler(async (req, res) => {
  const { e, c } = await myEnrollment(req);
  const i = +req.body.index;

  if (
    !Number.isInteger(i) ||
    i < 0 ||
    i >= (c.lessons?.length || 0)
  ) {
    throw new ApiError(400, 'Invalid lesson');
  }

  if (!e.completedLessons.includes(i)) {
    e.completedLessons.push(i);
  }

  recompute(c, e);
  await finalize(e, c);
  await e.save();

  res.json(e);
});

exports.submitQuiz = asyncHandler(async (req, res) => {
  const { e, c } = await myEnrollment(req);

  if (!c.quiz?.length) {
    throw new ApiError(
      400,
      'This course has no assessment'
    );
  }

  const ans = req.body.answers || [];

  const correct = c.quiz.reduce(
    (n, q, i) =>
      n + (Number(ans[i]) === q.answer ? 1 : 0),
    0
  );

  const score = Math.round(
    (correct / c.quiz.length) * 100
  );

  e.attempts += 1;
  e.score = Math.max(e.score || 0, score);

  if (score >= c.passMark) {
    e.passed = true;
  }

  recompute(c, e);
  await finalize(e, c);
  await e.save();

  res.json({
    score,
    passed: score >= c.passMark,
    correct,
    total: c.quiz.length,
    enrollment: e
  });
});

async function finalize(e, c) {
  if (
    e.status === 'completed' &&
    !e.certificateNo
  ) {
    e.certificateNo =
      `CERT-${String(
        await Counter.next(`${e.tenantId}:cert`)
      ).padStart(5, '0')}`;
  }
}

exports.mine = asyncHandler(async (req, res) => {
  res.json(
    await Enrollment.find({
      user: req.user._id
    })
      .populate(
        'course',
        'title category skill durationMin mandatory'
      )
      .sort('-updatedAt')
  );
});

/* =========================================================
   PREMIUM CERTIFICATE GENERATOR
   A4 portrait | Navy + Gold | Professional design
========================================================= */

exports.certificate = asyncHandler(async (req, res) => {
  const e = await Enrollment.findOne({
    _id: req.params.id,
    user: req.user._id,
    status: 'completed'
  }).populate('course', 'title skill durationMin');

  if (!e || !e.certificateNo) {
    throw new ApiError(
      404,
      'Certificate not available'
    );
  }

  const company = pdfText(
    req.tenant?.name || 'TenantOS',
    80
  );

  const employee = pdfText(
    req.user?.name || 'Employee',
    100
  );

  const course = pdfText(
    e.course?.title || 'Training Course',
    100
  );

  const certificateNo = pdfText(
    e.certificateNo,
    40
  );

  const completionDate = formatDate(
    e.completedAt
  );

  const issueDate = formatDate(new Date());

  const score =
    e.score !== undefined && e.score !== null
      ? `${e.score}%`
      : 'Not available';

  // Colors: Navy, gold, white and subtle grey.
  const navy = [0.08, 0.13, 0.25];
  const deepNavy = [0.04, 0.08, 0.17];
  const gold = [0.75, 0.59, 0.30];
  const lightGold = [0.91, 0.83, 0.65];
  const white = [1, 1, 1];
  const muted = [0.40, 0.44, 0.51];
  const lightBg = [0.97, 0.97, 0.95];

  const ops = [
    // Background
    {
      t: 'rect',
      x: 0,
      y: 0,
      w: 595,
      h: 842,
      fill: lightBg
    },

    // Main white certificate panel
    {
      t: 'rect',
      x: 27,
      y: 27,
      w: 541,
      h: 788,
      fill: white
    },

    // Outer border
    {
      t: 'rect',
      x: 27,
      y: 27,
      w: 541,
      h: 788,
      stroke: navy,
      lineWidth: 2
    },

    // Inner gold border
    {
      t: 'rect',
      x: 37,
      y: 37,
      w: 521,
      h: 768,
      stroke: gold,
      lineWidth: 1
    },

    // Top navy header
    {
      t: 'rect',
      x: 38,
      y: 680,
      w: 519,
      h: 124,
      fill: navy
    },

    // Header gold divider
    {
      t: 'line',
      x1: 38,
      y1: 679,
      x2: 557,
      y2: 679,
      w: 2,
      color: gold
    },

    // Company name
    centeredText(
      company.toUpperCase(),
      766,
      17,
      {
        bold: true,
        color: white
      }
    ),

    centeredText(
      'LEARNING & DEVELOPMENT',
      740,
      9,
      {
        color: lightGold
      }
    ),

    // Certificate heading
    centeredText(
      'CERTIFICATE',
      620,
      32,
      {
        bold: true,
        color: navy
      }
    ),

    centeredText(
      'OF COMPLETION',
      591,
      15,
      {
        bold: true,
        color: gold
      }
    ),

    // Decorative divider
    {
      t: 'line',
      x1: 185,
      y1: 565,
      x2: 410,
      y2: 565,
      w: 1.5,
      color: gold
    },

    centeredText(
      'THIS CERTIFICATE IS PROUDLY PRESENTED TO',
      527,
      10,
      {
        color: muted
      }
    ),

    // Employee name
    centeredText(
      employee,
      473,
      27,
      {
        bold: true,
        color: deepNavy
      }
    ),

    // Name underline
    {
      t: 'line',
      x1: 125,
      y1: 453,
      x2: 470,
      y2: 453,
      w: 1,
      color: lightGold
    },

    centeredText(
      'For successfully completing the training course',
      414,
      12,
      {
        color: muted
      }
    ),

    // Course title
    centeredText(
      course,
      372,
      19,
      {
        bold: true,
        color: navy
      }
    ),

    centeredText(
      'and demonstrating commitment to professional learning',
      340,
      11,
      {
        color: muted
      }
    ),

    // Achievement information card
    {
      t: 'rect',
      x: 78,
      y: 245,
      w: 439,
      h: 66,
      fill: [0.96, 0.96, 0.94]
    },

    {
      t: 'rect',
      x: 78,
      y: 245,
      w: 439,
      h: 66,
      stroke: lightGold,
      lineWidth: 0.8
    },

    // Score
    {
      t: 'text',
      x: 108,
      y: 285,
      s: 'ASSESSMENT SCORE',
      size: 8,
      bold: true,
      color: muted
    },

    {
      t: 'text',
      x: 108,
      y: 260,
      s: pdfText(score, 15),
      size: 16,
      bold: true,
      color: navy
    },

    // Completion date
    {
      t: 'text',
      x: 300,
      y: 285,
      s: 'COMPLETION DATE',
      size: 8,
      bold: true,
      color: muted
    },

    {
      t: 'text',
      x: 300,
      y: 260,
      s: pdfText(completionDate, 30),
      size: 11,
      bold: true,
      color: navy
    },

    // Bottom signature area
    {
      t: 'line',
      x1: 95,
      y1: 165,
      x2: 245,
      y2: 165,
      w: 1,
      color: navy
    },

    {
      t: 'text',
      x: 95,
      y: 146,
      s: 'AUTHORIZED SIGNATORY',
      size: 8,
      bold: true,
      color: navy
    },

    {
      t: 'text',
      x: 95,
      y: 131,
      s: company,
      size: 9,
      color: muted
    },

    {
      t: 'line',
      x1: 350,
      y1: 165,
      x2: 500,
      y2: 165,
      w: 1,
      color: navy
    },

    {
      t: 'text',
      x: 350,
      y: 146,
      s: 'DATE OF ISSUE',
      size: 8,
      bold: true,
      color: navy
    },

    {
      t: 'text',
      x: 350,
      y: 131,
      s: pdfText(issueDate, 30),
      size: 9,
      color: muted
    },

    // Certificate number footer
    {
      t: 'line',
      x1: 55,
      y1: 95,
      x2: 540,
      y2: 95,
      w: 0.8,
      color: lightGold
    },

    centeredText(
      `CERTIFICATE ID: ${certificateNo}`,
      75,
      9,
      {
        bold: true,
        color: navy
      }
    ),

    centeredText(
      'This certificate is issued electronically by the organization.',
      57,
      7,
      {
        color: muted
      }
    )
  ];

  const pdf = buildPdf([ops]);

  res.setHeader(
    'Content-Type',
    'application/pdf'
  );

  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${certificateNo}.pdf"`
  );

  res.setHeader(
    'Cache-Control',
    'private, no-store'
  );

  res.send(pdf);
});

exports.report = asyncHandler(async (req, res) => {
  const enr = await Enrollment.find()
    .populate('user', 'name employeeId department')
    .populate('course', 'title mandatory');

  const per = {};

  enr.forEach((e) => {
    const k = e.course?.title || '—';

    const x = (per[k] ||= {
      course: k,
      assigned: 0,
      completed: 0
    });

    x.assigned++;

    if (e.status === 'completed') {
      x.completed++;
    }
  });

  res.json({
    totalEnrollments: enr.length,

    completed: enr.filter(
      (e) => e.status === 'completed'
    ).length,

    overdue: enr.filter(
      (e) =>
        e.status !== 'completed' &&
        e.dueDate &&
        e.dueDate < new Date()
    ).length,

    courses: Object.values(per),

    rows: enr.map((e) => ({
      _id: e._id,
      user: e.user?.name,
      course: e.course?.title,
      status: e.status,
      progress: e.progress,
      score: e.score,
      dueDate: e.dueDate
    }))
  });
});
