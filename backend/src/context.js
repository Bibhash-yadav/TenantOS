// Per-request tenant context (AsyncLocalStorage). Every tenant-scoped model reads it.
const { AsyncLocalStorage } = require('async_hooks');
const als = new AsyncLocalStorage();
module.exports = {
  als,
  getTenantId: () => als.getStore()?.tenantId || null,
};
