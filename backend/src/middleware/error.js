const { ZodError } = require('zod');

exports.notFound = (req, res) => res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });

exports.errorHandler = (err, req, res, _next) => {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  let details = err.details;
  if (err instanceof ZodError) { status = 400; message = 'Validation failed'; details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })); }
  else if (err.name === 'ValidationError') { status = 400; details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })); message = 'Validation failed'; }
  else if (err.name === 'MulterError') { status = 400; message = err.code === 'LIMIT_FILE_SIZE' ? `File too large (max ${process.env.MAX_UPLOAD_MB || 5} MB)` : `Upload error: ${err.message}`; }
  else if (err.name === 'CastError') { status = 400; message = `Invalid ${err.path}`; }
  else if (err.code === 11000) { status = 409; message = `Duplicate value: ${Object.keys(err.keyValue || {}).join(', ')}`; }
  else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') { status = 401; message = 'Invalid or expired token'; }
  else if (err.message === 'Cross-tenant write blocked') { status = 403; }
  if (status >= 500 && !err.maintenance) console.error(err);
  res.status(status).json({ message: status >= 500 && !err.maintenance && process.env.NODE_ENV === 'production' ? 'Server error' : message, details, ...(err.maintenance ? { maintenance: true } : {}) });
};
