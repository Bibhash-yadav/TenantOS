// Idempotent platform bootstrap: subscription plans + the Super Admin account.
const bcrypt = require('bcryptjs');
const { Plan, User, PlatformSetting } = require('./models');
const { MODULES } = require('./models/Plan');

const PLANS = [
  { name: 'Free', price: 0, maxEmployees: 10, modules: ['employees', 'departments', 'attendance', 'leave', 'tasks'] },
  { name: 'Basic', price: 999, maxEmployees: 50, modules: ['employees', 'departments', 'attendance', 'leave', 'documents', 'projects', 'tasks', 'reports'] },
  { name: 'Professional', price: 2999, maxEmployees: 250, modules: ['employees', 'departments', 'attendance', 'leave', 'documents', 'projects', 'tasks', 'reports', 'recruitment', 'payroll', 'performance', 'exit'] },
  { name: 'Enterprise', price: 9999, maxEmployees: 5000, modules: MODULES },
];

module.exports = async function bootstrap() {
  for (const p of PLANS) {
    const exists = await Plan.findOne({ name: p.name });
    if (!exists) await Plan.create({ ...p, durationDays: 30, active: true });
  }
  // one-time migration for databases created before the hierarchical task system: every default plan gets the 'tasks' module
  if (!(await PlatformSetting.findOne({ key: 'migration:tasks-module' }))) {
    await Plan.updateMany({ name: { $in: PLANS.map((p) => p.name) } }, { $addToSet: { modules: 'tasks' } });
    await PlatformSetting.create({ key: 'migration:tasks-module', value: new Date().toISOString() });
    console.log("[bootstrap] Added 'tasks' module to default plans");
  }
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
  const email = process.env.SUPER_ADMIN_EMAIL.toLowerCase();
  let sa = await User.findOne({ email, role: 'super_admin' }).select('+password');
  if (!sa) {
    await User.create({ name: 'Platform Owner', email, password: await bcrypt.hash(process.env.SUPER_ADMIN_PASSWORD, 12), role: 'super_admin' });
    console.log(`[bootstrap] Super admin created: ${email}`);
  }
  console.log(`[bootstrap] Super admin login: ${email}`);
};
