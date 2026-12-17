const { Server } = require('socket.io');
const { verifyAccess } = require('./utils/tokens');
let io = null;
const online = new Map();   // `${tenantId}` -> Map(userId -> connection count)
exports.onlineIds = (tid) => [...(online.get(String(tid))?.keys() || [])];

exports.initSocket = (server) => {
  io = new Server(server, { cors: { origin: process.env.CLIENT_URL, credentials: true } });
  io.use((socket, next) => {
    try {
      const p = verifyAccess(socket.handshake.auth?.token);
      socket.data.userId = p.sub; socket.data.tid = p.tid;
      next();
    } catch { next(new Error('unauthorized')); }
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
    if (socket.data.tid) socket.join(`tenant:${socket.data.tid}`);   // tenant-wide announcements only
    const tid = String(socket.data.tid || ''), uid = String(socket.data.userId);
    if (tid) {
      const m = online.get(tid) || new Map(); online.set(tid, m);
      m.set(uid, (m.get(uid) || 0) + 1);
      if (m.get(uid) === 1) io.to(`tenant:${tid}`).emit('presence', { user: uid, online: true });
      socket.on('chat:typing', ({ conversation, members }) => { (Array.isArray(members) ? members : []).slice(0, 200).forEach((m2) => { if (String(m2) !== uid) io.to(`user:${m2}`).emit('chat:typing', { conversation, user: uid }); }); });
      socket.on('disconnect', () => {
        const c = (m.get(uid) || 1) - 1;
        if (c <= 0) { m.delete(uid); io.to(`tenant:${tid}`).emit('presence', { user: uid, online: false, at: new Date() }); try { require('./models/User').collection.updateOne({ _id: new (require('mongoose').Types.ObjectId)(uid) }, { $set: { lastSeenAt: new Date() } }); } catch {} } else m.set(uid, c);
      });
    }
  });
  return io;
};
exports.emitToUser = (userId, event, data) => io && io.to(`user:${userId}`).emit(event, data);
exports.emitToTenant = (tid, event, data) => io && io.to(`tenant:${tid}`).emit(event, data);
