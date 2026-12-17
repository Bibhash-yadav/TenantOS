// Strips Mongo operator injection ($keys / dotted keys) from body, query and params.
const clean = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  for (const k of Object.keys(obj)) {
    if (k.startsWith('$') || k.includes('.')) { delete obj[k]; continue; }
    clean(obj[k]);
  }
  return obj;
};
const sanitize = (req, _res, next) => { clean(req.body); clean(req.query); clean(req.params); next(); };
module.exports = sanitize;
