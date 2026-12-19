// Preferences, push, integrations (API keys, webhooks, biometric punch), onboarding & offboarding extras, schedulers.
const crypto = require('crypto');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const M = require('../models');
const { als } = require('../context');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const buildPdf = require('../utils/pdf');
const { notify, notifyPerm } = require('../utils/notify');
const channels = require('../utils/channels');
const att = require('./attendance.controller');

// ---------- preferences & push ----------
exports.getPrefs = asyncHandler(async (req, res) => {
  const u = await M.User.findById(req.user._id).select('language notificationPrefs');
  res.json({ language: u.language, notificationPrefs: u.notificationPrefs, channels: { email: channels.emailEnabled(), push: channels.pushEnabled() }, vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null });
});
exports.savePrefs = asyncHandler(async (req, res) => {
  const set = {};
  if (req.body.language !== undefined) { if (!['en', 'hi', 'kn'].includes(req.body.language)) throw new ApiError(400, 'Unsupported language'); set.language = req.body.language; }
  const n = req.body.notificationPrefs || {};
  ['email', 'push', 'inApp', 'reminders'].forEach((k) => { if (typeof n[k] === 'boolean') set[`notificationPrefs.${k}`] = n[k]; });
  await M.User.updateOne({ _id: req.user._id }, { $set: set }); res.json({ saved: true });
});
exports.pushSubscribe = asyncHandler(async (req, res) => {
  const s = req.body.subscription; if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !s.keys) throw new ApiError(400, 'Invalid subscription');
  await M.User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint: s.endpoint } } });
  await M.User.updateOne({ _id: req.user._id }, { $push: { pushSubscriptions: { $each: [{ endpoint: s.endpoint, keys: s.keys }], $slice: -5 } } }); res.json({ subscribed: true });
});
exports.pushUnsubscribe = asyncHandler(async (req, res) => { await M.User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint: String(req.body.endpoint) } } }); res.json({ subscribed: false }); });

// ---------- API keys ----------
const hashKey = (k) => crypto.createHash('sha256').update(k).digest('hex');
exports.listKeys = asyncHandler(async (_req, res) => res.json(await M.ApiKey.find().select('name prefix scopes lastUsedAt revoked createdAt').sort('-createdAt')));
exports.createKey = asyncHandler(async (req, res) => {
  if (!req.body.name) throw new ApiError(400, 'Name required');
  const prefix = crypto.randomBytes(4).toString('hex'), secret = crypto.randomBytes(24).toString('hex'), full = `tos_${prefix}_${secret}`;
  const scopes = (req.body.scopes || ['attendance:write']).filter((s) => ['attendance:write', 'employees:read'].includes(s));
  const k = await M.ApiKey.create({ name: String(req.body.name).slice(0, 80), prefix, hash: hashKey(full), scopes, createdBy: req.user._id });
  audit(req, 'create', 'ApiKey', k._id); res.status(201).json({ id: k._id, key: full, note: 'Copy this key now; it will not be shown again.' });
});
exports.revokeKey = asyncHandler(async (req, res) => { await M.ApiKey.updateOne({ _id: req.params.id }, { revoked: true }); audit(req, 'revoke', 'ApiKey', req.params.id); res.json({ message: 'Revoked' }); });
// Public, API-key authenticated biometric / external device punch.
exports.biometricPunch = async (req, res, next) => {
  try {
    const raw = String(req.get('x-api-key') || ''); const m = /^tos_([a-f0-9]{8})_[a-f0-9]{48}$/.exec(raw);
    if (!m) return res.status(401).json({ message: 'Invalid API key' });
    const key = await als.run({ tenantId: null }, () => M.ApiKey.findOne({ prefix: m[1], revoked: false }).select('+hash'));
    const a = key && Buffer.from(key.hash), b = Buffer.from(hashKey(raw));
    if (!key || a.length !== b.length || !crypto.timingSafeEqual(a, b) || !key.scopes.includes('attendance:write')) return res.status(401).json({ message: 'Invalid API key' });
    const out = await als.run({ tenantId: String(key.tenantId) }, async () => {
      const tenant = await M.Tenant.findById(key.tenantId).populate('plan');
      if (!tenant || tenant.status !== 'active' || (tenant.planExpiresAt && tenant.planExpiresAt < new Date())) throw new ApiError(402, 'Company subscription inactive');
      const user = await M.User.findOne({ employeeId: String(req.body.employeeId || ''), status: 'active' });
      if (!user) throw new ApiError(404, 'Unknown employee ID');
      const at = req.body.timestamp ? new Date(req.body.timestamp) : new Date(); if (isNaN(at) || at > new Date(Date.now() + 5 * 60000)) throw new ApiError(400, 'Invalid timestamp');
      const rec = await att.devicePunch(tenant, user, at);
      await M.ApiKey.updateOne({ _id: key._id }, { lastUsedAt: new Date() });
      return { date: rec.date, checkIn: rec.checkIn, checkOut: rec.checkOut, status: rec.status };
    });
    res.json(out);
  } catch (e) { next(e); }
};

// ---------- webhooks (Slack / Teams / generic) ----------
const badHost = (h) => /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?)/i.test(h) || h.endsWith('.local') || h.endsWith('.internal');
exports.listHooks = asyncHandler(async (_req, res) => res.json(await M.Webhook.find().sort('-createdAt')));
exports.saveHook = asyncHandler(async (req, res) => {
  let u; try { u = new URL(req.body.url); } catch { throw new ApiError(400, 'Invalid URL'); }
  if (u.protocol !== 'https:' || badHost(u.hostname)) throw new ApiError(400, 'Webhook URL must be a public https address');
  const data = { name: req.body.name, url: u.toString(), kind: ['slack', 'teams', 'generic'].includes(req.body.kind) ? req.body.kind : 'generic', events: (req.body.events || ['*']).map(String).slice(0, 20), active: req.body.active !== false };
  if (req.body.secret) data.secret = String(req.body.secret).slice(0, 100);
  const h = req.params.id ? await M.Webhook.findByIdAndUpdate(req.params.id, { $set: data }, { new: true }) : await M.Webhook.create({ ...data, createdBy: req.user._id });
  if (!h) throw new ApiError(404, 'Not found'); audit(req, req.params.id ? 'update' : 'create', 'Webhook', h._id); res.status(req.params.id ? 200 : 201).json(h);
});
exports.deleteHook = asyncHandler(async (req, res) => { await M.Webhook.deleteOne({ _id: req.params.id }); audit(req, 'delete', 'Webhook', req.params.id); res.json({ message: 'Deleted' }); });
exports.testHook = asyncHandler(async (req, res) => { require('../utils/webhooks').emit(req.user.tenantId, 'test', { title: `Test event from ${req.tenant.name}` }); res.json({ sent: true }); });

// ---------- onboarding extras ----------
exports.submitJoiningForm = asyncHandler(async (req, res) => {
  const o = await M.Onboarding.findOne({ user: req.user._id }); if (!o) throw new ApiError(404, 'No onboarding record');
  const b = req.body, aad = String(b.aadhaarLast4 || '').slice(-4);   // never store a full Aadhaar number
  o.form = { submitted: true, submittedAt: new Date(), fullName: b.fullName, fatherName: b.fatherName, bloodGroup: b.bloodGroup, bank: { name: b.bank?.name, accountNo: b.bank?.accountNo, ifsc: b.bank?.ifsc }, pan: b.pan ? String(b.pan).toUpperCase().slice(0, 10) : undefined, aadhaarLast4: aad, address: b.address, emergencyContact: b.emergencyContact };
  await o.save(); notifyPerm(P.EMPLOYEES_WRITE, { title: 'Joining form submitted', message: req.user.name, type: 'onboarding', link: '/onboarding' }); res.json(o);
});
exports.attachOnboardingDoc = asyncHandler(async (req, res) => {
  const o = await M.Onboarding.findOne({ user: req.user._id }); if (!o) throw new ApiError(404, 'No onboarding record');
  const d = await M.Document.findOne({ _id: req.body.document, owner: req.user._id }); if (!d) throw new ApiError(404, 'Upload the document in Documents first');
  o.docs.push({ title: req.body.title || d.title, document: d._id }); await o.save(); res.json(o);
});
exports.verifyOnboardingDoc = asyncHandler(async (req, res) => {
  const o = await M.Onboarding.findById(req.params.id); const d = o?.docs.id(req.params.docId); if (!d) throw new ApiError(404, 'Not found');
  d.verified = !!req.body.verified; d.verifiedBy = req.user._id; d.note = req.body.note; await o.save();
  notify(o.user, { title: d.verified ? 'Document verified' : 'Document needs attention', message: d.title + (d.note ? `: ${d.note}` : ''), type: 'onboarding', link: '/onboarding' }); audit(req, 'verify_doc', 'Onboarding', o._id); res.json(o);
});

const letterPdf = (tenant, kind, d) => {
  const PAGE_W = 595;
  const PAGE_H = 842;

  const LEFT = 55;
  const RIGHT = 540;
  const CONTENT_W = RIGHT - LEFT;
  const BODY_W = 435;

  const C = {
    navy: [0.10, 0.14, 0.30],
    navyLight: [0.15, 0.21, 0.43],
    blue: [0.30, 0.38, 0.86],
    blueLight: [0.91, 0.93, 1.00],
    background: [0.97, 0.98, 1.00],
    border: [0.87, 0.89, 0.94],
    text: [0.16, 0.19, 0.27],
    muted: [0.43, 0.47, 0.56],
    white: [1, 1, 1],
    green: [0.12, 0.48, 0.34]
  };

  const company = String(tenant?.name || 'TenantOS');
  const name = String(d?.name || 'Employee');
  const designation = String(d?.designation || 'Employee');
  const currency = String(d?.currency || 'INR');
  const isOffer = kind === 'offer';

  const safeDate = (value) => {
    if (!value) return 'To be confirmed';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'To be confirmed';
    }

    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  };

  const today = safeDate(new Date());
  const joiningDate = safeDate(d?.joiningDate);

  const salary = Number(d?.salary);

  const salaryText =
    Number.isFinite(salary) && salary > 0
      ? `${currency} ${salary.toLocaleString('en-IN')}`
      : '';

  const salaryLabel = isOffer
    ? 'ANNUAL CTC'
    : 'MONTHLY BASIC SALARY';

  const ops = [];

  // -------------------------------------------------------
  // DRAWING HELPERS
  // -------------------------------------------------------

  const text = (x, y, value, options = {}) => {
    if (value === undefined || value === null || value === '') return;

    ops.push({
      t: 'text',
      x,
      y,
      s: String(value),
      size: 10,
      color: C.text,
      ...options
    });
  };

  const rect = (x, y, w, h, fill, stroke) => {
    ops.push({
      t: 'rect',
      x,
      y,
      w,
      h,
      ...(fill ? { fill } : {}),
      ...(stroke ? { stroke, lineWidth: 0.7 } : {})
    });
  };

  const line = (x1, y1, x2, y2, color = C.border, width = 0.8) => {
    ops.push({
      t: 'line',
      x1,
      y1,
      x2,
      y2,
      w: width,
      color
    });
  };

  const label = (x, y, value, maxWidth = 200) => {
    text(x, y, value, {
      size: 7.5,
      bold: true,
      color: C.muted,
      maxWidth
    });
  };

  // -------------------------------------------------------
  // TEXT HEIGHT ESTIMATION
  // -------------------------------------------------------

  const estimateLines = (value, size, maxWidth) => {
    const paragraphs = String(value ?? '').split('\n');
    let total = 0;

    for (const paragraph of paragraphs) {
      if (!paragraph.trim()) {
        total++;
        continue;
      }

      const words = paragraph.trim().split(/\s+/);
      let current = '';
      let count = 0;

      for (const word of words) {
        const candidate = current
          ? `${current} ${word}`
          : word;

        // Conservative estimate to leave enough vertical space.
        const estimatedWidth = candidate.length * size * 0.62;

        if (current && estimatedWidth > maxWidth) {
          count++;
          current = word;
        } else {
          current = candidate;
        }

        // Account for unusually long words.
        if (!current.includes(' ') && current.length * size * 0.62 > maxWidth) {
          count += Math.max(
            0,
            Math.ceil((current.length * size * 0.62) / maxWidth) - 1
          );
          current = '';
        }
      }

      if (current) count++;

      total += Math.max(1, count);
    }

    return Math.max(1, total);
  };

  const addParagraph = (
    value,
    y,
    {
      size = 10,
      bold = false,
      color = C.text,
      maxWidth = BODY_W,
      lineHeight = 15,
      gap = 10
    } = {}
  ) => {
    const content = String(value ?? '');

    if (!content.trim()) return y - gap;

    const lines = estimateLines(content, size, maxWidth);

    text(LEFT, y, content, {
      size,
      bold,
      color,
      maxWidth,
      lineHeight
    });

    return y - (lines * lineHeight) - gap;
  };

  // -------------------------------------------------------
  // TOP HEADER
  // -------------------------------------------------------

  rect(0, 770, PAGE_W, 72, C.navy);

  // Decorative accent.
  rect(0, 770, 7, 72, C.blue);

  text(LEFT, 811, company, {
    size: 19,
    bold: true,
    color: C.white,
    maxWidth: 310,
    lineHeight: 23
  });

  text(LEFT, 790, 'PEOPLE & HUMAN RESOURCES', {
    size: 7.5,
    bold: true,
    color: [0.78, 0.82, 0.96],
    maxWidth: 300
  });

  text(RIGHT, 810, 'OFFICIAL DOCUMENT', {
    size: 7,
    bold: true,
    color: C.white,
    align: 'right',
    maxWidth: 150
  });

  text(RIGHT, 791, 'HUMAN RESOURCES DEPARTMENT', {
    size: 6.5,
    color: [0.78, 0.82, 0.96],
    align: 'right',
    maxWidth: 180
  });

  // -------------------------------------------------------
  // DOCUMENT HEADING
  // -------------------------------------------------------

  let y = 727;

  text(LEFT, y, isOffer ? 'OFFER LETTER' : 'APPOINTMENT LETTER', {
    size: 19,
    bold: true,
    color: C.navy,
    maxWidth: 430
  });

  y -= 20;

  text(
    LEFT,
    y,
    isOffer
      ? 'Employment offer and terms of engagement'
      : 'Confirmation of employment and appointment',
    {
      size: 9,
      color: C.muted,
      maxWidth: BODY_W
    }
  );

  // Small document status label.
  rect(RIGHT - 112, 701, 112, 23, C.blueLight);

  text(RIGHT - 103, 710, isOffer ? 'EMPLOYMENT OFFER' : 'APPOINTMENT', {
    size: 7,
    bold: true,
    color: C.blue,
    maxWidth: 95
  });

  y -= 28;

  line(LEFT, y, RIGHT, y, C.blue, 1.3);

  y -= 25;

  // -------------------------------------------------------
  // DATE INFORMATION
  // -------------------------------------------------------

  label(LEFT, y, 'ISSUE DATE');

  label(330, y, 'DOCUMENT CATEGORY');

  text(LEFT, y - 17, today, {
    size: 9.5,
    bold: true,
    color: C.navy,
    maxWidth: 220
  });

  text(330, y - 17, isOffer ? 'Employment Offer' : 'Appointment Letter', {
    size: 9.5,
    bold: true,
    color: C.navy,
    maxWidth: 200
  });

  y -= 49;

  // -------------------------------------------------------
  // EMPLOYEE INFORMATION CARD
  // -------------------------------------------------------

  rect(LEFT, y - 62, CONTENT_W, 70, C.background, C.border);

  // Accent strip.
  rect(LEFT, y - 62, 4, 70, C.blue);

  label(LEFT + 16, y - 12, 'EMPLOYEE / CANDIDATE');

  text(LEFT + 16, y - 31, name, {
    size: 12,
    bold: true,
    color: C.navy,
    maxWidth: 260,
    lineHeight: 14
  });

  text(LEFT + 16, y - 49, designation, {
    size: 9,
    color: C.muted,
    maxWidth: 260,
    lineHeight: 11
  });

  // Right-side role indicator.
  line(355, y - 10, 355, y - 52, C.border);

  label(373, y - 19, 'POSITION');

  text(373, y - 38, designation, {
    size: 9,
    bold: true,
    color: C.navy,
    maxWidth: 145,
    lineHeight: 12
  });

  y -= 86;

  // -------------------------------------------------------
  // COMPENSATION AND JOINING DETAILS
  // -------------------------------------------------------

  const hasSalary = Boolean(salaryText);
  const hasJoiningDate = Boolean(d?.joiningDate);

  if (hasSalary || hasJoiningDate) {
    const cardY = y - 53;

    const cardWidth = hasSalary && hasJoiningDate
      ? (CONTENT_W - 12) / 2
      : CONTENT_W;

    if (hasSalary) {
      rect(LEFT, cardY, cardWidth, 53, C.blueLight, C.border);

      label(LEFT + 13, cardY + 37, salaryLabel, cardWidth - 25);

      text(LEFT + 13, cardY + 16, salaryText, {
        size: 11,
        bold: true,
        color: C.navy,
        maxWidth: cardWidth - 25
      });
    }

    if (hasJoiningDate) {
      const x = hasSalary ? LEFT + cardWidth + 12 : LEFT;

      rect(x, cardY, cardWidth, 53, C.background, C.border);

      label(x + 13, cardY + 37, 'JOINING DATE', cardWidth - 25);

      text(x + 13, cardY + 16, joiningDate, {
        size: 10,
        bold: true,
        color: C.navy,
        maxWidth: cardWidth - 25
      });
    }

    y -= 70;
  }

  // -------------------------------------------------------
  // LETTER BODY
  // -------------------------------------------------------

  y = addParagraph(`Dear ${name},`, y, {
    size: 10.5,
    bold: true,
    color: C.navy,
    gap: 13
  });

  if (isOffer) {
    y = addParagraph(
      `We are pleased to offer you the position of ${designation} at ${company}. We look forward to having you join our team and contribute to the organisation.`,
      y
    );

    if (salaryText) {
      y = addParagraph(
        `Your proposed annual Cost to Company (CTC) will be ${salaryText}.`,
        y
      );
    }

    if (d?.joiningDate) {
      y = addParagraph(
        `Your expected date of joining is ${joiningDate}.`,
        y
      );
    }

    y = addParagraph(
      'This offer is subject to verification of your documents, qualifications and references, as applicable.',
      y
    );

    y = addParagraph(
      'Please sign and return a copy of this letter to confirm your acceptance of the offer and its terms.',
      y
    );

    y = addParagraph(
      'We look forward to welcoming you to our organisation.',
      y
    );
  } else {
    y = addParagraph(
      `With reference to your acceptance, we are pleased to appoint you as ${designation} at ${company}, effective from ${joiningDate}.`,
      y
    );

    if (salaryText) {
      y = addParagraph(
        `Your monthly basic salary will be ${salaryText}, plus applicable allowances and other benefits as per company policy.`,
        y
      );
    }

    y = addParagraph(
      'Your employment will be governed by the rules, regulations and policies of the company, as amended from time to time.',
      y
    );

    y = addParagraph(
      'Either party may terminate the employment by serving the applicable notice period in accordance with company policy.',
      y
    );

    y = addParagraph(
      'You are expected to maintain professional conduct, protect confidential company information and fulfil the responsibilities associated with your position.',
      y
    );

    y = addParagraph(
      'Please sign the duplicate copy of this letter as confirmation of your acceptance of the above terms and conditions.',
      y
    );
  }

  // -------------------------------------------------------
  // CLOSING
  // -------------------------------------------------------

  y -= 2;

  y = addParagraph(
    'We wish you success and look forward to a productive association.',
    y,
    {
      size: 9.5,
      color: C.text,
      gap: 12
    }
  );

  // -------------------------------------------------------
  // SIGNATURE SECTION
  // -------------------------------------------------------

  // Keep the signature area above the footer.
  const signatureTop = Math.max(y - 12, 170);
  const signatureLineY = signatureTop - 38;

  text(LEFT, signatureTop, 'Sincerely,', {
    size: 9.5,
    color: C.text
  });

  line(LEFT, signatureLineY, LEFT + 170, signatureLineY, C.muted, 0.9);

  text(LEFT, signatureLineY - 17, 'Authorised Signatory', {
    size: 9,
    bold: true,
    color: C.navy
  });

  text(LEFT, signatureLineY - 32, company, {
    size: 8.5,
    color: C.muted,
    maxWidth: 220
  });

  // -------------------------------------------------------
  // EMPLOYEE ACCEPTANCE CARD
  // -------------------------------------------------------

  const acceptanceX = 330;
  const acceptanceY = signatureLineY - 47;
  const acceptanceW = RIGHT - acceptanceX;

  rect(
    acceptanceX,
    acceptanceY,
    acceptanceW,
    83,
    C.background,
    C.border
  );

  rect(acceptanceX, acceptanceY + 78, acceptanceW, 5, C.blue);

  text(acceptanceX + 13, acceptanceY + 62, 'EMPLOYEE ACCEPTANCE', {
    size: 7.5,
    bold: true,
    color: C.navy,
    maxWidth: acceptanceW - 25
  });

  text(acceptanceX + 13, acceptanceY + 42, 'Signature:', {
    size: 8,
    color: C.text
  });

  line(
    acceptanceX + 65,
    acceptanceY + 40,
    acceptanceX + acceptanceW - 13,
    acceptanceY + 40,
    C.muted
  );

  text(acceptanceX + 13, acceptanceY + 20, 'Date:', {
    size: 8,
    color: C.text
  });

  line(
    acceptanceX + 40,
    acceptanceY + 18,
    acceptanceX + acceptanceW - 13,
    acceptanceY + 18,
    C.muted
  );

  // -------------------------------------------------------
  // FOOTER
  // -------------------------------------------------------

  line(LEFT, 65, RIGHT, 65, C.border, 0.8);

  text(LEFT, 48, company, {
    size: 8,
    bold: true,
    color: C.navy,
    maxWidth: 250
  });

  text(RIGHT, 48, 'Confidential | Human Resources', {
    size: 7.5,
    color: C.muted,
    align: 'right',
    maxWidth: 210
  });

  text(
    PAGE_W / 2,
    28,
    'This document is generated electronically by TenantOS.',
    {
      size: 7,
      color: C.muted,
      align: 'center',
      maxWidth: 400
    }
  );

  return buildPdf([ops]);
};

exports.saveOffer = asyncHandler(async (req, res) => {
  const c = await M.Candidate.findById(req.params.id); if (!c) throw new ApiError(404, 'Candidate not found');
  c.offer = { salary: +req.body.salary || undefined, joiningDate: req.body.joiningDate || undefined, designation: req.body.designation, issuedAt: new Date(), status: 'issued' }; await c.save(); audit(req, 'issue_offer', 'Candidate', c._id); res.json(c);
});
exports.candidateLetter = asyncHandler(async (req, res) => {
  const c = await M.Candidate.findById(req.params.id); if (!c) throw new ApiError(404, 'Candidate not found');
  const kind = req.query.type === 'appointment' ? 'appointment' : 'offer';
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${kind}-letter.pdf"`);
  res.send(letterPdf(req.tenant, kind, { name: c.name, designation: c.offer?.designation, salary: c.offer?.salary, joiningDate: c.offer?.joiningDate, currency: req.tenant.settings?.currency }));
});
exports.employeeLetter = asyncHandler(async (req, res) => {
  const u = await M.User.findById(req.params.id).populate('designation', 'name'); if (!u) throw new ApiError(404, 'Employee not found');
  const s = await M.SalaryStructure.findOne({ user: u._id });
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', 'attachment; filename="appointment-letter.pdf"');
  res.send(letterPdf(req.tenant, 'appointment', { name: u.name, designation: u.designation?.name, salary: s?.basic, joiningDate: u.joiningDate, currency: req.tenant.settings?.currency }));
});

// ---------- offboarding extras ----------
exports.exitInterview = asyncHandler(async (req, res) => {
  const r = await M.ExitRequest.findOne({ _id: req.params.id, user: req.user._id }); if (!r) throw new ApiError(404, 'Not found');
  r.interview = { answers: (req.body.answers || []).slice(0, 15).map((a) => ({ q: String(a.q).slice(0, 200), a: String(a.a || '').slice(0, 2000) })), submittedAt: new Date() }; await r.save();
  notifyPerm(P.EXIT_MANAGE, { title: 'Exit interview submitted', message: req.user.name, type: 'exit', link: '/exit' }); res.json(r);
});
exports.clearDept = asyncHandler(async (req, res) => {
  const r = await M.ExitRequest.findById(req.params.id); const c = r?.clearances.find((x) => x.dept === req.body.dept); if (!c) throw new ApiError(404, 'Department not found');
  if (c.dept === 'IT' && req.body.cleared) { const held = await M.Asset.find({ assignedTo: r.user, status: 'assigned' }).select('tag'); if (held.length) throw new ApiError(400, `Assets still held: ${held.map((a) => a.tag).join(', ')}`); }
  c.cleared = !!req.body.cleared; c.by = req.user._id; c.at = new Date(); c.note = req.body.note;
  if (r.clearances.every((x) => x.cleared)) r.clearance = 'cleared'; else r.clearance = 'pending';
  await r.save(); audit(req, 'clearance', 'ExitRequest', r._id, { dept: c.dept, cleared: c.cleared }); res.json(r);
});

// ---------- schedulers ----------
exports.runReminders = async () => {
  const now = new Date(), soon = new Date(now.getTime() + 24 * 36e5);
  const tasks = await als.run({ tenantId: null }, () => M.Task.find({ status: { $in: ['todo', 'in_progress'] }, dueDate: { $gt: now, $lte: soon }, reminderSent: null }).select('title assignee tenantId dueDate').limit(500));
  for (const t of tasks) {
    await als.run({ tenantId: String(t.tenantId) }, async () => {
      const claimed = await M.Task.updateOne({ _id: t._id, reminderSent: null }, { $set: { reminderSent: new Date() } }); if (!claimed.modifiedCount) return;
      const u = await M.User.findById(t.assignee).select('notificationPrefs'); if (u?.notificationPrefs?.reminders === false) return;
      await notify(t.assignee, { title: 'Task due soon', message: `"${t.title}" is due ${t.dueDate.toLocaleString()}`, type: 'task', link: '/tasks' });
    });
  }
  return tasks.length;
};
exports.startSchedulers = () => {
  const safe = (fn) => () => fn().catch((e) => console.warn('[scheduler]', e.message));
  const rec = require('./projectx.controller').runRecurring;
  setInterval(safe(exports.runReminders), 15 * 60 * 1000).unref?.();
  setInterval(safe(rec), 10 * 60 * 1000).unref?.();
};
