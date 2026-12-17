// Optional delivery channels. Both are no-ops unless configured via env (SMTP_*, VAPID_*), and their npm packages are loaded lazily.
let mailer, webpush, mailerTried, pushTried;
exports.emailEnabled = () => !!process.env.SMTP_HOST;
exports.pushEnabled = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
exports.sendEmail = async (to, subject, text) => {
  if (!exports.emailEnabled() || !to) return false;
  try {
    if (!mailer && !mailerTried) {
      mailerTried = true;
      mailer = require('nodemailer').createTransport({ host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587, secure: process.env.SMTP_SECURE === 'true', auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
    }
    if (!mailer) return false;
    await mailer.sendMail({ from: process.env.SMTP_FROM || 'TenantOS <no-reply@tenantos.local>', to, subject, text });
    return true;
  } catch (e) { console.warn('[email] failed:', e.message); return false; }
};
exports.sendPush = async (subscription, payload) => {
  if (!exports.pushEnabled()) return { ok: false };
  try {
    if (!webpush && !pushTried) {
      pushTried = true; webpush = require('web-push');
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@tenantos.local', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    }
    if (!webpush) return { ok: false };
    await webpush.sendNotification(subscription, JSON.stringify(payload));
    return { ok: true };
  } catch (e) { return { ok: false, gone: e.statusCode === 404 || e.statusCode === 410 }; }
};
