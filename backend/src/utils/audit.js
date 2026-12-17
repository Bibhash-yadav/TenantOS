const AuditLog = require('../models/AuditLog');
// Fire-and-forget audit entry. Inside a tenant request the tenant is stamped automatically;
// platform (super admin) actions that concern a company pass its id as `tenantId`.
module.exports = (req, action, entity, entityId, meta, tenantId) =>
  AuditLog.create({
    tenantId: tenantId || req.user?.tenantId, user: req.user?._id, userName: req.user?.name,
    action, entity, entityId: entityId ? String(entityId) : undefined, meta, ip: req.ip,
  }).catch((e) => console.error('audit failed', e.message));
