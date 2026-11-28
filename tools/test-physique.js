/* RunStrong — unit tests for the physique programme (v81).
   Run: node tools/test-physique.js      (no dependencies, no build step)

   Covers what the overhaul rests on: the calendar hands over on 30 Nov 2026
   without touching what was lived; every session resolves to exercises the
   joint status allows, for every status, in every week; the double-
   progression engine moves weight only by increments that exist and never
   yo-yos; the daily guidance trims sets and never load; the recovery-week
   and joint-ladder rules fire on the fixtures they should and stay quiet on
   the ones they should not; and every exercise the programme can schedule
   carries the copy the app shows for it.
   See the PHYSIQUE PROGRAM header in js/program.js for the reasoning. */
'use strict';

const P = require('../js/program.js');
const fs = require('fs');
const path = require('path');
const {
  EXERCISES, TEMPLATES, MUSCLE_MAP, INSIGHTS, HOWTO, dadd, phaseKeyFromLabel, PHASE_POLICY, fitToMinutes, materializeTemplate, setsByMuscle,
  PHYS_START, PHYS_BLOCK_WEEKS, PHYS_BLOCKS, PHYS_AREAS, PHYS_RISK, PHYS_THEMES, PHYS_ARC, PHYS_SESSIONS, PHYS_ORDER, PHYS_LAYOUT, PHYS_INC, PHYS_LP,
  PHYS_ROUTINES, PHYS_PREP, PHYS_COOL, PHYS_Z2_TARGET, PHYS_BRIDGE, PHYS_TARGETS, PHYS_PRIORITY, PHYS_EXERCISES, PHYS_MOVES, WHY_PHYS,
  physAllowed, physBlockedBy, physTouches, physRange, physSlotOptions, physWhere, isPhysTpl, materializePhys, physInc, physPrescription,
  physGuidance, physRecoverySignal, physLadder, physUnlocks, physRoutine, physZ2Target, physCardioMins, buildProgram, buildLegacyProgram, buildPhysique,
} = P;

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  fail++; if (fails.length < 60) fails.push(name + (detail ? '\n      ' + detail : ''));
}
function eq(name, got, want) { ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
function group(name) { console.log('\n' + name); }

const DAN = { back: 2, groin: 2, shoulder: 1 };          // the status the migration seeds
const CLEAR = { back: 0, groin: 0, shoulder: 0 };
const ALL = { back: 2, groin: 2, shoulder: 2 };
const STATUSES = [];
for (let b = 0; b < 3; b++) for (let g = 0; g < 3; g++) for (let s = 0; s < 3; s++) STATUSES.push({ back: b, groin: g, shoulder: s });
const WEEKS = Array.from({ length: PHYS_BLOCKS * PHYS_BLOCK_WEEKS }, (_, i) => dadd(PHYS_START, i * 7));
const mat = (id, date, inj, extra) => materializePhys(id, date, null, Object.assign({ injuries: inj }, extra || {}));
const ids = t => t.items.map(i => i[0]);

/* ===================================================================
   1. the calendar
   =================================================================== */
group('calendar: the lived weeks are untouched, the new programme starts on Mon 30 Nov 2026');
{
  const prog = buildProgram(), legacy = buildLegacyProgram();
  const lived = prog.weeks.filter(w => w.days[0].date < PHYS_START);
  const phys = prog.weeks.filter(w => w.days[0].date >= PHYS_START);
  eq('PHYS_START is a Monday', new Date(PHYS_START + 'T12:00').getDay(), 1);
  eq('a full year of physique weeks', phys.length, P.PHYS_CAL_BLOCKS * PHYS_BLOCK_WEEKS);
  ok('the roadmap horizon fits inside the calendar', PHYS_BLOCKS <= P.PHYS_CAL_BLOCKS && P.PHYS_CAL_BLOCKS * PHYS_BLOCK_WEEKS === 52);
  ok('week numbers run on without a gap', prog.weeks.every((w, i) => w.num === i + 1));
  let prev = null, contiguous = true;
  for (const w of prog.weeks) for (const d of w.days) { if (prev && dadd(prev, 1) !== d.date) contiguous = false; prev = d.date; }
  ok('every date from the first day to the last appears exactly once, in order', contiguous);
  eq('the last lived day is the Sunday before', lived[lived.length - 1].days.slice(-1)[0].date, dadd(PHYS_START, -1));
  eq('the calendar ends on Sun 28 Nov 2027', prev, '2027-11-28');
  for (let i = 0; i < lived.length; i++) for (let j = 0; j < lived[i].days.length; j++) {
    const a = lived[i].days[j], b = legacy.weeks[i].days[j];
    if (a.date === PHYS_BRIDGE.date) continue;
    ok(`lived day ${a.date} is exactly the legacy day`, JSON.stringify(a) === JSON.stringify(b));
  }
  const bridge = lived[lived.length - 1].days.find(d => d.date === PHYS_BRIDGE.date);
  ok('the bridge Sunday is easy cardio, not intervals and not a lift', bridge && bridge.kind === 'cardio' && bridge.cardio.type === 'easy' && bridge.optional === true);
  for (const w of phys) {
    eq(`${w.monday}: seven days`, w.days.length, 7);
    eq(`${w.monday}: phase maps to the phys policy`, phaseKeyFromLabel(w.phase), 'phys');
    eq(`${w.monday}: Mon Tue Wed Fri Sat are the five sessions, in order`, [0, 1, 2, 4, 5].map(i => w.days[i].tpl), PHYS_ORDER);
    ok(`${w.monday}: every lift names a real template`, [0, 1, 2, 4, 5].every(i => w.days[i].kind === 'lift' && TEMPLATES[w.days[i].tpl] && w.days[i].title));
    ok(`${w.monday}: Thursday is easy cardio with mobility`, w.days[3].kind === 'cardio' && w.days[3].mobility && w.days[3].cardio.type === 'easy' && w.days[3].cardio.mins >= 30);
    ok(`${w.monday}: Sunday is short run intervals with mobility, and it counts`, w.days[6].kind === 'cardio' && w.days[6].mobility && (w.days[6].cardio.type === 'hiit' || w.days[6].cardio.type === 'test') && w.days[6].cardio.mins <= 40 && !w.days[6].optional && !w.days[3].optional);
    ok(`${w.monday}: both cardio days are runs, and no rower anywhere`, /run/i.test(w.days[3].title) && /run/i.test(w.days[6].title) && [3, 6].every(d => !/rower/i.test(w.days[d].sub)));
    ok(`${w.monday}: the intervals never exceed 4 × 4 and start gently`, (() => { if (w.days[6].cardio.type === 'test') return /12 min/.test(w.days[6].cardio.main); const m = w.days[6].cardio.main.match(/(\d) × (\d) min/); return m && +m[2] <= 4 && (w.monday !== PHYS_START || (+m[1] === 4 && +m[2] === 2)); })());
  }
  ok('legs never sit next to legs', phys.every(w => w.days.filter(d => d.tpl === 'physLegs').length === 1));
  eq('the layout constant agrees with the calendar', PHYS_LAYOUT.filter(k => PHYS_SESSIONS[k]), PHYS_ORDER);
  eq('buildPhysique is what buildProgram appends', JSON.stringify(buildPhysique().map(w => w.days)), JSON.stringify(phys.map(w => w.days)));
  ok('phys and physDeload policies exist', !!PHASE_POLICY.phys && !!PHASE_POLICY.physDeload && PHASE_POLICY.physDeload.allowUp === false);
  eq('"Rebuild" in a label does not fall through to the build policy', phaseKeyFromLabel('Physique — block 1 · Rebuild · week 1'), 'phys');
}

group('where a date sits: block, week, theme, arc');
{
  eq('nothing before the start', physWhere(dadd(PHYS_START, -1)), null);
  const first = physWhere(PHYS_START);
  eq('day one is block 1 week 1', [first.block, first.week, first.theme.key, first.arc.key], [0, 1, 'rebuild', 'calibrate']);
  eq('the Sunday of week 4 is still block 1', [physWhere(dadd(PHYS_START, 27)).block, physWhere(dadd(PHYS_START, 27)).week], [0, 4]);
  eq('day 29 opens block 2', [physWhere(dadd(PHYS_START, 28)).block, physWhere(dadd(PHYS_START, 28)).week, physWhere(dadd(PHYS_START, 28)).theme.key], [1, 1, 'stretch']);
  eq('the themes run in order', [0, 1, 2, 3, 4, 5].map(b => physWhere(dadd(PHYS_START, b * 28)).theme.key), ['rebuild', 'stretch', 'density', 'strength', 'rebuild', 'stretch']);
  eq('the second pass is cycle 1', physWhere(dadd(PHYS_START, 4 * 28)).cycle, 1);
  eq('every block walks calibrate → build → push → peak', [0, 7, 14, 21].map(d => physWhere(dadd(PHYS_START, d)).arc.key), PHYS_ARC.map(a => a.key));
  ok('week 1 is the easiest and week 4 the hardest', PHYS_ARC[0].rir[1] > PHYS_ARC[3].rir[1] && PHYS_ARC[3].rir[0] === 0);
  ok('it keeps resolving after the calendar ends', physWhere('2028-01-03') && physWhere('2028-01-03').theme);
}

/* ===================================================================
   2. the library
   =================================================================== */
group('library: everything a session can schedule is a complete exercise');
const schedulable = new Set();
for (const id of PHYS_ORDER) for (const sl of PHYS_SESSIONS[id].slots) for (const ex of physSlotOptions(sl)) schedulable.add(ex);
{
  const RUN_CLAIM = /\bstride\b|\brace\b|marathon|running economy|21\.1|\brunner|Running is|late-race|downhill/i;
  ok('the programme can draw on a real library', schedulable.size >= 70, String(schedulable.size));
  for (const ex of [...schedulable].sort()) {
    const e = EXERCISES[ex];
    ok(`${ex}: exists`, !!e);
    if (!e) continue;
    ok(`${ex}: has a risk rating`, Array.isArray(PHYS_RISK[ex]) && PHYS_RISK[ex].length === 3 && PHYS_RISK[ex].every(v => v === 0 || v === 1 || v === 2));
    ok(`${ex}: is in the muscle map`, Array.isArray(MUSCLE_MAP[ex]) && MUSCLE_MAP[ex].length > 0);
    ok(`${ex}: has a cue`, typeof e.cue === 'string' && e.cue.length > 10);
    ok(`${ex}: has a why and a deep`, INSIGHTS[ex] && INSIGHTS[ex].why && INSIGHTS[ex].deep && e.why === INSIGHTS[ex].why);
    ok(`${ex}: has how-to steps`, HOWTO[ex] && Array.isArray(HOWTO[ex].steps) && HOWTO[ex].steps.length >= 3 && Array.isArray(e.steps), 'no HOWTO entry');
    ok(`${ex}: a known mode`, ['reps', 'bw', 'time'].includes(e.mode));
    ok(`${ex}: rest and swaps are sane`, e.rest > 0 && Array.isArray(e.swaps) && e.swaps.every(s => EXERCISES[s]));
    for (const f of ['why', 'deep']) ok(`${ex}.${f}: no running-transfer claim`, !RUN_CLAIM.test((INSIGHTS[ex] || {})[f] || ''));
  }
  for (const ex of Object.keys(PHYS_EXERCISES)) ok(`new exercise ${ex} is actually used by a slot`, schedulable.has(ex));
  ok('every rated exercise exists', Object.keys(PHYS_RISK).every(id => EXERCISES[id]), Object.keys(PHYS_RISK).filter(id => !EXERCISES[id]).join(','));
  ok('lengthened-partial list names real exercises', [...PHYS_LP].every(id => EXERCISES[id]));
  for (const id of PHYS_ORDER) {
    ok(`${id} is registered as a template`, TEMPLATES[id] && TEMPLATES[id].phys === true && TEMPLATES[id].est > 0 && isPhysTpl(id));
    ok(`${id}: registry items keep the legacy three-element shape`, TEMPLATES[id].items.every(i => i.length === 3 && EXERCISES[i[0]] && i[1] > 0 && i[2] > 0));
  }
  ok('legacy templates still resolve', ['hypPush', 'hypLowerQ', 'upperA'].every(id => materializeTemplate(id, '2026-10-05', P.HYPER_START).items.length > 0));
}

group('what this athlete\'s own log said about each joint is honoured');
{
  eq('cable flyes hurt the shoulder: off unless it is clear', [physAllowed('cableflye', { shoulder: 1 }), physAllowed('cableflye', CLEAR)], [false, true]);
  eq('the pec-deck did not: fine on Careful', physAllowed('pecdeck', { shoulder: 1 }), true);
  for (const ex of ['squat', 'rdl', 'tbarrow', 'pendlayrow', 'goodmorning', 'ohp', 'declinesitup', 'abwheel']) ok(`${ex} is off until the back is clear`, !physAllowed(ex, { back: 1 }) && physAllowed(ex, CLEAR));
  for (const ex of ['legpress', 'hacksquat', 'backext', 'hipthrust', 'cablerow', 'bbcurl', 'cablecrunch']) ok(`${ex} returns when the back is on Careful`, !physAllowed(ex, { back: 2 }) && physAllowed(ex, { back: 1 }));
  for (const ex of ['copen', 'adductor', 'squat']) ok(`${ex} is off until the groin is clear`, !physAllowed(ex, { groin: 1 }));
  /* Dan, 28 Nov: only squeezing the legs together hurts. Split-stance work
     waits for Careful rather than Clear; sagittal leg presses are not
     rated for the groin at all (the back still gates them). */
  for (const ex of ['bss', 'revlunge', 'walkinglunge']) ok(`${ex} is off on groin Protect, back on Careful`, !physAllowed(ex, { groin: 2 }) && physAllowed(ex, { groin: 1 }));
  for (const ex of ['dip', 'uprightrow', 'dbflye', 'pullover', 'ohp']) ok(`${ex} is off until the shoulder is clear`, !physAllowed(ex, { shoulder: 1 }));
  for (const ex of ['csrow', 'sealrow', 'incrow', 'machpress', 'incmach', 'legext', 'legcurl', 'addsqueeze', 'deadbug', 'plank', 'pushdown', 'preachercurl', 'machlatraise', 'facepull'])
    ok(`${ex} is fine with everything on Protect`, physAllowed(ex, ALL));
  eq('blockedBy names the joint', physBlockedBy('squat', DAN), ['back', 'groin']);
  eq('touches is about load, not exclusion', physTouches('incline', DAN), ['shoulder']);
  ok('stepping the back down unlocks named exercises', physUnlocks('back', 2, 1).includes('Leg Press') && physUnlocks('back', 2, 1).includes('45° Back Extension'));
  ok('and clearing it unlocks the squat and the RDL', physUnlocks('back', 1, 0).includes('Back Squat') && physUnlocks('back', 1, 0).includes('Romanian Deadlift'));
  eq('unlock and lock are the same list', physUnlocks('groin', 1, 2), physUnlocks('groin', 2, 1));
}

/* ===================================================================
   3. sessions — every week × every joint status
   =================================================================== */
group('every session, every week, every joint status: allowed, complete, no duplicates');
{
  let n = 0;
  for (const date of WEEKS) for (const inj of STATUSES) for (const id of PHYS_ORDER) {
    const t = mat(id, date, inj);
    const tag = `${id} ${date} ${JSON.stringify(inj)}`;
    n++;
    const bad = t.items.filter(i => !physAllowed(i[0], inj)).map(i => i[0]);
    ok(`${tag}: only allowed exercises`, !bad.length, bad.join(','));
    ok(`${tag}: no exercise twice`, new Set(ids(t)).size === t.items.length, ids(t).join(','));
    ok(`${tag}: at least five exercises`, t.items.length >= 5, String(t.items.length));
    const letters = {};
    for (const i of t.items) if (i[3].ss) letters[i[3].ss] = (letters[i[3].ss] || 0) + 1;
    ok(`${tag}: a superset letter appears exactly twice`, Object.values(letters).every(c => c === 2), JSON.stringify(letters));
    ok(`${tag}: sets, ranges and rests are sane`, t.items.every(i => i[1] >= 1 && i[1] <= 5 && i[3].range[0] < i[3].range[1] && i[2] === i[3].range[0] && i[3].rest >= 30 && i[3].solo >= 30));
    ok(`${tag}: 25 to 42 minutes`, t.est >= 25 && t.est <= 42, String(t.est));
    ok(`${tag}: every item belongs to its slot's pool`, t.items.every(i => i[3].options.includes(i[0])));
    ok(`${tag}: a stand-in says which joint it is standing in for`, t.items.every(i => i[0] === i[3].first ? i[3].sub.length === 0 : true));
  }
  ok('that was the whole grid', n === WEEKS.length * 27 * 5, String(n));
}

group('with every joint on Protect the week still trains everything it is for');
{
  const sets = {};
  for (const id of PHYS_ORDER) for (const [ex, n] of mat(id, PHYS_START, ALL).items) for (const m of MUSCLE_MAP[ex]) sets[m] = (sets[m] || 0) + n;
  for (const m of ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hams', 'core']) ok(`${m} still gets work`, (sets[m] || 0) >= 3, JSON.stringify(sets));
  for (const m of PHYS_PRIORITY) ok(`${m} still reaches the bottom of its band`, sets[m] >= PHYS_TARGETS[m][0] - 2, `${m}: ${sets[m]}`);
}

group('the status the migration seeds: week one, exercise by exercise');
{
  const wk = Object.fromEntries(PHYS_ORDER.map(id => [id, mat(id, PHYS_START, DAN)]));
  eq('Chest & Back A', ids(wk.physCBA), ['incline', 'pullup', 'machpress', 'csrow', 'pecdeck', 'sapulldown', 'facepull']);
  eq('Shoulders & Arms', ids(wk.physSA), ['machshoulder', 'cablelatraise', 'revpec', 'preachercurl', 'ropeext', 'hammercurl', 'pushdown']);
  eq('Legs & Core is machines and rehab only', ids(wk.physLegs), ['legext', 'slegext', 'legcurl', 'gbridge', 'calfseat', 'hipabd', 'addsqueeze', 'pallof']);
  eq('Chest & Back B', ids(wk.physCBB), ['dbbench', 'latpull', 'incmach', 'incrow', 'lowcablefly', 'latraise', 'deadbug']);
  eq('Arms & Delts', ids(wk.physAS), ['dbcurl', 'skullcrusher', 'machlatraise', 'cablereardelt', 'cablecurl', 'machdip', 'revcurl', 'plank']);
  const all = PHYS_ORDER.flatMap(id => ids(wk[id]));
  ok('nothing in the week loads the spine or the groin', all.every(ex => PHYS_RISK[ex][0] === 0 && PHYS_RISK[ex][1] === 0));
  ok('nothing in the week is a 2 for the shoulder', all.every(ex => PHYS_RISK[ex][2] <= 1));
  const legs = wk.physLegs.items;
  eq('the leg press is named as what the leg extension stands in for', [legs[0][3].first, legs[0][3].sub], ['legpress', ['back']]);
  eq('the groin slot is at stage one', legs.find(i => i[3].slot === 'physLegs.add')[0], 'addsqueeze');
  eq('…stage two on Careful', mat('physLegs', PHYS_START, { back: 2, groin: 1, shoulder: 1 }).items.find(i => i[3].slot === 'physLegs.add')[0], 'copenshort');
  eq('…and loaded when clear', mat('physLegs', PHYS_START, CLEAR).items.find(i => i[3].slot === 'physLegs.add')[0], 'adductor');
  eq('back on Careful brings the leg press and a hinge back', ids(mat('physLegs', PHYS_START, { back: 1, groin: 1, shoulder: 1 })).slice(0, 4), ['legpress', 'legext', 'legcurl', 'backext']);
  eq('rebuild week 1: everything is paired (45-minute sessions), the rear delts finish alone', wk.physCBA.items.map(i => i[3].ss), ['A', 'A', 'B', 'B', 'C', 'C', null]);
  ok('rebuild: every loaded lift carries the slow-lowering cue', wk.physCBA.items.every(i => i[3].tech === 'tempo'));
  eq('week 1 descriptor', [wk.physCBA.phys.block, wk.physCBA.phys.week, wk.physCBA.phys.theme, wk.physCBA.phys.arc, wk.physCBA.phys.rir], [0, 1, 'rebuild', 'calibrate', [2, 3]]);
}

group('volume: the week delivers what the plan says it does');
{
  const weekly = (date, inj) => {
    const sets = {}; let total = 0;
    for (const id of PHYS_ORDER) for (const [ex, n] of mat(id, date, inj).items) { total += n; for (const m of MUSCLE_MAP[ex]) sets[m] = (sets[m] || 0) + n; }
    return { sets, total };
  };
  for (const [label, inj] of [['seeded status', DAN], ['all clear', CLEAR]]) for (const date of WEEKS) {
    const { sets, total } = weekly(date, inj);
    ok(`${label} ${date}: 90–120 sets a week`, total >= 90 && total <= 120, String(total));
    for (const m of PHYS_PRIORITY) ok(`${label} ${date}: ${m} inside its band`, sets[m] >= PHYS_TARGETS[m][0] && sets[m] <= PHYS_TARGETS[m][1] + 4, `${m}: ${sets[m]} vs ${PHYS_TARGETS[m]}`);
    for (const m of ['quads', 'hams', 'calves', 'core']) ok(`${label} ${date}: ${m} at least a holding dose`, (sets[m] || 0) >= PHYS_TARGETS[m][0], `${m}: ${sets[m]}`);
  }
  for (let b = 0; b < PHYS_BLOCKS; b++) {
    const w = i => weekly(dadd(PHYS_START, (b * 4 + i) * 7), DAN).total;
    ok(`block ${b + 1}: weeks 1-2 match, weeks 3-4 add sets`, w(0) === w(1) && w(2) > w(1) && w(3) === w(2), [w(0), w(1), w(2), w(3)].join('/'));
  }
  const chestDays = PHYS_ORDER.filter(id => mat(id, PHYS_START, DAN).items.some(i => MUSCLE_MAP[i[0]].includes('chest') && i[3].kind === 'comp'));
  ok('chest and back are trained on two days, arms on at least two', chestDays.length === 2
    && PHYS_ORDER.filter(id => mat(id, PHYS_START, DAN).items.some(i => MUSCLE_MAP[i[0]].includes('biceps'))).length >= 2);
  ok('side delts three days a week', PHYS_ORDER.filter(id => ids(mat(id, PHYS_START, DAN)).some(ex => /latraise/.test(ex))).length === 3);
}

group('blocks: fixed inside, different across');
{
  for (const inj of [DAN, CLEAR]) for (let b = 0; b < PHYS_BLOCKS; b++) {
    const wk = i => PHYS_ORDER.map(id => ids(mat(id, dadd(PHYS_START, (b * 4 + i) * 7), inj)).join(',')).join('|');
    ok(`block ${b + 1}: the same exercises all four weeks`, wk(0) === wk(1) && wk(1) === wk(2) && wk(2) === wk(3));
    if (b > 0) {
      const a = new Set(PHYS_ORDER.flatMap(id => mat(id, dadd(PHYS_START, (b - 1) * 28), inj).items.map(i => i[3].slot + '=' + i[0])));
      const c = PHYS_ORDER.flatMap(id => mat(id, dadd(PHYS_START, b * 28), inj).items.map(i => i[3].slot + '=' + i[0]));
      const changed = c.filter(x => !a.has(x)).length;
      ok(`block ${b} → ${b + 1}: at least a third of the slots change exercise`, changed >= c.length / 3, `${changed} of ${c.length}`);
    }
  }
  const b1 = PHYS_ORDER.flatMap(id => mat(id, PHYS_START, CLEAR).items.map(i => i[3].slot + '=' + i[0]));
  const b5 = PHYS_ORDER.flatMap(id => mat(id, dadd(PHYS_START, 4 * 28), CLEAR).items.map(i => i[3].slot + '=' + i[0]));
  ok('the second Rebuild is not the first one again', b5.filter(x => !b1.includes(x)).length >= 8, String(b5.filter(x => !b1.includes(x)).length));
  eq('rep ranges by theme (compound / isolation; Rebuild isolation widened to 10–15 so a dumbbell step lands inside it)', PHYS_THEMES.map(t => [t.ranges.comp, t.ranges.iso]), [[[8, 12], [10, 15]], [[8, 12], [10, 15]], [[10, 15], [12, 20]], [[5, 8], [8, 12]]]);
  ok('a plank is seconds whatever the block', PHYS_THEMES.every(t => physRange('plank', 'core', t)[0] === 30));
  const st = mat('physSA', dadd(PHYS_START, 28 + 7), CLEAR), de = mat('physSA', dadd(PHYS_START, 56 + 7), CLEAR), sr = mat('physCBA', dadd(PHYS_START, 84 + 21), CLEAR);
  ok('stretch block, week 2: lengthened partials on accessories that suit them', st.items.some(i => i[3].tech === 'lp') && st.items.filter(i => i[3].tech === 'lp').every(i => PHYS_LP.has(i[0]) && i[3].kind === 'iso'));
  ok('…but never on a lift that leans on a flagged joint', mat('physSA', dadd(PHYS_START, 35), DAN).items.filter(i => i[3].tech === 'lp').every(i => !physTouches(i[0], DAN).length));
  ok('density block, week 2: myo-reps on loaded accessories, every pair a superset', de.items.some(i => i[3].tech === 'myo') && de.items.filter(i => i[3].ss).length >= 6);
  ok('week 1 of any block has no finisher', [28, 56].every(d => PHYS_ORDER.every(id => mat(id, dadd(PHYS_START, d), CLEAR).items.every(i => !['lp', 'myo', 'amrap'].includes(i[3].tech)))));
  ok('week 4: the main lifts end on a rep-out', sr.items.filter(i => i[3].anchor).every(i => i[3].tech === 'amrap') && sr.items.filter(i => i[3].anchor).length === 2);
  ok('a trimmed day gets no finisher', mat('physSA', dadd(PHYS_START, 63), CLEAR, { noTech: true }).items.every(i => !['lp', 'myo', 'amrap'].includes(i[3].tech)));
  const full = mat('physCBA', dadd(PHYS_START, 14), DAN), rec = mat('physCBA', dadd(PHYS_START, 14), DAN, { recover: true });
  ok('a recovery week roughly halves the work, never adds to an exercise', rec.items.every((i, k) => i[1] <= full.items[k][1]) && rec.items.reduce((a, i) => a + i[1], 0) <= 0.7 * full.items.reduce((a, i) => a + i[1], 0) && rec.phys.recover === true);
  ok('a compound pair rests longer than an accessory pair', (() => { const t = mat('physCBA', PHYS_START, CLEAR); return t.items[2][3].rest > t.items[4][3].rest; })());
}

group('picks: the athlete\'s choice for a block, while the joints allow it');
{
  const picks = { 0: { 'physCBA.press1': 'machpress', 'physLegs.quad1': 'legpress', 'physSA.bi1': 'squat' } };
  const t = materializePhys('physCBA', PHYS_START, picks, { injuries: DAN });
  eq('a pick wins', t.items[0][0], 'machpress');
  ok('and the slot that defaulted to it moves on', t.items[2][0] !== 'machpress' && new Set(ids(t)).size === t.items.length);
  eq('a pick the status rules out is ignored', materializePhys('physLegs', PHYS_START, picks, { injuries: DAN }).items[0][0], 'legext');
  eq('…and honoured once it is allowed', materializePhys('physLegs', PHYS_START, picks, { injuries: { back: 1, groin: 1 } }).items[0][0], 'legpress');
  eq('a pick from outside the slot\'s pool is ignored', materializePhys('physSA', PHYS_START, picks, { injuries: CLEAR }).items[3][0], 'preachercurl');
  eq('a pick does not leak into the next block', materializePhys('physCBA', dadd(PHYS_START, 28), picks, { injuries: DAN }).items[0][0], 'incline');
  eq('materializeTemplate routes through with the fifth argument', materializeTemplate('physCBA', PHYS_START, null, null, { physPicks: picks, injuries: DAN }).items[0][0], 'machpress');
  eq('…and with nothing at all', materializeTemplate('physCBA').items[0][0], 'incline');
}

group('time cap: metadata survives, priority order holds');
{
  const t = mat('physCBA', PHYS_START, DAN);
  const c = fitToMinutes(t, 30);
  ok('a capped session is shorter and still carries its metadata', c.est <= 30 && c.items.length < t.items.length && c.items.every(i => i[3] && i[3].range && i[3].slot));
  eq('it keeps the front of the session', ids(c), ids(t).slice(0, c.items.length));
  ok('the phys descriptor rides along', c.phys && c.phys.theme === 'rebuild' && fitToMinutes(t, null).phys.theme === 'rebuild');
  ok('legacy items are untouched by the change', fitToMinutes(materializeTemplate('hypPush', '2026-10-05', P.HYPER_START), 30).items.every(i => i.length === 3));
}

/* ===================================================================
   4. double progression
   =================================================================== */
const S = (weight, reps, extra) => Object.assign({ date: '2026-12-01', sets: reps.map(r => ({ weight, reps: r, rpe: 8, failed: false })) }, extra || {});
const rx = (ex, hist, o) => physPrescription(ex, hist, Object.assign({ range: [8, 12], sets: 3, arc: 'build' }, o || {}));

group('double progression: reps first, then a real increment');
{
  let r = rx('incline', []);
  eq('first time: no weight, a target two short of the top', [r.weight, r.targets, r.move], [null, [10, 10, 10], 'new']);
  r = rx('incline', [S(25, [10, 9, 8], { range: [8, 12] })]);
  eq('same weight, one more rep on the first set short of the top', [r.weight, r.targets, r.move], [25, [11, 9, 8], 'same']);
  eq('reps handed back is the first set\'s goal', r.reps, 11);
  r = rx('incline', [S(25, [12, 10, 9], { range: [8, 12] })]);
  eq('first set at the top, every set in the range: up one dumbbell step, back to the bottom', [r.weight, r.targets, r.move], [27.5, [8, 8, 8], 'up']);
  ok('…and it says what earned it', /12 on the first set/.test(r.reason) && /up to 27\.5 kg/.test(r.reason));
  r = rx('incline', [S(25, [12, 9, 7], { range: [8, 12] })]);
  eq('first set at the top but the last one fell out of the range: hold, and bring that set up', [r.weight, r.targets, r.move], [25, [12, 9, 8], 'same']);
  r = rx('incline', [S(25, [11, 11, 11], { range: [8, 12] })]);
  eq('every set one short of the top is not there yet', [r.weight, r.targets], [25, [12, 11, 11]]);
  r = rx('incline', [S(25, [12, 12, 12], { range: [8, 12] })]);
  eq('every set at the top: up, of course', [r.weight, r.targets, r.move], [27.5, [8, 8, 8], 'up']);
  r = rx('incline', [S(25, [12], { range: [8, 12] })], { sets: 3 });
  eq('one logged set is not enough to move a three-set lift', r.move, 'same');
  r = rx('incline', [Object.assign(S(25, [10, 9, 8], { range: [8, 12] }), { date: '2026-12-24' })], { arc: 'calibrate', date: '2026-12-28' });
  eq('week 1 straight after the last block\'s peak: match it, with reps in hand', [r.weight, r.targets, r.move], [25, [10, 9, 8], 'match']);
  ok('…and says so', /Match it/.test(r.reason) && /2–3 reps in hand/.test(r.reason));
  r = rx('incline', [Object.assign(S(25, [10, 9, 8], { range: [8, 12] }), { date: '2026-11-30' })], { arc: 'calibrate', date: '2026-12-04' });
  eq('a second session inside week 1: one more rep, like every other week', [r.weight, r.targets, r.move], [25, [11, 9, 8], 'same']);
  r = rx('incline', [S(25, [12, 12, 12], { range: [8, 12] })], { arc: 'calibrate' });
  eq('…but an earned increase still happens', r.weight, 27.5);
  r = rx('incline', [S(30, [6, 5, 5], { range: [8, 12] })]);
  eq('two under the range on a weight chosen fresh: down a step', [r.weight, r.move], [27.5, 'down']);
  r = rx('incline', [S(25, [7, 7, 6], { range: [8, 12] })]);
  eq('one under the range is not a miss', [r.weight, r.move], [25, 'same']);
  r = rx('incline', [S(25, [10, 9, 8], { range: [8, 12] })], { sets: 4 });
  eq('a set added this week takes the last set\'s number', r.targets, [11, 9, 8, 8]);
  r = rx('incline', [S(25, [10, 9, 8, 8], { range: [8, 12] })], { sets: 2 });
  eq('a set removed is simply not asked for', r.targets, [11, 9]);
  r = rx('incline', [{ date: 'x', range: [8, 12], sets: [{ weight: 22.5, reps: 12 }, { weight: 25, reps: 10 }, { weight: 25, reps: 9 }] }]);
  eq('mixed weights: judged on the sets at the top weight', [r.weight, r.targets], [25, [11, 9, 9]]);
  ok('the RPE band follows the week', JSON.stringify(rx('incline', [], { arc: 'calibrate' }).target) === '[7,8]' && JSON.stringify(rx('incline', [], { arc: 'peak' }).target) === '[9,10]');
  eq('an exercise with no RPE target has none', rx('plank', [], { range: [30, 60] }).target, null);
  eq('the phase key is phys', [rx('incline', []).phase, rx('incline', [], { recover: true }).phase], ['phys', 'physDeload']);
}

group('increments: what the equipment actually has');
{
  eq('defaults', [physInc('bench', 60), physInc('incline', 25), physInc('latraise', 8), physInc('legext', 40), physInc('ropeext', 30), physInc('pullup', 0)], [2.5, 2.5, 1, 5, 2.5, 2.5]);
  eq('the gym\'s own jumps override them', [physInc('legext', 40, { machine: 2.5 }), physInc('incline', 25, { dumbbell: 2 })], [2.5, 2]);
  eq('a dumbbell at exactly 10 kg uses the big step', physInc('latraise', 10), 2.5);
  let r = rx('legext', [S(46.5, [15, 15, 15], { range: [12, 15] })], { range: [12, 15] });
  eq('an odd logged weight snaps to the stack on the way up', r.weight, 50);
  r = rx('latraise', [S(8, [15, 15, 15], { range: [12, 15] })], { range: [12, 15] });
  eq('a 12.5% jump needs two past the top first', [r.weight, r.move], [8, 'same']);
  ok('…and the reason says why', /17 on the first set/.test(r.reason) && /big one/.test(r.reason));
  r = rx('latraise', [S(8, [17, 17, 17], { range: [12, 15] })], { range: [12, 15] });
  eq('…then it goes', [r.weight, r.targets], [9, [12, 12, 12]]);
  r = rx('facepull', [S(7.5, [17, 17, 17], { range: [12, 15] })], { range: [12, 15] });
  eq('a jump of a third needs five past the top', [r.weight, r.move], [7.5, 'same']);
  r = rx('facepull', [S(7.5, [20, 20, 20], { range: [12, 15] })], { range: [12, 15] });
  eq('…then it goes', r.weight, 10);
  r = rx('pullup', [S(0, [12, 12, 12], { range: [8, 12] })]);
  eq('bodyweight pull-ups at the top: add the first plate', [r.weight, r.move], [2.5, 'up']);
  ok('"at bodyweight", never "at 0 kg"', /at bodyweight/.test(rx('pullup', [S(0, [9, 8, 8], { range: [8, 12] })]).reason));
  for (const ex of ['incline', 'legext', 'ropeext', 'bench', 'latraise', 'pullup']) for (const w of [0, 5, 7.5, 12, 25, 46.5, 100]) {
    const up = rx(ex, [S(w, [30, 30, 30], { range: [8, 12] })]);
    const inc = physInc(ex, w);
    ok(`${ex} @ ${w}: an increase is a real, positive step on the grid`, up.weight > w && up.weight - w <= inc + 1e-9 && Math.abs(up.weight / inc - Math.round(up.weight / inc)) < 1e-9, String(up.weight));
    const dn = rx(ex, [S(w, [2, 2, 2], { range: [8, 12] })]);
    ok(`${ex} @ ${w}: a decrease never goes below zero`, dn.weight >= 0 && dn.weight <= w);
  }
}

group('after a big jump: under the range is expected, and never answered by dropping back');
{
  const R = { range: [12, 15] };
  let h = [S(7.5, [20, 20, 20], R), S(10, [9, 8, 8], R)];
  let r = rx('facepull', h, R);
  eq('new weight last time, under the range: hold and add a rep', [r.weight, r.move, r.targets], [10, 'same', [10, 8, 8]]);
  h.push(S(10, [10, 9, 8], R));
  r = rx('facepull', h, R);
  eq('still under, but climbing: hold', [r.weight, r.move], [10, 'same']);
  h.push(S(10, [10, 9, 8], R));
  r = rx('facepull', h, R);
  eq('stalled under the range: now it comes down', [r.weight, r.move], [7.5, 'down']);
  /* a lifter who adds one rep to the first unfinished set each session */
  for (const [ex, start, range] of [['incline', 20, [8, 12]], ['latraise', 6, [12, 15]], ['legext', 40, [12, 15]], ['facepull', 7.5, [12, 15]], ['ropeext', 20, [10, 15]]]) {
    const hist = [S(start, [range[0], range[0], range[0]], { range })];
    let ups = 0, downs = 0, last = start;
    for (let i = 0; i < 60; i++) {
      const p = rx(ex, hist, { range });
      if (p.weight > last) ups++; if (p.weight < last) downs++;
      const got = p.weight > last
        ? p.targets.map(t => Math.max(1, Math.round(t * last / p.weight) - 1))   // heavier: fewer reps than asked, honestly
        : p.targets.slice();                                                      // same weight: hits the goal
      hist.push(S(p.weight, got, { range }));
      last = p.weight;
    }
    ok(`${ex}: sixty sessions of steady work raise the weight`, ups >= 2, `ups ${ups}`);
    ok(`${ex}: and it never drops back`, downs === 0, `downs ${downs}`);
  }
}

group('a new block moves the range, and the load follows it');
{
  let r = rx('bench', [S(60, [10, 10, 10], { range: [8, 12] })], { range: [5, 8], arc: 'calibrate' });
  ok('fewer reps: heavier bar, on the plate grid', r.move === 'rescale' && r.weight > 60 && r.weight % 2.5 === 0, String(r.weight));
  ok('…and it says the range moved', /8–12 → 5–8/.test(r.reason) && /rescaled from 60 kg/.test(r.reason));
  r = rx('ropeext', [S(30, [10, 10], { tplReps: 10 })], { range: [12, 15], arc: 'calibrate' });
  ok('more reps, from a pre-v81 session with only a rep target: lighter', r.move === 'rescale' && r.weight < 30 && r.weight > 15, String(r.weight));
  r = rx('incline', [S(25, [10, 10, 10, 10], { tplReps: 10 })], { arc: 'calibrate' });
  eq('a pre-v81 session whose target already sits in the range just carries on', [r.move, r.weight, r.targets], ['same', 25, [11, 10, 10]]);
  r = rx('plank', [{ date: 'x', range: [20, 40], sets: [{ reps: 40 }, { reps: 40 }] }], { range: [30, 60] });
  eq('a hold has no weight to rescale', [r.move, r.weight], ['rescale', null]);
  ok('a rescaled weight is never zero', rx('latraise', [S(2, [8, 8, 8], { range: [8, 12] })], { range: [12, 20] }).weight > 0);
}

group('holds, bodyweight, recovery weeks, and the dip warning');
{
  let r = rx('plank', [], { range: [30, 60] });
  ok('a first hold is asked for in seconds', r.weight === null && /seconds/.test(r.reason));
  r = rx('plank', [{ date: 'x', range: [30, 60], sets: [{ reps: 45 }, { reps: 40 }, { reps: 35 }] }], { range: [30, 60] });
  eq('a hold progresses in fives', r.targets, [50, 40, 35]);
  r = rx('deadbug', [{ date: 'x', range: [8, 12], sets: [{ reps: 12 }, { reps: 12 }, { reps: 12 }] }]);
  ok('bodyweight at the top: no weight, and a way to make it harder', r.weight === null && r.move === 'same' && /three-second|add load/.test(r.reason));
  r = rx('latpull', [S(50, [12, 11, 10], { range: [8, 12] })], { recover: true });
  eq('recovery week: same weight, bottom of the range, no chase', [r.weight, r.targets, r.move], [50, [8, 8, 8], 'same']);
  r = rx('incline', [S(25, [11, 10, 9], { range: [8, 12] }), S(25, [10, 9, 8], { range: [8, 12] })]);
  ok('reps down by two or more at the same weight: a warning, not a cut', r.weight === 25 && typeof r.warn === 'string' && /recovery week/.test(r.warn));
  ok('one rep down is noise', rx('incline', [S(25, [11, 10, 9], { range: [8, 12] }), S(25, [11, 10, 8], { range: [8, 12] })]).warn === null);
  ok('peak week asks for more than a build week leaves', /0–1 rep left/.test(rx('incline', [S(25, [10, 9, 8], { range: [8, 12] })], { arc: 'peak' }).reason));
  ok('every prescription explains itself', [rx('incline', []), rx('plank', [], { range: [30, 60] }), rx('incline', [S(25, [12, 12, 12], { range: [8, 12] })])].every(p => p.reason.length > 20));
  ok('history with nothing logged counts as a first time', rx('incline', [{ date: 'x', sets: [{ weight: 20, reps: 0 }] }]).move === 'new');
}

group('coming back to a lift: below the old number, then climbing');
{
  const D = (date, w, reps, extra) => Object.assign(S(w, reps, extra), { date });
  let r = rx('legpress', [D('2026-10-12', 100, [8, 8], { tplReps: 8 })], { date: '2026-11-30', arc: 'calibrate' });
  eq('a lift the back kept off the plan, seven weeks on: 85%, on the stack, mid-range', [r.move, r.weight, r.targets], ['return', 85, [10, 10, 10]]);
  ok('…and it says how long it has been, and why', /7 weeks since/.test(r.reason) && /85%/.test(r.reason) && /joint/.test(r.reason));
  r = rx('machpress', [D('2026-10-12', 65, [8, 8], { tplReps: 8 })], { date: '2026-11-30', arc: 'calibrate' });
  eq('a lift that was only rotated out is not a lay-off, however long (week 1 after a block: match)', [r.move, r.weight], ['match', 65]);
  r = rx('rdl', [D('2026-11-13', 70, [6, 6], { tplReps: 6 })], { date: '2026-12-30', arc: 'calibrate' });
  ok('a lift rated 2 on a joint comes back at 70%, after the range rescale', r.move === 'return' && r.weight <= 47.5 && r.weight >= 40 && /70%/.test(r.reason), String(r.weight));
  r = rx('incline', [D('2026-11-28', 25, [10, 10, 10], { tplReps: 10 })], { date: '2026-11-30', arc: 'calibrate' });
  eq('two days is not a lay-off', [r.move, r.weight], ['match', 25]);
  eq('41 days is not a lay-off — sitting out one block is rotation', rx('cablerow', [D('2026-10-20', 60, [10, 10, 10], { range: [8, 12] })], { date: '2026-11-30' }).move, 'same');
  eq('42 days is', rx('cablerow', [D('2026-10-19', 60, [10, 10, 10], { range: [8, 12] })], { date: '2026-11-30' }).move, 'return');
  ok('a lift rotated out for exactly one block never trips it', P.PHYS_LAYOFF_DAYS > PHYS_BLOCK_WEEKS * 7 + 7);
  eq('shoulder-rated 1 is everyday pressing, not a lay-off', rx('incline', [D('2026-09-01', 25, [10, 10, 10], { range: [8, 12] })], { date: '2026-11-30' }).move, 'same');
  eq('shoulder-rated 2 is — at 70%', (() => { const p = rx('cableflye', [D('2026-09-01', 15, [10, 10, 10], { range: [8, 12] })], { date: '2026-11-30' }); return [p.move, p.weight]; })(), ['return', 10]);
  eq('bodyweight has nothing to scale', rx('pullup', [D('2026-09-01', 0, [8, 8, 8], { range: [8, 12] })], { date: '2026-11-30' }).move, 'same');
  eq('nor has a hold', rx('plank', [{ date: '2026-09-01', range: [30, 60], sets: [{ reps: 40 }] }], { range: [30, 60], date: '2026-11-30' }).move, 'same');
  ok('a returning lift is never zero and never heavier', (() => { const p = rx('latraise', [D('2026-09-01', 2, [15, 15, 15], { range: [12, 15] })], { range: [12, 15], date: '2026-11-30' }); return p.weight > 0 && p.weight <= 2; })());
  eq('no date given: no lay-off logic at all', rx('machpress', [D('2026-10-12', 65, [8, 8, 8], { range: [8, 12] })]).move, 'same');
  /* told by the app whether a joint actually kept it off the plan */
  eq('rotated out, never blocked: no haircut however long', rx('legpress', [D('2026-08-01', 100, [10, 10, 10], { range: [8, 12] })], { date: '2026-11-30', wasBlocked: false }).move, 'same');
  eq('blocked since: the haircut applies', rx('legpress', [D('2026-08-01', 100, [10, 10, 10], { range: [8, 12] })], { date: '2026-11-30', wasBlocked: true }).move, 'return');
  const LOG = [{ date: '2026-11-28', inj: DAN }, { date: '2026-12-21', inj: { back: 1, groin: 2, shoulder: 1 } }, { date: '2027-01-04', inj: { back: 0, groin: 0, shoulder: 1 } }];
  eq('the squat was blocked from its last session in November', P.physWasBlocked('squat', LOG, '2026-11-24'), true);
  eq('the leg press too, though it is allowed now', P.physWasBlocked('legpress', LOG, '2026-11-10'), true);
  eq('a lift last done after everything cleared was not', P.physWasBlocked('legpress', LOG, '2027-02-17'), false);
  eq('a lift the status never ruled out was not', P.physWasBlocked('machpress', LOG, '2026-10-12'), false);
  eq('a lift last done between two changes reads the status then in force', [P.physWasBlocked('backext', LOG, '2026-12-25'), P.physWasBlocked('squat', LOG, '2026-12-25'), P.physWasBlocked('backext', LOG, '2026-12-01')], [false, true, true]);
  eq('no log: nothing was blocked', P.physWasBlocked('squat', [], '2026-11-24'), false);
  const easy = [{ date: '2026-12-01', range: [8, 12], sets: [12, 12, 12].map(reps => ({ weight: 50, reps, rpe: 6.5 })) }];
  eq('easy, but two 5 kg steps from 50 would land under 8: one step', rx('csrow', easy).weight, 55);
  eq('easy, and two dumbbell steps still land in the range: two steps', rx('incline', [{ date: '2026-12-01', range: [8, 12], sets: [12, 12, 12].map(reps => ({ weight: 30, reps, rpe: 6 })) }]).weight, 35);
  eq('…never when one step is already a big one', rx('latraise', [{ date: '2026-12-01', range: [12, 15], sets: [17, 17, 17].map(reps => ({ weight: 8, reps, rpe: 6 })) }], { range: [12, 15] }).weight, 9);
  eq('…and not when it was hard', rx('csrow', [S(50, [12, 12, 12], { range: [8, 12] })]).weight, 55);
}

/* ===================================================================
   5. today's guidance
   =================================================================== */
group('guidance: sleep trims sets, a joint swaps exercises, load is never cut');
{
  const g = (ci, focus, inj, hrvDip) => physGuidance(ci, { injuries: inj || DAN, focus: focus || 'upper', hrvDip });
  const fine = { sleep: 3, energy: 2, back: 0, groin: 0, shoulder: 0 };
  eq('no check-in: the plan as written', [g(null).level, g(null).downgrade, g(null).inj], ['green', false, DAN]);
  eq('slept and fine: green, nothing changed', [g(fine).level, g(fine).downgrade, g(fine).noTech, g(fine).points.length], ['green', false, false, 0]);
  eq('5–6 h: one set off, no finishers', [g({ ...fine, sleep: 1 }).downgrade, g({ ...fine, sleep: 1 }).noTech, g({ ...fine, sleep: 1 }).level], ['light', true, 'amber']);
  eq('under 5 h: the short version', [g({ ...fine, sleep: 0 }).downgrade, g({ ...fine, sleep: 0 }).level], ['red', 'red']);
  eq('6–7 h is a normal night', g({ ...fine, sleep: 2 }).downgrade, false);
  eq('flat but slept: one set off', [g({ ...fine, energy: 0 }).downgrade, g({ ...fine, energy: 0 }).level], ['light', 'amber']);
  eq('5–6 h and flat: the short version', g({ ...fine, sleep: 1, energy: 0 }).downgrade, 'red');
  eq('an HRV dip alone: one set off', g(fine, 'upper', DAN, true).downgrade, 'light');
  eq('an HRV dip on top of a short night changes nothing more', g({ ...fine, sleep: 1 }, 'upper', DAN, true).downgrade, 'light');
  for (let sl = 0; sl < 4; sl++) for (let en = 0; en < 3; en++) {
    const r = g({ ...fine, sleep: sl, energy: en });
    ok(`sleep ${sl} energy ${en}: only ever false, light or red`, [false, 'light', 'red'].includes(r.downgrade));
    ok(`sleep ${sl} energy ${en}: never a word about lighter weights`, r.points.every(p => !/lighter weight|drop the weight|reduce the load|cut the load/i.test(p)));
    ok(`sleep ${sl} energy ${en}: a trim always comes with a reason`, !r.downgrade || r.points.length > 0);
  }
  let r = g({ ...fine, shoulder: 2 }, 'upper');
  eq('a sore shoulder on Careful is raised to Protect for the day', [r.inj.shoulder, r.level, r.downgrade], [2, 'amber', false]);
  ok('…and the session it builds has no shoulder-loading lift', mat('physCBA', PHYS_START, r.inj).items.every(i => PHYS_RISK[i[0]][2] === 0));
  r = g({ ...fine, back: 2, groin: 2 }, 'upper');
  eq('sore joints already on Protect, on a day that does not load them: still green', [r.level, r.points.length], ['green', 1]);
  ok('…said once, not once per joint', /Lower back and groin \/ hip sore/.test(r.points[0]));
  eq('the same on the leg day: go with care', g({ ...fine, back: 2, groin: 2 }, 'legs').level, 'amber');
  r = g({ ...fine, back: 3 }, 'legs');
  eq('a painful back on the leg day: red, and it names the session to move', [r.level, r.move], ['red', 'back']);
  eq('a painful back on an upper day: red, nothing to move', [g({ ...fine, back: 3 }, 'upper').level, g({ ...fine, back: 3 }, 'upper').move], ['red', null]);
  eq('a niggle on a clear joint: Careful for the day', g({ ...fine, back: 1 }, 'legs', CLEAR).inj.back, 1);
  eq('a niggle on a protected joint changes nothing', g({ ...fine, back: 1 }, 'legs').points.length, 0);
  r = g({ ...fine, shoulder: 2 }, 'legs');
  eq('a sore shoulder on the leg day: protected for the day, but the day stays green', [r.inj.shoulder, r.level, /nothing in today/.test(r.points[0])], [2, 'green', true]);
  ok('the status is never lowered by a good day', PHYS_AREAS.every(a => g(fine).inj[a] === DAN[a]));
  ok('pure: the settings object is not written to', (() => { const s = { ...DAN }; g({ ...fine, shoulder: 3 }, 'upper', s); return JSON.stringify(s) === JSON.stringify(DAN); })());
}

/* ===================================================================
   6. recovery week and the joint ladder
   =================================================================== */
group('recovery week: suggested on two signals out of three, never on one');
{
  const sess = (date, reps) => ({ date, status: 'done', phase: 'phys', downgraded: false, exercises: ['incline', 'latpull', 'csrow', 'pecdeck'].map(exId => ({ exId, sets: reps.map(r => ({ weight: 40, reps: r, done: true })) })) });
  const good = [sess('2026-12-01', [10, 9, 8]), sess('2026-12-04', [10, 10, 8]), sess('2026-12-08', [11, 10, 9])];
  const falling = [sess('2026-12-01', [11, 10, 9]), sess('2026-12-04', [10, 9, 8]), sess('2026-12-08', [9, 8, 7])];
  const cis = v => Object.fromEntries([2, 3, 4, 5, 6, 7, 8].map(d => ['2026-12-0' + d, Object.assign({ sleep: 3, energy: 2 }, v)]));
  const T = '2026-12-08';
  eq('nothing wrong: no suggestion', physRecoverySignal(good, cis({}), T, false).suggest, false);
  eq('lifts falling alone: not enough', [physRecoverySignal(falling, cis({}), T, false).suggest, physRecoverySignal(falling, cis({}), T, false).reasons.length], [false, 1]);
  eq('short sleep alone: not enough', physRecoverySignal(good, cis({ sleep: 1 }), T, false).suggest, false);
  eq('lifts falling and short sleep: suggested', physRecoverySignal(falling, cis({ sleep: 1 }), T, false).suggest, true);
  eq('short sleep and flat energy: suggested', physRecoverySignal(good, cis({ sleep: 0, energy: 0 }), T, false).suggest, true);
  eq('lifts falling and an HRV dip: suggested', physRecoverySignal(falling, cis({}), T, true).suggest, true);
  eq('flat energy and an HRV dip are one signal, not two', physRecoverySignal(good, cis({ energy: 0 }), T, true).reasons.length, 1);
  eq('three short nights of seven is under the bar', physRecoverySignal(falling.slice(0, 1), { '2026-12-06': { sleep: 1, energy: 2 }, '2026-12-07': { sleep: 1, energy: 2 }, '2026-12-08': { sleep: 0, energy: 2 } }, T, false).suggest, false);
  const trimmed = falling.map((s, i) => (i === 2 ? { ...s, downgraded: 'light' } : s));
  ok('a session that was trimmed on purpose is not read as a drop', physRecoverySignal(trimmed, cis({ sleep: 1 }), T, false).fell <= physRecoverySignal(falling, cis({ sleep: 1 }), T, false).fell);
  ok('a heavier weight with fewer reps is not a drop', physRecoverySignal([sess('2026-12-01', [12, 12, 12]), { ...sess('2026-12-04', [8, 8, 7]), exercises: sess('2026-12-04', [8, 8, 7]).exercises.map(e => ({ ...e, sets: e.sets.map(s => ({ ...s, weight: 45 })) })) }], cis({ sleep: 1 }), '2026-12-04', false).fell === 0);
  ok('every reason is a sentence the card can show', physRecoverySignal(falling, cis({ sleep: 0, energy: 0 }), T, true).reasons.every(x => typeof x === 'string' && x.length > 15));
  eq('no data at all: quiet', physRecoverySignal([], {}, T, false).suggest, false);
}

group('the joint ladder: two quiet weeks down, two sore check-ins up');
{
  const run = (n, v, end) => Object.fromEntries(Array.from({ length: n }, (_, i) => [dadd(end || '2026-12-20', -i * 2), { back: v, groin: v, shoulder: v }]));
  const T = '2026-12-20';
  eq('seven niggle-or-better check-ins in a fortnight: Protect → Careful', [physLadder('back', 2, run(7, 1), T).from, physLadder('back', 2, run(7, 1), T).to], [2, 1]);
  eq('Careful → Clear needs them all at none', [physLadder('back', 1, run(7, 1), T), (physLadder('back', 1, run(7, 0), T) || {}).to], [null, 0]);
  eq('five check-ins is not enough to go on', physLadder('back', 2, run(5, 0), T), null);
  eq('one sore day in the fortnight resets it', physLadder('back', 2, Object.assign(run(7, 0), { '2026-12-10': { back: 2 } }), T), null);
  eq('Clear has nowhere to step down to', physLadder('back', 0, run(7, 0), T), null);
  eq('two sore check-ins this week on Careful: step up', (physLadder('shoulder', 1, { '2026-12-18': { shoulder: 2 }, '2026-12-20': { shoulder: 3 } }, T) || {}).to, 2);
  eq('one is not a pattern', physLadder('shoulder', 1, { '2026-12-20': { shoulder: 2 } }, T), null);
  eq('Protect has nowhere to step up to', physLadder('back', 2, { '2026-12-18': { back: 3 }, '2026-12-20': { back: 3 } }, T), null);
  eq('old check-ins do not count', physLadder('back', 2, run(7, 0, '2026-11-20'), T), null);
  eq('each joint is read on its own', physLadder('groin', 2, Object.fromEntries(Object.entries(run(7, 0)).map(([d, c]) => [d, { ...c, groin: 2 }])), T), null);
  ok('the offer explains itself', /two weeks/.test(physLadder('back', 2, run(7, 1), T).why));
  const sixInARow = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [dadd(T, -i), { back: 0, groin: 0, shoulder: 0 }]));
  eq('six good days in a row is not two quiet weeks', physLadder('back', 2, sixInARow, T), null);
  eq('the operated shoulder is never offered Clear', physLadder('shoulder', 1, run(7, 0), T), null);
  eq('…but it can come down from Protect', (physLadder('shoulder', 2, run(7, 1), T) || {}).to, 1);
  eq('and the floor is only the shoulder\'s', [P.PHYS_FLOOR.back, P.PHYS_FLOOR.groin, P.PHYS_FLOOR.shoulder], [0, 0, 1]);
}

/* ===================================================================
   7. routines and cardio
   =================================================================== */
group('routines: written for the job, filtered by the joints, sized to be done');
{
  const mins = (k, inj, cap) => physRoutine(k, inj || DAN, cap).total / 60;
  ok('the short reset is a four-minute habit', mins('resetShort') >= 3.5 && mins('resetShort') <= 5, mins('resetShort').toFixed(1));
  ok('the full reset is about eight', mins('resetFull') >= 7 && mins('resetFull') <= 9.5, mins('resetFull').toFixed(1));
  ok('a warm-up is five or six minutes', ['prepUpper', 'prepLegs'].every(k => mins(k) >= 4 && mins(k) <= 6.5));
  ok('a cool-down is six to ten', ['coolChest', 'coolArms', 'coolLegs'].every(k => mins(k) >= 6 && mins(k) <= 10));
  ok('mobility is twelve to sixteen', mins('mobility') >= 12 && mins('mobility') <= 16, mins('mobility').toFixed(1));
  for (const k of Object.keys(PHYS_ROUTINES)) {
    const r = physRoutine(k, DAN);
    ok(`${k}: something in it`, r.list.length >= 3);
    ok(`${k}: no move twice`, new Set(r.list.map(i => i.id)).size === r.list.length);
    ok(`${k}: every move can be shown and explained`, r.list.every(i => i.name && i.instr.length > 40 && i.why.length > 30 && i.hold >= 20 && typeof i.perSide === 'boolean'));
    ok(`${k}: the short version fits three and a half minutes`, mins(k, DAN, 3) <= 3.6 && physRoutine(k, DAN, 3).list.length >= 2);
    ok(`${k}: the short version keeps the written order`, physRoutine(k, DAN, 3).list.every((it, i, a) => i === 0 || r.list.findIndex(x => x.id === a[i - 1].id) < r.list.findIndex(x => x.id === it.id)));
  }
  ok('the reset opens with the physio\'s ball work', PHYS_ROUTINES.resetShort.slice(0, 2).every(i => /^Ball:/.test(i.name)) && PHYS_ROUTINES.resetFull.slice(0, 2).every(i => /^Ball:/.test(i.name)));
  ok('warm-ups are movements and short activations, never a long static hold', ['prepUpper', 'prepLegs'].every(k => PHYS_ROUTINES[k].every(i => i.go || i.hold <= 30)));
  ok('the upper warm-up preps the shoulder', PHYS_ROUTINES.prepUpper.some(i => i.id === 'ph-band-er') && PHYS_ROUTINES.prepUpper.some(i => i.id === 'ph-wallslide'));
  ok('an angry adductor is not stretched', !physRoutine('coolLegs', DAN).list.some(i => i.id === 'ph-frog') && physRoutine('coolLegs', { groin: 1 }).list.some(i => i.id === 'ph-frog'));
  ok('…nor wound into end-range hip rotation', ['resetFull', 'coolLegs', 'mobility'].every(k => !physRoutine(k, DAN).list.some(i => /9090/.test(i.id))) && physRoutine('resetFull', { groin: 1 }).list.some(i => i.id === 'ph-9090'));
  ok('no bodyweight squats while the back is on Protect', !physRoutine('prepLegs', DAN).list.some(i => i.id === 'ph-boxsquat') && physRoutine('prepLegs', { back: 1 }).list.some(i => i.id === 'ph-boxsquat'));
  ok('every session has a warm-up and a cool-down', PHYS_ORDER.every(id => PHYS_ROUTINES[PHYS_PREP[id]] && PHYS_ROUTINES[PHYS_COOL[id]]));
  ok('the leg day gets the hip routines', PHYS_PREP.physLegs === 'prepLegs' && PHYS_COOL.physLegs === 'coolLegs');
  ok('a routine is a copy: the caller cannot edit the library', (() => { const r = physRoutine('resetShort', DAN); r.list[0].name = 'x'; return PHYS_ROUTINES.resetShort[0].name !== 'x'; })());
  ok('an unknown key is an empty routine, not a crash', physRoutine('nope', DAN).list.length === 0);
  ok('every move in the library is used', Object.values(PHYS_MOVES).every(m => Object.values(PHYS_ROUTINES).some(r => r.includes(m))), Object.keys(PHYS_MOVES).filter(k => !Object.values(PHYS_ROUTINES).some(r => r.includes(PHYS_MOVES[k]))).join(','));
}

group('cardio: minutes a week, building, counted from the log');
{
  ok('the target never goes down', PHYS_Z2_TARGET.every((v, i, a) => i === 0 || v >= a[i - 1]) && PHYS_Z2_TARGET[PHYS_Z2_TARGET.length - 1] === 150);
  eq('by block', [0, 1, 2, 5].map(b => physZ2Target(dadd(PHYS_START, b * 28))), [90, 120, 150, 150]);
  const log = { '2026-11-29': { min: 99 }, '2026-11-30': { min: 30 }, '2026-12-03': { min: 35 }, '2026-12-05': { skipped: true }, '2026-12-06': { min: 50 }, '2026-12-07': { min: 99 } };
  eq('a week is Monday to Sunday', [physCardioMins(log, '2026-11-30'), physCardioMins(log, '2026-12-03'), physCardioMins(log, '2026-12-06')], [115, 115, 115]);
  eq('the week after', physCardioMins(log, '2026-12-07'), 99);
  eq('nothing logged', physCardioMins({}, '2026-12-03'), 0);
}

group('the copy: what the app tells him about the plan is in the plan');
{
  ok('the explainer covers every part', ['The week', 'How you progress', 'Your back, groin and shoulder', 'Sleep and the check-in', 'Recovery weeks', 'Cardio', 'The cut'].every(h => WHY_PHYS.includes('**' + h + '**')));
  ok('it names its sources', ['Pelland', 'Robinson', 'Kassiano', 'Coleman', 'WalkBack', 'Hölmich', 'Schumann', 'Knowles', 'Refalo'].every(n => WHY_PHYS.includes(n)));
  ok('it says it is not medical advice and points at the physio', /not medical advice/.test(WHY_PHYS) && /physio/.test(WHY_PHYS));
  ok('each theme can be described on a card', PHYS_THEMES.every(t => t.name && t.tag && t.blurb.length > 60 && t.why.length > 40));
  ok('each week of a block has a note', PHYS_ARC.every(a => a.note.length > 30));
  const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  ok('app and service worker are on the same version', (app.match(/const APP_VERSION = '(v\d+)'/) || [])[1] === (sw.match(/runstrong-(v\d+)'/) || [])[1]);
  ok('the schema moved with the migration', /const SCHEMA_VERSION = 39;/.test(app) && /\n  38: \(s\) => \{/.test(app));
  /* The in-workout exercise swap was dead for months because two handlers
     shared the name window.doSwap and the second replaced the first. */
  const assigned = {};
  for (const m of app.matchAll(/^window\.([A-Za-z_$][\w$]*) = /gm)) assigned[m[1]] = (assigned[m[1]] || 0) + 1;
  const twice = Object.keys(assigned).filter(k => assigned[k] > 1);
  ok('no window handler is assigned twice', twice.length === 0, twice.join(', '));
  const fns = {};
  for (const m of app.matchAll(/^(?:async )?function ([A-Za-z_$][\w$]*)\(/gm)) fns[m[1]] = (fns[m[1]] || 0) + 1;
  const dupFns = Object.keys(fns).filter(k => fns[k] > 1);
  ok('no top-level function is declared twice', dupFns.length === 0, dupFns.join(', '));
  const called = new Set([...app.matchAll(/on(?:click|change|toggle)=\\?["'](?:event\.stopPropagation\(\);)?([A-Za-z_$][\w$]*)\(/g)].map(m => m[1]));
  const defined = new Set([...Object.keys(assigned), ...Object.keys(fns)]);
  const missing = [...called].filter(n => !defined.has(n) && !['if', 'document', 'location', 'ST'].includes(n));
  ok('every inline handler names a function that exists', missing.length === 0, missing.join(', '));
  /* Two things only a phone showed. A class that sets display beats the
     browser's [hidden] rule, so a hidden link was not hidden; and a ten-week
     chart inside a card was wider than the card, which made the whole
     Progress page scroll sideways. */
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'styles.css'), 'utf8');
  ok('the hidden attribute hides, whatever class the element has', /\[hidden\] \{ display: none !important; \}/.test(css));
  ok('a chart inside a card gives up its own padding, and columns may shrink', /\.card \.volchart \{[^}]*padding: var\(--s-2\) 0 0;[^}]*\}/.test(css) && /\.volcol \{ min-width: 0; \}/.test(css));
  {
    const P = require('../js/program.js');
    const inj = { back: 2, groin: 2, shoulder: 1 };
    let worst = 0;
    for (let wk = 0; wk < 24; wk++) P.PHYS_ORDER.forEach((t, i) => {
      const d = new Date(Date.UTC(2026, 10, 30) + (wk * 7 + [0, 1, 2, 4, 5][i]) * 864e5).toISOString().slice(0, 10);
      for (const injx of [inj, { back: 0, groin: 0, shoulder: 0 }, { back: 1, groin: 1, shoulder: 2 }]) {
        const m = P.materializePhys(t, d, {}, { injuries: injx });
        worst = Math.max(worst, m.est);
        ok(`${d} ${t}: no exercise cut below two sets by the time cap`, m.items.every(it => it[1] >= 2 || it[3].kind === 'core' && it[1] >= 2 || it[3].base < 2));
      }
    });
    ok(`every session's lifting fits about 40 minutes (worst ${worst})`, worst <= 42);
    ok('groin: only adduction-type loading is rated hard; leg press and hack squat are not', P.physRisk('legpress')[1] === 0 && P.physRisk('hacksquat')[1] === 0 && P.physRisk('adductor')[1] === 2 && P.physRisk('squat')[1] === 2);
  }
  /* The audit of 28 Nov, kept as a test: walk a lifter up a rep a session
     and the first set after every increase lands back inside the range —
     within half a rep — wherever one equipment step allows it. */
  {
    const P = require('../js/program.js');
    const ep = (w, r) => w * (1 + r / 30), at = (e, w) => 30 * (e / w - 1);
    const cases = [['incline', [8, 12], [15, 20, 25, 30, 40]], ['dbcurl', [10, 15], [6, 8, 10, 12.5, 15]], ['latraise', [10, 15], [5, 6, 8, 10, 12.5]],
      ['machpress', [8, 12], [30, 40, 50, 60]], ['pushdown', [10, 15], [10, 15, 20, 25]], ['facepull', [10, 15], [10, 12.5, 15, 20]], ['bench', [5, 8], [40, 60, 80]], ['legext', [10, 15], [25, 40, 60]]];
    for (const [ex, rg, ws] of cases) for (const w of ws) {
      let r = rg[0], res = null;
      for (let k = 0; k < 15; k++) {
        res = P.physPrescription(ex, [{ date: '2026-12-01', range: rg, sets: [r, Math.max(rg[0], r - 2), Math.max(rg[0], r - 3)].map(x => ({ weight: w, reps: x, rpe: 8.5 })) }], { range: rg, sets: 3, arc: 'build', date: '2026-12-08' });
        if (res.weight > w) break;
        r = res.targets[0];
      }
      ok(`${ex} at ${w} kg: the weight does go up`, res.weight > w);
      ok(`${ex} at ${w} kg: the first set after the jump lands in ${rg.join('–')} (±½ rep)`, at(ep(w, r), res.weight) >= rg[0] - 0.5, `${r} reps → ${res.weight} kg ≈ ${at(ep(w, r), res.weight).toFixed(1)}`);
    }
  }
  ok('run check every 8 weeks from week 2, never in a peak week, and Cooper is right', (() => { const P = require('../js/program.js'); return P.physRunTestWeek(1) && P.physRunTestWeek(9) && !P.physRunTestWeek(3) && [1, 9, 17, 25, 33].every(n => n % 4 !== 3) && Math.abs(P.cooperVO2(2.8) - 51.3) < 0.05 && P.cooperVO2(0) === null; })());
  ok('block reports and the run check are on Progress, measurements are not', /\$\{safe\(secBlockReports\)\}/.test(app) && !/secTape|tapeCard|openTape/.test(app) && /\$\{safe\(secRunCheck\)\}/.test(app) && /function blockReport\(b\)/.test(app));
  ok('runs carry a km/h target: from the run check, or estimated from the last long run', /function runTarget\(day\)/.test(app) && /Math\.pow\(3 \/ r\.km, 1\.06\)/.test(app) && /REP_OFFSET = \{ 2: 0\.5, 3: 0\.2, 4: 0 \}/.test(app));
  ok('every finished session is scored against last time', /function sessionBeat\(s\)/.test(app) && /Harder than last time/.test(app));
  ok('strength goals: state, section, summary hook', /s\.goals = \{\}/.test(app) && /function secGoals\(\)/.test(app) && /const hits = goalHits\(s\)/.test(app) && /\$\{safe\(secGoals\)\}/.test(app));
  ok('the same-weight chip says what the week asks for', /function physSameChip\(\)/.test(app) && !/match last time/.test(app) && /easy week/.test(app));
}

console.log('\n' + '-'.repeat(60));
if (fail) {
  console.log(`FAILED — ${fail} of ${pass + fail} assertions:\n`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`OK — ${pass} assertions passed.`);
