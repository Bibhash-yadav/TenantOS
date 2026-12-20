// Idempotent platform bootstrap: subscription plans + the Super Admin account.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { Plan, User, PlatformSetting, Tenant } = require('./models');
const { MODULES } = require('./models/Plan');

const PLANS = [
  { name: 'Free', price: 0, maxEmployees: 10, modules: ['employees', 'departments', 'attendance', 'leave', 'tasks'] },
  { name: 'Basic', price: 999, maxEmployees: 50, modules: ['employees', 'departments', 'attendance', 'leave', 'documents', 'projects', 'tasks', 'reports'] },
  { name: 'Professional', price: 2999, maxEmployees: 250, modules: ['employees', 'departments', 'attendance', 'leave', 'documents', 'projects', 'tasks', 'reports', 'recruitment', 'payroll', 'performance', 'exit'] },
  { name: 'Enterprise', price: 9999, maxEmployees: 5000, modules: MODULES },
];


// Web-push (VAPID) keys. If the admin did not put VAPID_* in .env, generate a key pair once, keep it in the database and use it,
// so "Enable push on this device" works out of the box. Env values always win. Keys stay stable across restarts, otherwise
// every existing browser subscription would stop working.
const b64u = (buf) => buf.toString('base64url');
async function ensureVapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return;
  let row = await PlatformSetting.findOne({ key: 'vapidKeys' });
  if (!row) {
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const priv = ecdh.getPrivateKey(); const padded = Buffer.concat([Buffer.alloc(32 - priv.length), priv]);   // always 32 bytes
    row = await PlatformSetting.create({ key: 'vapidKeys', value: { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(padded) } });
    console.log('[bootstrap] Generated web-push (VAPID) keys and stored them in the database');
  }
  process.env.VAPID_PUBLIC_KEY = row.value.publicKey; process.env.VAPID_PRIVATE_KEY = row.value.privateKey;
}
exports.generateVapidPair = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const pr = e.getPrivateKey(); return { publicKey: b64u(e.getPublicKey()), privateKey: b64u(Buffer.concat([Buffer.alloc(32 - pr.length), pr])) }; };

module.exports = async function bootstrap() {
  await ensureVapidKeys();
  for (const p of PLANS) {
    const exists = await Plan.findOne({ name: p.name });
    if (!exists) await Plan.create({ ...p, durationDays: p.name === 'Free' ? 3 : 30, active: true });
  }
  // one-time migration for databases created before the hierarchical task system: every default plan gets the 'tasks' module
  if (!(await PlatformSetting.findOne({ key: 'migration:tasks-module' }))) {
    await Plan.updateMany({ name: { $in: PLANS.map((p) => p.name) } }, { $addToSet: { modules: 'tasks' } });
    await PlatformSetting.create({ key: 'migration:tasks-module', value: new Date().toISOString() });
    console.log("[bootstrap] Added 'tasks' module to default plans");
  }
  // one-time migration: the Free plan is a 3-day trial (Super Admin can change durationDays afterwards)
  if (!(await PlatformSetting.findOne({ key: 'migration:free-plan-3days' }))) {
    await Plan.updateOne({ name: 'Free', durationDays: 30 }, { durationDays: 3 });
    await PlatformSetting.create({ key: 'migration:free-plan-3days', value: new Date().toISOString() });
  }
  // one-time migration: companies created before the 3-day trial still have a ~10-year (or no) expiry on the Free plan.
  // Re-base them on start date + Free duration; the sweep below then suspends the ones whose trial is already over.
  if (!(await PlatformSetting.findOne({ key: 'migration:free-plan-expiry' }))) {
    const free = await Plan.find({ price: { $lte: 0 } });
    let n = 0;
    for (const p of free) {
      const days = p.durationDays || 3;
      const ts = await Tenant.find({ plan: p._id });
      for (const t of ts) {
        const start = t.planStartedAt || t.createdAt || new Date();
        const end = new Date(+start + days * 864e5);
        if (!t.planExpiresAt || t.planExpiresAt > end) { await Tenant.updateOne({ _id: t._id }, { planStartedAt: start, planExpiresAt: end }); n += 1; }
      }
    }
    await PlatformSetting.create({ key: 'migration:free-plan-expiry', value: new Date().toISOString() });
    console.log(`[bootstrap] Free-plan expiry applied to ${n} compan${n === 1 ? 'y' : 'ies'}`);
  }
  await require('./utils/subscriptionGuard').sweep().then((n) => n && console.log(`[bootstrap] Suspended ${n} company(ies) with expired plans`)).catch((e) => console.warn('[bootstrap] sweep:', e.message));
  // one-time migration: employees could only be in one team; now `teams[]` holds all of them (team stays as the primary)
  if (!(await PlatformSetting.findOne({ key: 'migration:multi-team' }))) {
    const col = User.collection;
    const old = await col.find({ team: { $exists: true, $ne: null }, teams: { $exists: false } }, { projection: { team: 1 } }).toArray();
    if (old.length) await col.bulkWrite(old.map((u) => ({ updateOne: { filter: { _id: u._id }, update: { $set: { teams: [u.team] } } } })));
    await PlatformSetting.create({ key: 'migration:multi-team', value: new Date().toISOString() });
    console.log(`[bootstrap] Multi-team migration: ${old.length} users updated`);
  }
  // one-time migration: email used to be unique across the whole platform, so a person already in one company could not join another.
  // It is now unique per company ({ tenantId, email }); remove the old global unique index.
  if (!(await PlatformSetting.findOne({ key: 'migration:email-per-company' }))) {
    try { await User.collection.dropIndex('email_1'); console.log('[bootstrap] Dropped old global unique email index'); }
    catch (e) { if (!/index not found|ns not found/i.test(e.message)) console.warn('[bootstrap] Could not drop email_1 index:', e.message); }
    try { await User.syncIndexes(); } catch (e) { console.warn('[bootstrap] syncIndexes:', e.message); }
    await PlatformSetting.create({ key: 'migration:email-per-company', value: new Date().toISOString() });
  }
  // Super Admin: credentials come only from the environment; nothing is hard-coded in the source.
  const envEmail = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const noAdminYet = (await User.countDocuments({ role: 'super_admin' })) === 0;
  const configuredMissing = envEmail && !(await User.exists({ email: envEmail, role: 'super_admin' }));
  if (noAdminYet || configuredMissing) {
    const prod = process.env.NODE_ENV === 'production';
    let password = process.env.SUPER_ADMIN_PASSWORD;
    if (!envEmail && prod) throw new Error('[bootstrap] SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set to create the first Super Admin');
    if (!password) {
      if (prod) throw new Error('[bootstrap] SUPER_ADMIN_PASSWORD must be set to create the Super Admin');
      password = crypto.randomBytes(12).toString('base64url');            // development only: random, shown once
      console.log(`[bootstrap] Development Super Admin password (shown once): ${password}`);
    }
    if (prod && password.length < 10) throw new Error('[bootstrap] SUPER_ADMIN_PASSWORD must be at least 10 characters');
    const email = envEmail || 'admin@localhost';
    await User.create({ name: 'Platform Owner', email, password: await bcrypt.hash(password, 12), role: 'super_admin' });
    console.log(`[bootstrap] Super admin created: ${email}`);
  }
};
module.exports.generateVapidPair = exports.generateVapidPair;
