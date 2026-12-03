const M = require('../models'); const U = require('../utils'); const alerts = require('./alerts'); const lb = require('./leaderboard');
const hm = (s) => { const [h, m] = (s || '0:0').split(':').map(Number); return h * 60 + m; };

async function expiry() {
  const mgr = await U.managerIds();
  for (const a of await alerts.all()) {
    const when = a.daysLeft === null || a.daysLeft === undefined ? '' : a.daysLeft < 0 ? 'expired' : a.daysLeft === 0 ? 'expires today' : `expires in ${a.daysLeft} day(s)`;
    const msg = a.kind === 'stepney' ? `${a.subject} has no stepney available` : `${a.title} – ${a.subject} ${when}`.trim();
    const type = a.kind === 'licence' ? 'licence_expiry' : a.kind === 'service' ? 'service_due' : a.kind === 'stepney' ? 'stepney' : 'doc_expiry';
    const key = `${a.id}:${a.level}`;
    await U.notify(mgr, a.kind === 'service' ? 'Service due' : a.kind === 'stepney' ? 'Stepney not available' : 'Expiry alert', msg, type, key);
    if (a.driverUser) await U.notify([a.driverUser], 'Licence expiry', msg, type, key);
  }
}
async function gps() {
  const S = await M.getSettings(); const limit = new Date(Date.now() - Math.max(S.gpsIntervalSec * 3, 120) * 1000); const mgr = await U.managerIds();
  const today = U.dayStr();
  const open = await M.Attendance.find({ date: today, status: 'present', checkOut: null }).distinct('driver');
  const onTrip = await M.Trip.find({ status: 'ongoing' }).distinct('driver');
  const ids = [...new Set([...open, ...onTrip].map(String))];
  for (const d of await M.Driver.find({ _id: { $in: ids }, 'gps.lastAt': { $lt: limit }, 'gps.alerted': { $ne: true } })) {
    await M.Driver.updateOne({ _id: d._id }, { 'gps.alerted': true });
    const lastAtStr = d.gps?.lastAt ? new Date(d.gps.lastAt).toISOString() : 'recently';
    await U.notify(mgr, 'GPS updates stopped', `${d.name}: no location since ${lastAtStr}. Last known location is shown as stale.`, 'gps');
  }
}
async function noShow() {
  const S = await M.getSettings(); const now = U.minutesNow(); const today = U.dayStr(); const mgr = await U.managerIds();
  for (const sh of S.shifts) {
    const since = (now - hm(sh.start) + 1440) % 1440;
    if (since < 30 || since > 240) continue;
    for (const d of await M.Driver.find({ shift: sh.name, status: 'active', deleted: { $ne: true } })) {
      if (await M.Attendance.exists({ driver: d._id, date: today })) continue;
      if (await require('./availability').unavailable(d._id, new Date())) continue;
      await U.notify(mgr, 'Driver not reporting', `${d.name} has not checked in for ${sh.name}.`, 'no_show', `noshow:${d._id}:${today}`);
    }
  }
}
exports.start = () => {
  const run = (name, fn) => fn().catch((e) => console.error(`job ${name}:`, e.message));
  const tick = () => { run('expiry', expiry); run('leaderboard', lb.closePreviousMonth); };
  tick(); setInterval(tick, 6 * 3600e3);
  setInterval(() => { run('gps', gps); run('noshow', noShow); }, 5 * 60e3);
};
