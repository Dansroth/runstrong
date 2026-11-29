/* RunStrong — unit tests for the creature (v82).
   Run: node tools/test-creature.js      (no dependencies, no build step)

   Covers the promises the creature screen makes: XP is earned for showing up
   and never taken away; a short session still counts; PR XP is capped; a
   comeback pays instead of costing; levels get steadily harder and the
   stages sit where the screen says; the stats are bounded, null until there
   is something to measure, and the branch follows them.
   See the CREATURE header in js/program.js for the reasoning. */
'use strict';

const P = require('../js/program.js');
const {
  CREATURE_XP: X, CREATURE_STAGES, CREATURE_MAX_LEVEL, PHYS_PRIORITY, PHYS_TARGETS, dadd,
  creatureLevelCost, creatureXpFor, creatureLevel, creatureStage, creatureNextStage, creatureDayXp,
  creatureXp, creatureReachedOn, creatureStats, creatureBranch, creatureMood, creatureWeeksTo,
} = P;

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, detail) { if (cond) { pass++; return; } fail++; fails.push(name + (detail ? '\n      ' + detail : '')); }
function eq(name, got, want) { ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
const sum = parts => parts.reduce((a, p) => a + p[1], 0);

console.log('\nLevels');
eq('level 1 at 0 XP', creatureLevel(0).level, 1);
eq('negative XP is level 1', creatureLevel(-50).level, 1);
eq('first level costs the base', creatureLevelCost(1), 500);
for (let l = 1; l < CREATURE_MAX_LEVEL - 1; l++) {
  ok(`level ${l + 1} costs more than level ${l}`, creatureLevelCost(l + 1) > creatureLevelCost(l));
  ok(`cost ${l} is a multiple of 5`, creatureLevelCost(l) % 5 === 0);
}
for (let l = 1; l <= CREATURE_MAX_LEVEL; l++) {
  const need = creatureXpFor(l);
  eq(`exactly ${need} XP is level ${l}`, creatureLevel(need).level, l);
  if (l > 1) eq(`one short of level ${l} is level ${l - 1}`, creatureLevel(need - 1).level, l - 1);
  const c = creatureLevel(need + 7);
  ok(`progress within level ${l} is consistent`, l === CREATURE_MAX_LEVEL || (c.into === 7 && c.need === creatureLevelCost(l)));
}
eq('level is capped', creatureLevel(1e12).level, CREATURE_MAX_LEVEL);

console.log('\nStages');
eq('stages start at 1, 5, 10, 15, 20', CREATURE_STAGES.map(s => s.from), [1, 5, 10, 15, 20]);
for (let l = 1; l <= 30; l++) {
  const st = creatureStage(l);
  ok(`level ${l} stage starts at or below it`, st.from <= l);
  const nx = creatureNextStage(l);
  ok(`level ${l} next stage is above it`, !nx || nx.from > l);
}
eq('level 9 is juvenile', creatureStage(9).id, 'juvenile');
eq('level 10 has evolved', creatureStage(10).id, 'evolved');
eq('no stage after final', creatureNextStage(25), null);
/* A realistic full week: 5 lifts, 2 cardio with HR, 2 mobility, 3 resets, 7 check-ins, 3 PRs. */
const week = 5 * X.lift + 2 * (X.cardio + X.cardioHr) + 2 * X.mobility + 3 * X.reset + 7 * X.checkin + 3 * X.pr;
const wk = lvl => creatureXpFor(lvl) / week;
ok('first evolution takes 2–6 full weeks', wk(5) >= 2 && wk(5) <= 6, wk(5).toFixed(1));
ok('the branch takes 6–16 full weeks', wk(10) >= 6 && wk(10) <= 16, wk(10).toFixed(1));
ok('final form takes 9–18 months of full weeks', wk(20) >= 39 && wk(20) <= 78, wk(20).toFixed(1));

console.log('\nXP per day');
eq('nothing earns nothing', sum(creatureDayXp({ date: '2026-12-01' })), 0);
eq('a full lift', sum(creatureDayXp({ date: 'd', lift: { done: 20, planned: 20, prs: 0 } })), X.lift);
eq('60% of sets is a full lift', sum(creatureDayXp({ date: 'd', lift: { done: 12, planned: 20 } })), X.lift);
eq('under 60% is a short lift', sum(creatureDayXp({ date: 'd', lift: { done: 11, planned: 20 } })), X.liftShort);
ok('a short lift still beats nothing', X.liftShort > 0);
eq('zero planned sets is a full lift, not a division by zero', sum(creatureDayXp({ date: 'd', lift: { done: 0, planned: 0 } })), X.lift);
for (let prs = 0; prs <= 12; prs++) eq(`${prs} PRs capped at ${X.prCap}`, sum(creatureDayXp({ date: 'd', lift: { done: 1, planned: 1, prs } })), X.lift + Math.min(prs, X.prCap) * X.pr);
eq('cardio', sum(creatureDayXp({ date: 'd', cardio: { hr: false } })), X.cardio);
eq('cardio with heart rate', sum(creatureDayXp({ date: 'd', cardio: { hr: true } })), X.cardio + X.cardioHr);
eq('mobility includes the reset — not counted twice', sum(creatureDayXp({ date: 'd', mobility: true, reset: true })), X.mobility);
eq('reset alone', sum(creatureDayXp({ date: 'd', reset: true })), X.reset);
eq('check-in', sum(creatureDayXp({ date: 'd', checkin: true })), X.checkin);
ok('a lift is worth more than cardio', X.lift > X.cardio + X.cardioHr);

console.log('\nHistory, comebacks, and nothing taken away');
const days = [];
let d = '2026-11-30';
for (let i = 0; i < 120; i++, d = dadd(d, 1)) {
  if (i >= 40 && i < 52) continue;   // twelve days off
  days.push({ date: d, lift: i % 7 < 5 ? { done: 18, planned: 20, prs: i % 3 } : null, cardio: i % 7 >= 5 ? { hr: i % 2 === 0 } : null, checkin: true });
}
const H = creatureXp(days);
ok('XP total equals the sum of the days', H.xp === H.events.reduce((a, e) => a + e.xp, 0));
ok('running total never goes down', H.events.every((e, i) => i === 0 || e.total >= H.events[i - 1].total));
eq('exactly one comeback after the twelve-day gap', H.events.filter(e => e.parts.some(p => p[0] === 'Comeback')).length, 1);
eq('the comeback lands on the first day back', H.events.find(e => e.parts.some(p => p[0] === 'Comeback')).date, dadd('2026-11-30', 52));
const shuffled = days.slice().reverse();
eq('order of input does not matter', creatureXp(shuffled).xp, H.xp);
eq('the first ever session is not a comeback', creatureXp([{ date: '2026-12-01', lift: { done: 1, planned: 1 } }]).xp, X.lift);
eq('a check-in alone does not count as training for comebacks', creatureXp([
  { date: '2026-12-01', lift: { done: 1, planned: 1 } }, { date: '2026-12-20', checkin: true }, { date: '2026-12-21', cardio: {} },
]).xp, X.lift + X.checkin + X.cardio + X.revival);
eq('a gap of exactly 7 days is not a comeback', creatureXp([{ date: '2026-12-01', cardio: {} }, { date: '2026-12-08', cardio: {} }]).xp, 2 * X.cardio);
eq('8 days is', creatureXp([{ date: '2026-12-01', cardio: {} }, { date: '2026-12-09', cardio: {} }]).xp, 2 * X.cardio + X.revival);
eq('empty history', creatureXp([]).xp, 0);
const lv = creatureLevel(H.xp).level;
const on = creatureReachedOn(H.events, lv);
ok('the day a level was reached is in the history', !!on && H.events.some(e => e.date === on));
eq('a level not reached has no date', creatureReachedOn(H.events, lv + 1), null);
eq('level 1 is reached on the first event', creatureReachedOn(H.events, 1), H.events[0].date);

console.log('\nMood');
eq('no training yet is an egg', creatureMood(null, '2026-12-01'), 'egg');
for (let gap = 0; gap <= 20; gap++) {
  const m = creatureMood('2026-12-01', dadd('2026-12-01', gap));
  eq(`${gap} days since training`, m, gap <= 3 ? 'energetic' : gap <= 7 ? 'relaxed' : 'asleep');
}

console.log('\nStats');
const empty = creatureStats({});
eq('nothing to measure is null, not zero', empty, { strength: null, size: null, engine: null, discipline: null });
eq('all lifts up is 100', creatureStats({ lifts: { up: 5, flat: 0, down: 0 } }).strength, 100);
eq('holding strength counts half', creatureStats({ lifts: { up: 0, flat: 4, down: 0 } }).strength, 50);
eq('all down is 0', creatureStats({ lifts: { up: 0, flat: 0, down: 3 } }).strength, 0);
const atTarget = {}; for (const m of PHYS_PRIORITY) atTarget[m] = PHYS_TARGETS[m][0];
eq('every priority muscle at its weekly minimum is 100', creatureStats({ sets: atTarget }).size, 100);
const over = {}; for (const m of PHYS_PRIORITY) over[m] = PHYS_TARGETS[m][1] * 3;
eq('more sets than the minimum does not go past 100 (no reward for junk volume)', creatureStats({ sets: over }).size, 100);
const half = {}; for (const m of PHYS_PRIORITY) half[m] = PHYS_TARGETS[m][0] / 2;
eq('half the minimum is 50', creatureStats({ sets: half }).size, 50);
eq('cardio at target', creatureStats({ cardioMins: 360, cardioTarget: 360 }).engine, 100);
eq('cardio over target is capped', creatureStats({ cardioMins: 900, cardioTarget: 360 }).engine, 100);
eq('no cardio when some was planned is 0', creatureStats({ cardioMins: 0, cardioTarget: 360, planned: 4 }).engine, 0);
eq('discipline', creatureStats({ done: 15, planned: 20 }).discipline, 75);
eq('discipline is capped', creatureStats({ done: 30, planned: 20 }).discipline, 100);
for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) {
  const s = creatureStats({ lifts: { up: a, flat: b, down: 10 - a }, cardioMins: a * 40, cardioTarget: 360, done: b, planned: 10, sets: { chest: a * 2, back: b * 2 } });
  ok(`stats bounded (${a},${b})`, Object.values(s).every(v => v === null || (v >= 0 && v <= 100 && Number.isInteger(v))), JSON.stringify(s));
}

console.log('\nBranch');
eq('all equal is hybrid', creatureBranch({ strength: 60, size: 60, engine: 60 }), 'hybrid');
eq('within 15 is hybrid', creatureBranch({ strength: 70, size: 55, engine: 62 }), 'hybrid');
eq('strength leads is titan', creatureBranch({ strength: 90, size: 60, engine: 40 }), 'titan');
eq('size leads is titan', creatureBranch({ strength: 50, size: 90, engine: 40 }), 'titan');
eq('engine leads is strider', creatureBranch({ strength: 40, size: 50, engine: 90 }), 'strider');
eq('discipline does not steer it', creatureBranch({ strength: 60, size: 60, engine: 60, discipline: 0 }), 'hybrid');
eq('nulls are treated as zero', creatureBranch({ strength: null, size: null, engine: 80 }), 'strider');
eq('no stats at all is hybrid', creatureBranch(null), 'hybrid');

console.log('\nPace');
eq('no recent XP has no estimate', creatureWeeksTo(3, 1200, 0), null);
eq('final form has no next stage', creatureWeeksTo(22, creatureXpFor(22), 3000), null);
const wks = creatureWeeksTo(1, 0, 3200);   // 800/week
eq('weeks to juvenile at 800 XP a week', wks, Math.ceil(creatureXpFor(5) / 800));
ok('never under a week', creatureWeeksTo(4, creatureXpFor(5) - 1, 99999) === 1);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log('\nFailures:'); for (const f of fails) console.log('  ✗ ' + f); process.exit(1); }
