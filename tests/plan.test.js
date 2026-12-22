const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/plan.js');

const raceFor = weeks => P.addDays(P.PLAN_START, weeks * 7 - 1); // domingo de la última semana

test('el plan por defecto son 25 semanas de lunes a domingo de carrera', () => {
  const s = P.buildSchedule(P.DEFAULT_RACE);
  assert.equal(s.length, P.BASE_WEEKS);
  assert.equal(new Date(P.PLAN_START + 'T12:00:00Z').getUTCDay(), 1);
  assert.equal(P.addDays(s.at(-1).start, 6), P.DEFAULT_RACE);
});

test('cualquier fecha admitida conserva controles, afine, descargas y orden de fases', () => {
  const order = P.PHASES.map(p => p.id);
  for (let n = P.MIN_WEEKS; n <= P.MAX_WEEKS; n++) for (let back = 0; back < 7; back++) {
    const race = P.addDays(raceFor(n), -back);
    assert.equal(P.raceDateError(race), '');
    const s = P.buildSchedule(race);
    assert.equal(s.length, n);
    assert.deepEqual(s.slice(-3).map(w => w.n), [23, 24, 25]);
    const last = P.dayDiff(s.at(-1).start, race);
    assert.ok(last >= 0 && last <= 6, 'la carrera cae en la última semana');
    s.forEach((w, k) => k && assert.ok(order.indexOf(w.ph) >= order.indexOf(s[k - 1].ph)));
    let run = 0;
    s.forEach(w => { run = w.d || w.ph === 'reset' ? 0 : run + 1; if (w.ph !== 'taper') assert.ok(run <= 3, `más de 3 semanas de carga con ${n}`); });
    P.buildChecks(s, race).filter(c => c.n).forEach(c => assert.ok(c.date > P.PLAN_START && c.date <= race));
  }
});

test('rechaza fechas imposibles', () => {
  assert.ok(P.raceDateError(raceFor(P.MIN_WEEKS - 1)));
  assert.ok(P.raceDateError(raceFor(P.MAX_WEEKS + 1)));
  assert.ok(P.raceDateError(''));
  assert.ok(P.raceDateError('2027-13-45'));
});

test('ninguna simulación sin su control y ningún marcador mal escrito', () => {
  const sims = P.WEEKS.filter(w => w.sab.sim).map(w => [w.n, w.sab.sim]);
  assert.deepEqual(sims, P.CHECKS.filter(c => c.type === 'sim').map(c => [c.n, c.id]));
  const tokens = JSON.stringify(P.WEEKS).match(/\{[a-z][^{}"]*\}/g);
  tokens.forEach(t => assert.match(t, /^\{((push|pull|farm|bag):\d+|ball|p:(serie|tempo|hx))\}$/));
});
