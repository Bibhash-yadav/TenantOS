const asyncHandler = require('../utils/asyncHandler');
const { Tenant, Department, Team, User } = require('../models');
const audit = require('../utils/audit');
const ApiError = require('../utils/ApiError');

exports.get = asyncHandler(async (req, res) => res.json(await Tenant.findById(req.tenant._id).populate('plan')));
exports.update = asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.tenant._id);
  ['name', 'email', 'phone', 'address', 'website', 'industry'].forEach((k) => { if (req.body[k] !== undefined) t[k] = req.body[k]; });
  if (req.body.logo !== undefined) {
    const logo = req.body.logo;
    if (!logo) t.logo = undefined;                                                        // remove
    else {
      if (typeof logo !== 'string' || logo.length > 150000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(logo)) throw new ApiError(400, 'Logo must be a PNG, JPEG or WebP image under about 100 KB');
      t.logo = logo;
    }
  }
  const s = req.body.settings || {};
  ['workStart', 'lateAfterMinutes', 'halfDayMinutes', 'workingDays', 'currency'].forEach((k) => { if (s[k] !== undefined) t.settings[k] = s[k]; });
  if (s.allowTeamLeaderPasswordReset !== undefined) t.settings.allowTeamLeaderPasswordReset = s.allowTeamLeaderPasswordReset === true;
  await t.save(); audit(req, 'update', 'Company', t._id, s.allowTeamLeaderPasswordReset !== undefined ? { allowTeamLeaderPasswordReset: t.settings.allowTeamLeaderPasswordReset } : undefined);
  res.json(t);
});
// Department details: head, manager, team leaders and employees
exports.departmentDetail = asyncHandler(async (req, res) => {
  const d = await Department.findById(req.params.id).populate('head manager', 'name employeeId');
  if (!d) throw new ApiError(404, 'Department not found');
  const [teams, employees] = await Promise.all([Team.find({ department: d._id }).populate('leader', 'name'), User.find({ department: d._id, status: 'active' }).select('name employeeId designation team role').populate('designation team', 'name')]);
  res.json({ department: d, teams, employees });
});
exports.teamDetail = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id).populate('leader department', 'name');
  if (!t) throw new ApiError(404, 'Team not found');
  res.json({ team: t, members: await User.find({ ...require('../utils/teams').memberQuery(t._id), status: 'active' }).select('name employeeId designation').populate('designation', 'name') });
});
