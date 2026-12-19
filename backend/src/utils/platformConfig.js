// Platform-wide settings managed by the Super Admin (Settings page), with a short in-memory cache.
const { PlatformSetting } = require('../models');
const DEFAULTS = { platformName: 'TenantOS', supportEmail: '', maintenanceMode: false, maintenanceMessage: '' };
const KEYS = Object.keys(DEFAULTS);
let cache, at = 0;
exports.get = async () => {
  if (cache && Date.now() - at < 10000) return cache;
  try {
    const rows = await PlatformSetting.find({ key: { $in: KEYS } }).lean();
    cache = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
    cache.maintenanceMode = cache.maintenanceMode === true || cache.maintenanceMode === 'true';
    at = Date.now();
  } catch { cache = cache || { ...DEFAULTS }; }
  return cache;
};
exports.invalidate = () => { cache = null; at = 0; };
// Fields safe to show without signing in.
exports.publicInfo = async () => { const c = await exports.get(); return { platformName: c.platformName || DEFAULTS.platformName, supportEmail: c.supportEmail, maintenanceMode: c.maintenanceMode, maintenanceMessage: c.maintenanceMessage }; };
// Throws a 503 for everyone except Super Admin while maintenance mode is on.
exports.assertNotInMaintenance = async (user) => {
  const c = await exports.get();
  if (!c.maintenanceMode || user?.role === 'super_admin') return;
  const ApiError = require('./ApiError');
  const e = new ApiError(503, c.maintenanceMessage || `${c.platformName || 'The platform'} is under maintenance. Please try again shortly.`);
  e.maintenance = true; throw e;
};
