const jwt = require('jsonwebtoken');
const crypto = require('crypto');

exports.signAccess = (user) =>
  jwt.sign(
    { sub: String(user._id), tid: user.tenantId ? String(user.tenantId) : null, ver: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_TTL || '30m' }
  );
exports.verifyAccess = (t) => jwt.verify(t, process.env.JWT_SECRET);
exports.newRefreshToken = () => crypto.randomBytes(48).toString('hex');
exports.hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
exports.tempPassword = () => crypto.randomBytes(6).toString('base64url') + 'A1!';
