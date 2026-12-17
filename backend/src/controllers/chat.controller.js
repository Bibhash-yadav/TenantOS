const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Conversation, Message, User, Department, Team } = require('../models');
const { emitToUser, onlineIds } = require('../socket');
const { notify } = require('../utils/notify');

const files = (req) => (req.files || []).map((f) => ({ path: f.path, originalName: f.originalname, mime: f.mimetype, size: f.size }));
const mine = (c, u) => c.members.some((m) => String(m._id || m) === String(u._id));
const POP = { path: 'members', select: 'name role lastSeenAt' };

// Department & team channels are created on demand and membership is derived from the HR data.
async function ensureAuto(user) {
  const jobs = [];
  if (user.department) jobs.push(['dept:' + user.department, 'channel', (await Department.findById(user.department))?.name, { department: user.department }]);
  const tids = [...new Set([...(user.teams || []), ...(user.team ? [user.team] : [])].map(String))];
  for (const t of tids) jobs.push(['team:' + t, 'group', (await Team.findById(t))?.name, { team: t }]);
  for (const [key, type, name, extra] of jobs) {
    if (!name) continue;
    await Conversation.updateOne({ key }, { $setOnInsert: { type, name: type === 'channel' ? `# ${name}` : `${name} (team)`, ...extra }, $addToSet: { members: user._id } }, { upsert: true }).catch((e) => { if (e.code !== 11000) throw e; });
    await Conversation.updateOne({ key }, { $addToSet: { members: user._id } });
  }
}
exports.list = asyncHandler(async (req, res) => {
  await ensureAuto(req.user);
  const convs = await Conversation.find({ members: req.user._id }).populate(POP).sort('-lastMessage.at -createdAt');
  const unread = await Message.aggregate([{ $match: { conversation: { $in: convs.map((c) => c._id) }, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id } } }, { $group: { _id: '$conversation', n: { $sum: 1 } } }]);
  const um = Object.fromEntries(unread.map((u) => [String(u._id), u.n]));
  res.json({ me: String(req.user._id), online: onlineIds(req.user.tenantId), conversations: convs.map((c) => ({ ...c.toObject(), unread: um[String(c._id)] || 0 })) });
});
exports.directory = asyncHandler(async (req, res) => res.json({ online: onlineIds(req.user.tenantId), users: await User.find({ status: 'active', _id: { $ne: req.user._id } }).select('name role lastSeenAt').sort('name') }));
exports.openDirect = asyncHandler(async (req, res) => {
  const other = await User.findOne({ _id: req.body.user, status: 'active' }); if (!other || String(other._id) === String(req.user._id)) throw new ApiError(400, 'Choose another colleague');
  const key = 'd:' + [String(req.user._id), String(other._id)].sort().join(':');
  await Conversation.updateOne({ key }, { $setOnInsert: { type: 'direct', members: [req.user._id, other._id], createdBy: req.user._id } }, { upsert: true });
  res.json(await Conversation.findOne({ key }).populate(POP));
});
exports.createGroup = asyncHandler(async (req, res) => {
  const ids = [...new Set([String(req.user._id), ...(req.body.members || []).map(String)])];
  if (!req.body.name || ids.length < 2) throw new ApiError(400, 'Name and at least one other member are required');
  const valid = await User.find({ _id: { $in: ids }, status: 'active' }).select('_id');
  const c = await Conversation.create({ type: 'group', name: String(req.body.name).slice(0, 80), members: valid.map((u) => u._id), createdBy: req.user._id });
  valid.forEach((u) => emitToUser(String(u._id), 'chat:conversation', { _id: c._id }));
  res.status(201).json(await Conversation.findById(c._id).populate(POP));
});
exports.messages = asyncHandler(async (req, res) => {
  const c = await Conversation.findById(req.params.id); if (!c || !mine(c, req.user)) throw new ApiError(404, 'Conversation not found');
  const f = { conversation: c._id }; if (req.query.before) f.createdAt = { $lt: new Date(req.query.before) };
  const rows = await Message.find(f).populate('sender', 'name').sort('-createdAt').limit(60);
  res.json(rows.reverse());
});
exports.send = asyncHandler(async (req, res) => {
  const c = await Conversation.findById(req.params.id); if (!c || !mine(c, req.user)) throw new ApiError(404, 'Conversation not found');
  const text = String(req.body.text || '').trim(); const att = files(req);
  if (!text && !att.length) throw new ApiError(400, 'Message is empty');
  const m = await Message.create({ conversation: c._id, sender: req.user._id, text: text.slice(0, 4000), attachments: att, readBy: [req.user._id] });
  c.lastMessage = { text: text.slice(0, 120) || `📎 ${att[0].originalName}`, at: new Date(), by: req.user._id }; await c.save();
  const out = { ...m.toObject(), sender: { _id: req.user._id, name: req.user.name } };
  c.members.forEach((u) => { if (String(u) !== String(req.user._id)) emitToUser(String(u), 'chat:message', { conversation: String(c._id), message: out }); });
  res.status(201).json(out);
});
exports.read = asyncHandler(async (req, res) => {
  const c = await Conversation.findById(req.params.id); if (!c || !mine(c, req.user)) throw new ApiError(404, 'Conversation not found');
  const r = await Message.updateMany({ conversation: c._id, readBy: { $ne: req.user._id } }, { $addToSet: { readBy: req.user._id } });
  c.members.forEach((u) => { if (String(u) !== String(req.user._id)) emitToUser(String(u), 'chat:read', { conversation: String(c._id), user: String(req.user._id) }); });
  res.json({ updated: r.modifiedCount });
});
exports.file = asyncHandler(async (req, res) => {
  const m = await Message.findById(req.params.msgId); if (!m) throw new ApiError(404, 'Not found');
  const c = await Conversation.findById(m.conversation); if (!c || !mine(c, req.user)) throw new ApiError(404, 'Not found');
  const f = m.attachments.id(req.params.fileId); if (!f) throw new ApiError(404, 'Not found'); res.download(f.path, f.originalName);
});
