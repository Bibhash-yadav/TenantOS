const Notification = require('../models/Notification');
const User = require('../models/User');
const { emitToUser } = require('../socket');
const { sendEmail, sendPush, emailEnabled, pushEnabled } = require('./channels');

// Creates notifications (inside the current tenant context), pushes them via Socket.IO and, per the user's
// notification preferences, also by e-mail / web-push (when those channels are configured).
exports.notify = async (userIds, { title, message, type = 'info', link }) => {
  const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean).map(String))];
  if (!ids.length) return;
  const users = await User.find({ _id: { $in: ids } }).select('+pushSubscriptions email notificationPrefs');
  const prefs = (u) => ({ inApp: true, email: true, push: true, ...(u.notificationPrefs?.toObject ? u.notificationPrefs.toObject() : u.notificationPrefs || {}) });
  const inAppIds = users.filter((u) => prefs(u).inApp !== false).map((u) => String(u._id));
  if (inAppIds.length) {
    const docs = await Notification.insertMany(inAppIds.map((u) => ({ user: u, title, message, type, link })));
    docs.forEach((d) => emitToUser(String(d.user), 'notification', d));
  }
  if (emailEnabled() || pushEnabled()) {
    for (const u of users) {
      const p = prefs(u);
      if (p.email && emailEnabled()) sendEmail(u.email, title, message || title);
      if (p.push && pushEnabled()) {
        for (const sub of u.pushSubscriptions || []) {
          sendPush(sub, { title, body: message, url: link || '/' }).then(async (r) => { if (r.gone) await User.updateOne({ _id: u._id }, { $pull: { pushSubscriptions: { endpoint: sub.endpoint } } }); });
        }
      }
    }
  }
};
exports.notifyAll = async (payload, filter = {}) => {
  const users = await User.find({ status: 'active', ...filter }).select('_id');
  return exports.notify(users.map((u) => u._id), payload);
};
exports.notifyPerm = async (perm, payload) => {
  const users = (await User.find({ status: 'active' }).select('_id role extraPermissions')).filter((u) => u.can(perm));
  return exports.notify(users.map((u) => u._id), payload);
};
