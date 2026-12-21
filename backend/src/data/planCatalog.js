// Default subscription catalogue (INR). Seeded once by bootstrap.js; afterwards the Super Admin manages plans in the UI.
const { MODULES } = require('../models/Plan');

const BASIC = ['employees', 'departments', 'attendance', 'leave', 'documents', 'projects', 'tasks', 'reports'];
const PRO = [...BASIC, 'payroll', 'performance'];
const ULTRA = [...PRO, 'recruitment'];

const TERMS = [['Monthly', 30], ['Quarterly', 90], ['Half-Yearly', 183], ['Yearly', 365], ['3 Years', 1095]];

// [tier name, employees, modules, [monthly, quarterly, half-yearly, yearly, 3 years]]
const TIERS = [
  ['Basic', 100, BASIC, [999, 2699, 4999, 8999, 23999]],
  ['Pro', 250, PRO, [1499, 3999, 7499, 13999, 37999]],
  ['Ultra Pro', 500, ULTRA, [1999, 5499, 9999, 18999, 49999]],
  ['Professional', 1000, MODULES, [2999, 7999, 14999, 27999, 74999]],
  ['Enterprise', 10000, MODULES, [9999, 26999, 49999, 89999, 239999]],
  ['Business Plus', 2500, MODULES, [5999, 15999, 29999, 54999, 149999]],
  ['Corporate', 10000, MODULES, [14999, 39999, 74999, 134999, 359999]],
  ['Corporate Plus', 25000, MODULES, [24999, 67999, 124999, 224999, 599999]],
  ['Ultimate Enterprise', 50000, MODULES, [49999, 134999, 249999, 449999, 1199999]],
  ['Global Enterprise', 100000, MODULES, [99999, 269999, 499999, 899999, 2399999]],
];

module.exports = TIERS.flatMap(([tier, maxEmployees, modules, prices]) =>
  TERMS.map(([label, durationDays], i) => ({ name: `${tier} ${label}`, price: prices[i], durationDays, maxEmployees, modules, active: true })));
