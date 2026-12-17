exports.todayStr = (d = new Date()) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};
exports.monthRange = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const last = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
  return { start, end, daysInMonth: last, y, m };
};
exports.isWeekend = (dateStr) => {
  const d = new Date(dateStr + 'T00:00:00');
  return d.getDay() === 0 || d.getDay() === 6;
};
exports.eachDay = (from, to) => {
  const out = [];
  const d = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  while (d <= end) { out.push(exports.todayStr(d)); d.setDate(d.getDate() + 1); }
  return out;
};
exports.weekdaysInMonth = (ym) => {
  const { start, end } = exports.monthRange(ym);
  return exports.eachDay(start, end).filter((d) => !exports.isWeekend(d)).length;
};
