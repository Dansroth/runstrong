/* RunStrong — program data: exercise library, 6-week plan, progression engine */
'use strict';

/* One race. Geelong was the B race on the way to Melbourne (2026-10-11) until
   2026-09-12, when Melbourne was dropped — Geelong is now the A race and the
   last race until 2027. Everything that reads "the race" should go through
   this array (finalRace()/nextRace() in app.js), never a literal key. */
const RACES = [
  { key: 'geelong', name: 'Geelong Half', tag: 'A race', date: '2026-09-20' },
  /* The Carman's Classic entry was removed in v69: the user is not racing it.
     Geelong is now the only race the app has ever known about, and it is in
     the past — so there is no upcoming race anywhere in the calendar, which
     every race-aware surface already handles by rendering nothing. */
];

const PROGRAM_START = '2026-08-13'; // Thursday — partial intro week 1
const WEEK2_MONDAY = '2026-08-17';  // full Mon–Sun weeks from here, anchored to race Sundays

/* ---- weight increment (single source of truth) ----
   Every stepper, rounding and auto-progression increment in the app derives from
   ST.settings.step, which defaults to WEIGHT_STEP_DEFAULT. 1 kg rather than the
   classic 2.5 kg plate jump: during a running block the aim is the smallest
   overload that still counts, so load creeps up without punching RPE past the
   target band (a 2.5 kg jump on a 40 kg lift is +6%, which reliably overshoots).
   Change the default here and the whole app follows. */
const WEIGHT_STEP_DEFAULT = 1;
const WEIGHT_STEP_CHOICES = [0.5, 1, 2.5, 5];

/*
 mode: 'reps' (weight x reps), 'time' (seconds per side/set), 'carry' (weight x metres), 'bw' (bodyweight reps)
 group: 'lower' | 'upper'  → progression aggressiveness
 perSide: logged per leg/side (informational)
 equip: gear this variant needs, drawn from ST.settings.equip's keys (barbell,
   dumbbell, bench, machine, cable, band, box). Missing/empty = needs nothing
   beyond floor space — used by openSwap() to rank suggestions against what the
   user has marked available in Settings, never to hide an option outright.
*/
const EXERCISES = {
  // ---- Lower A ----
  boxjump:   { name: 'Low Box Jump', group: 'lower', mode: 'bw', rest: 60, rpe: null, swaps: ['broadjump', 'depthdrop'], equip: ['box'], cue: 'Stick the landing quietly. Step down, never jump down.' },
  bss:       { name: 'Bulgarian Split Squat', group: 'lower', mode: 'reps', perSide: true, rest: 90, rpe: [7, 8], swaps: ['revlunge', 'stepup'], equip: ['dumbbell', 'bench'], cue: 'Front shin vertical, drive through mid-foot.' },
  slrdl:     { name: 'Single-Leg RDL', group: 'lower', mode: 'reps', perSide: true, rest: 75, rpe: [7, 7], swaps: ['bstance', 'cableslrdl'], equip: ['dumbbell'], cue: 'Square hips, soft knee, long spine.' },
  calfstand: { name: 'Standing Calf Raise', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 8], swaps: ['slcalf', 'lpcalf'], equip: [], cue: 'Straight knee (gastroc). Full stretch at bottom, pause at top.' },
  copen:     { name: 'Copenhagen Plank', group: 'lower', mode: 'time', perSide: true, rest: 45, rpe: null, swaps: ['sideplank', 'adductor'], equip: ['bench'], cue: 'Top leg on bench, body in one line. Seconds per side.' },
  // ---- Lower B ----
  squat:     { name: 'Back Squat', group: 'lower', mode: 'reps', rest: 150, rpe: [7, 8], wu: 'bar', swaps: ['frontsquat', 'hacksquat', 'legpress'], equip: ['barbell'], cue: 'Heavy but crisp — no grinding reps.' },
  rdl:       { name: 'Romanian Deadlift', group: 'lower', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bar', swaps: ['trapbar', 'goodmorning'], equip: ['barbell'], cue: 'Hinge back, bar close, stretch the hamstrings.' },
  hipthrust: { name: 'Hip Thrust', group: 'lower', mode: 'reps', rest: 90, rpe: [8, 8], wu: 'bar', swaps: ['slhipthrust', 'glutebridge'], equip: ['barbell', 'bench'], cue: 'Full lockout, ribs down, 1s squeeze.' },
  calfseat:  { name: 'Seated Calf Raise', group: 'lower', mode: 'reps', rest: 60, rpe: [8, 8], swaps: ['bkcalfpress'], equip: ['machine'], cue: 'Bent knee, so the soleus does the work. Pause at the bottom, slow tempo.' },
  // ---- Upper A ----
  bench:     { name: 'Bench Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bar', swaps: ['dbbench', 'machpress'], equip: ['barbell', 'bench'], cue: 'Feet planted, controlled descent.' },
  pullup:    { name: 'Weighted Pull-Up', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bw', swaps: ['latpull', 'assistpull'], equip: [], cue: 'Full hang to chin over. Weight = added load (0 = bodyweight).' },
  dbrow:     { name: 'DB Row', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 8], swaps: ['csrow', 'cablerow'], equip: ['dumbbell'], cue: 'Pull to hip, no torso twist.' },
  pallof:    { name: 'Pallof Press', group: 'upper', mode: 'reps', perSide: true, rest: 45, rpe: null, swaps: ['cablechop', 'bandpallof'], equip: ['cable'], cue: 'Anti-rotation: press out, resist the pull, slow.' },
  carry:     { name: 'Suitcase Carry', group: 'upper', mode: 'carry', perSide: true, rest: 60, rpe: null, swaps: ['safarmer', 'sideplank'], equip: ['dumbbell'], cue: 'Heavy DB one hand, walk tall, level hips. Metres per side.' },
  // ---- Upper B ----
  ohp:       { name: 'Overhead Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bar', swaps: ['landmine', 'dbshoulder'], equip: ['barbell'], cue: 'Glutes tight, ribs down, full lockout.' },
  csrow:     { name: 'Chest-Supported Row', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], swaps: ['sealrow', 'cablerow'], equip: ['machine'], cue: 'Chest glued to pad, squeeze shoulder blades.' },
  incline:   { name: 'Incline DB Press', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], swaps: ['incmach', 'pushup'], equip: ['dumbbell', 'bench'], cue: '30–45° bench, elbows ~45°.' },
  facepull:  { name: 'Face Pull', group: 'upper', mode: 'reps', rest: 45, rpe: null, swaps: ['revpec', 'bandpull'], equip: ['cable'], cue: 'Rope to eyebrows, thumbs back, pause.' },
  abwheel:   { name: 'Ab Wheel', group: 'upper', mode: 'bw', rest: 60, rpe: null, swaps: ['hangraise', 'cablecrunch'], equip: [], cue: 'Hips locked — no sag. Shorten range if lower back talks.' },
  // ---- Swap variants (own history each) ----
  broadjump:  { name: 'Broad Jump', group: 'lower', mode: 'bw', rest: 60, rpe: null, swaps: [], equip: [], cue: 'Max intent, soft landing.' },
  depthdrop:  { name: 'Depth Drop', group: 'lower', mode: 'bw', rest: 60, rpe: null, swaps: [], equip: ['box'], cue: 'Low box, absorb quietly.' },
  revlunge:   { name: 'Reverse Lunge', group: 'lower', mode: 'reps', perSide: true, rest: 90, rpe: [7, 8], swaps: [], equip: ['dumbbell'], cue: 'Long step back, vertical torso.' },
  stepup:     { name: 'Step-Up', group: 'lower', mode: 'reps', perSide: true, rest: 90, rpe: [7, 8], swaps: [], equip: ['box', 'dumbbell'], cue: 'Knee-height box, no push-off from back leg.' },
  bstance:    { name: 'B-Stance RDL', group: 'lower', mode: 'reps', perSide: true, rest: 75, rpe: [7, 7], swaps: [], equip: ['dumbbell'], cue: 'Back foot = kickstand only.' },
  cableslrdl: { name: 'Cable Single-Leg RDL', group: 'lower', mode: 'reps', perSide: true, rest: 75, rpe: [7, 7], swaps: [], equip: ['cable'], cue: 'Cable gives balance assist.' },
  slcalf:     { name: 'Single-Leg Calf Raise', group: 'lower', mode: 'reps', perSide: true, rest: 75, rpe: [8, 8], swaps: [], equip: ['dumbbell'], cue: 'DB in hand, full range.' },
  lpcalf:     { name: 'Leg Press Calf Raise', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 8], swaps: [], equip: ['machine'], cue: 'Straight knee, deep stretch.' },
  sideplank:  { name: 'Side Plank + Abduction', group: 'lower', mode: 'time', perSide: true, rest: 45, rpe: null, swaps: [], equip: [], cue: 'Lift top leg, hold. Seconds per side.' },
  adductor:   { name: 'Adductor Machine', group: 'lower', mode: 'reps', rest: 45, rpe: [8, 8], swaps: [], equip: ['machine'], cue: 'Slow negatives.' },
  frontsquat: { name: 'Front Squat', group: 'lower', mode: 'reps', rest: 150, rpe: [7, 8], wu: 'bar', swaps: [], equip: ['barbell'], cue: 'Elbows high, upright torso.' },
  hacksquat:  { name: 'Hack Squat', group: 'lower', mode: 'reps', rest: 150, rpe: [7, 8], wu: 'machine', swaps: [], equip: ['machine'], cue: 'Full depth, controlled.' },
  legpress:   { name: 'Leg Press', group: 'lower', mode: 'reps', rest: 150, rpe: [7, 8], wu: 'machine', swaps: [], equip: ['machine'], cue: 'Deep, knees track over toes.' },
  trapbar:    { name: 'Trap-Bar RDL', group: 'lower', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bar', swaps: [], equip: ['barbell'], cue: 'Hinge, neutral grip.' },
  goodmorning:{ name: 'Good Morning', group: 'lower', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bar', swaps: [], equip: ['barbell'], cue: 'Light bar, big hamstring stretch.' },
  slhipthrust:{ name: 'Single-Leg Hip Thrust', group: 'lower', mode: 'reps', perSide: true, rest: 90, rpe: [8, 8], swaps: [], equip: [], cue: 'Hips level throughout.' },
  glutebridge:{ name: 'Barbell Glute Bridge', group: 'lower', mode: 'reps', rest: 90, rpe: [8, 8], wu: 'bar', swaps: [], equip: ['barbell'], cue: 'From floor, hard squeeze.' },
  bkcalfpress:{ name: 'Bent-Knee Calf Press', group: 'lower', mode: 'reps', rest: 60, rpe: [8, 8], swaps: [], equip: ['machine'], cue: 'Leg press, knees bent ~30°.' },
  /* Added v46 to deepen three rotation pools that held only two exercises
     each, so the same lift came back every eight weeks. Over the twenty-one
     weeks from here to the February race that was two and a half cycles of
     the same two curls — thinner variety than [H9] asks for. */
  cablecurl:  { name: 'Cable Curl', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['hammercurl', 'bbcurl'], equip: ['cable'], cue: 'Elbows pinned at your sides, no swing — the cable keeps tension at the top.' },
  /* Added v52. The library's core work was almost entirely anti-rotation and
     anti-extension — pallof, chops, carries, planks — which is runner
     stability, not ab growth. Of the three in the rotation only the cable
     crunch loaded properly: the ab wheel is bodyweight with nowhere to
     progress once you can do it, and the hanging raise is as much hip flexor
     as abs. Both of these take external load, which is what [H1] needs to
     work on the abs the same way it works everywhere else. */
  declinesitup:{ name: 'Weighted Decline Sit-Up', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['cablecrunch', 'hangraise'], equip: ['bench'], cue: 'Plate on your chest, curl up one vertebra at a time — no hinging at the hips.' },
  reversecrunch:{ name: 'Reverse Crunch', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['hangraise', 'abwheel'], equip: [], cue: 'Roll the hips off the floor, knees toward your nose. No swing, no momentum.' },
  /* ---- v54: every accessory pool to five ----
     Chosen as PATTERNS the rotation did not already have, not as grip and
     implement permutations of what it did. The public-domain catalogue added
     in v53 holds 180 chest/biceps/core entries the library lacked and almost
     all of them are variants — a wider pool of near-identical lifts is not
     variety in the sense [H9] means it. Each of these changes the joint
     angle, the loading curve or the stability demand against everything
     already in its pool. */
  pullover:    { name: 'DB Pullover', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['dbflye', 'cableflye'], equip: ['dumbbell', 'bench'], cue: 'Arc the weight back over your head, ribs down — stretch, not a shoulder shrug.' },
  dragcurl:    { name: 'Drag Curl', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['bbcurl', 'cablecurl'], equip: ['barbell'], cue: 'Drag the bar up your body, elbows travelling backward — no swing to hide behind.' },
  concurl:     { name: 'Concentration Curl', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['preachercurl', 'hammercurl'], equip: ['dumbbell', 'bench'], cue: 'Elbow braced on the inner thigh, one arm at a time, no body English available.' },
  closegrip:   { name: 'Close-Grip Bench Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'bar', swaps: ['skullcrusher', 'dip'], equip: ['barbell', 'bench'], cue: 'Hands shoulder-width, elbows tucked, bar to the lower chest.' },
  diamondpu:   { name: 'Diamond Push-Up', group: 'upper', mode: 'bw', rest: 90, rpe: [8, 8], swaps: ['dip', 'pushdown'], equip: [], cue: 'Hands together under the sternum, elbows brushing the ribs.' },
  gobletsquat: { name: 'Goblet Squat', group: 'lower', mode: 'reps', rest: 120, rpe: [7, 8], swaps: ['frontsquat', 'legpress'], equip: ['dumbbell'], cue: 'Weight at the chest, elbows inside the knees, sit straight down.' },
  sissysquat:  { name: 'Sissy Squat', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['legext', 'legpress'], equip: [], cue: 'Knees travel forward, hips stay extended. Shorten the range if the knees complain.' },
  pullthrough: { name: 'Cable Pull-Through', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 8], swaps: ['hipthrust', 'glutebridge'], equip: ['cable'], cue: 'Hinge back between the legs, then stand tall by squeezing the glutes — not by leaning back.' },
  backext:     { name: '45° Back Extension', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 8], swaps: ['goodmorning', 'glutebridge'], equip: ['bench'], cue: 'Round the upper back slightly and drive with the glutes; stop level, never arch past it.' },
  walkinglunge:{ name: 'Walking Lunge', group: 'lower', mode: 'reps', perSide: true, rest: 90, rpe: [7, 8], swaps: ['revlunge', 'bss'], equip: ['dumbbell'], cue: 'Long steps, back knee to the floor, torso upright. Reps per leg.' },
  slpress:     { name: 'Single-Leg Press', group: 'lower', mode: 'reps', perSide: true, rest: 90, rpe: [7, 8], swaps: ['legpress', 'bss'], equip: ['machine'], cue: 'One foot centred on the platform, full depth, no hip rotation.' },
  donkeycalf:  { name: 'Donkey Calf Raise', group: 'lower', mode: 'reps', rest: 60, rpe: [8, 8], swaps: ['calfstand', 'lpcalf'], equip: ['machine'], cue: 'Hips hinged forward, knees straight — the stretch is the point.' },
  smithcalf:   { name: 'Smith Machine Calf Raise', group: 'lower', mode: 'reps', rest: 60, rpe: [8, 8], swaps: ['calfstand', 'slcalf'], equip: ['machine'], cue: 'Bar on the traps, balls of the feet on a plate, no balance to think about.' },
  seatedcalfdb:{ name: 'Seated DB Calf Raise', group: 'lower', mode: 'reps', perSide: true, rest: 60, rpe: [8, 8], swaps: ['calfseat', 'bkcalfpress'], equip: ['dumbbell'], cue: 'Dumbbell on the knee, ball of the foot on a book or plate. No machine needed.' },
  ropeext:    { name: 'Overhead Rope Extension', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['overheadext', 'pushdown'], equip: ['cable'], cue: 'Rope behind your head, upper arms still, split the rope at lockout.' },
  slcalfseat: { name: 'Single-Leg Seated Calf Raise', group: 'lower', mode: 'reps', perSide: true, rest: 60, rpe: [8, 8], swaps: ['calfseat', 'bkcalfpress'], equip: ['machine'], cue: 'Bent knee, one foot at a time — the weaker side sets the reps.' },
  dbbench:    { name: 'DB Bench Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'machine', swaps: [], equip: ['dumbbell', 'bench'], cue: 'Weight = per dumbbell.' },
  machpress:  { name: 'Machine Chest Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'machine', swaps: [], equip: ['machine'], cue: 'Full range, controlled.' },
  latpull:    { name: 'Lat Pulldown', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'machine', swaps: [], equip: ['machine'], cue: 'To upper chest, no lean-back heave.' },
  assistpull: { name: 'Assisted Pull-Up', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], swaps: [], equip: ['machine'], cue: 'Weight = assistance (less = harder).' },
  cablerow:   { name: 'Seated Cable Row', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 8], swaps: [], equip: ['cable'], cue: 'Chest up, elbows to hips.' },
  cablechop:  { name: 'Cable Chop', group: 'upper', mode: 'reps', perSide: true, rest: 45, rpe: null, swaps: [], equip: ['cable'], cue: 'Rotate through hips, arms straight.' },
  bandpallof: { name: 'Band Pallof Press', group: 'upper', mode: 'reps', perSide: true, rest: 45, rpe: null, swaps: [], equip: ['band'], cue: 'Weight = band tension guess.' },
  safarmer:   { name: 'Single-Arm Farmer Hold', group: 'upper', mode: 'time', perSide: true, rest: 60, rpe: null, swaps: [], equip: ['dumbbell'], cue: 'Stand tall, seconds per side.' },
  landmine:   { name: 'Landmine Press', group: 'upper', mode: 'reps', perSide: true, rest: 120, rpe: [8, 8], wu: 'machine', swaps: [], equip: ['barbell'], cue: 'Slight lean-in, press up and away.' },
  dbshoulder: { name: 'DB Shoulder Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'machine', swaps: [], equip: ['dumbbell'], cue: 'Weight = per dumbbell.' },
  sealrow:    { name: 'Seal Row', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], swaps: [], equip: ['dumbbell', 'bench'], cue: 'Dead stop each rep.' },
  incmach:    { name: 'Incline Machine Press', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 8], swaps: [], equip: ['machine'], cue: 'Controlled negatives.' },
  pushup:     { name: 'Deficit Push-Up', group: 'upper', mode: 'bw', rest: 75, rpe: [8, 8], swaps: [], equip: ['dumbbell'], cue: 'Hands on DBs, chest below hands.' },
  revpec:     { name: 'Reverse Pec-Deck', group: 'upper', mode: 'reps', rest: 45, rpe: null, swaps: [], equip: ['machine'], cue: 'Squeeze rear delts, pause.' },
  bandpull:   { name: 'Band Pull-Apart', group: 'upper', mode: 'reps', rest: 45, rpe: null, swaps: [], equip: ['band'], cue: 'To chest, control return.' },
  hangraise:  { name: 'Hanging Leg Raise', group: 'upper', mode: 'bw', rest: 60, rpe: null, swaps: [], equip: [], cue: 'No swing, curl pelvis up.' },
  cablecrunch:{ name: 'Cable Crunch', group: 'upper', mode: 'reps', rest: 60, rpe: null, swaps: [], equip: ['cable'], cue: 'Flex spine, hips still.' },
  // ---- Hypertrophy phase — chest & arms (post-Melbourne) ----
  // rpe: [8,9] rather than this file's usual [7,8]/[8,8] on these — deliberately
  // closer to failure than the running-support lifts above target, matching the
  // phase's own "rep range barely matters if sets are taken close to failure"
  // rationale (see HYPER_POOLS header below for the full citation).
  dbflye:       { name: 'DB Flye', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 8], swaps: ['dip', 'incline'], equip: ['dumbbell', 'bench'], cue: 'Slight elbow bend held constant, arc to a stretch, squeeze at the top.' },
  dip:          { name: 'Chest Dip', group: 'upper', mode: 'bw', rest: 90, rpe: [8, 8], swaps: ['dbflye', 'incline'], equip: [], cue: 'Lean forward, elbows flare slightly, real stretch at the bottom.' },
  bbcurl:       { name: 'Barbell Curl', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['hammercurl', 'inclinecurl'], equip: ['barbell'], cue: 'Elbows pinned to your sides — no swing, no leg drive.' },
  hammercurl:   { name: 'Hammer Curl', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['bbcurl', 'inclinecurl'], equip: ['dumbbell'], cue: 'Neutral grip, thumbs up, elbows still.' },
  inclinecurl:  { name: 'Incline DB Curl', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['bbcurl', 'hammercurl'], equip: ['dumbbell', 'bench'], cue: 'Arms hang behind your torso — deep stretch at the bottom, don\'t let them drift forward.' },
  pushdown:     { name: 'Triceps Pushdown', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['overheadext', 'skullcrusher'], equip: ['cable'], cue: 'Elbows pinned to your ribs, full lockout, control the return.' },
  overheadext:  { name: 'Overhead Triceps Extension', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['pushdown', 'skullcrusher'], equip: ['dumbbell'], cue: 'Elbows pointed forward and still, deep stretch behind your head.' },
  skullcrusher: { name: 'Lying Triceps Extension', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['pushdown', 'overheadext'], equip: ['barbell', 'bench'], cue: 'Elbows stay stacked over your shoulders — lower to your forehead, not your chest.' },
  // ---- Hypertrophy block (v34) — the slots a balanced growth split needs that
  // a running-support library never had: side/rear delts, a hamstring curl at
  // long length, a quad isolation, a strict curl, a constant-tension flye.
  // Isolation rest 60-75 s, compounds keep their 120-150 s [H5]; rpe [8,9]
  // because the last reps are what grow small muscles [H4]. Every one has a
  // no-machine swap so a home session still materialises.
  latraise:     { name: 'DB Lateral Raise', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['dbshoulder', 'facepull'], equip: ['dumbbell'], cue: 'Lead with the elbows, slight forward lean, stop at shoulder height.' },
  reardelt:     { name: 'Rear-Delt DB Flye', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['revpec', 'facepull'], equip: ['dumbbell'], cue: 'Hinge over, arms wide, pinkies up, no shrug.' },
  cableflye:    { name: 'Cable Flye', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['dbflye', 'dip'], equip: ['cable'], cue: 'Step forward, slight elbow bend, deep stretch at the back — the stretch is the rep.' },
  preachercurl: { name: 'Preacher Curl', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['inclinecurl', 'bbcurl'], equip: ['dumbbell', 'bench'], cue: 'Armpits over the pad, lower all the way to a straight arm.' },
  legcurl:      { name: 'Seated Leg Curl', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['slrdl', 'rdl'], equip: ['machine'], cue: 'Torso upright, hips pinned, full stretch at the top of each rep.' },
  legext:       { name: 'Leg Extension', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['bss', 'stepup'], equip: ['machine'], cue: 'Lean back slightly, full lockout, three seconds down.' },
  /* ---- v70: filling the pools that had no second member worth the name ----
     Eighteen of the block's twenty-nine slots were hard-coded, which on a
     thirty-week calendar meant the same lift every session from September to
     April. The anchors stay fixed deliberately — bench, squat, RDL, pull-up,
     incline, dip, the lat pulldown and the two arm anchors are where
     progression is measured, and a number you keep swapping the lift under is
     not a number. Everything else rotates from here [H9]. Each of these
     changes the resistance curve or the joint position against what is
     already in its pool; none of them is a grip variant of it. */
  cablelatraise:{ name: 'Cable Lateral Raise', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['latraise', 'uprightrow'], equip: ['cable'], cue: 'Low pulley behind you, one arm at a time — hardest at the bottom, where a dumbbell has no tension at all.' },
  uprightrow:   { name: 'Wide-Grip Upright Row', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['latraise', 'facepull'], equip: ['barbell'], cue: 'Wide grip, elbows lead, stop at shoulder height. Wide is the whole point — a narrow grip is the version that hurts.' },
  spidercurl:   { name: 'Spider Curl', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['preachercurl', 'inclinecurl'], equip: ['dumbbell', 'bench'], cue: 'Chest on an incline bench, arms hanging dead vertical — here the top of the rep is the hard part.' },
  bayesiancurl: { name: 'Bayesian Cable Curl', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['inclinecurl', 'cablecurl'], equip: ['cable'], cue: 'Face away from a low pulley, arm trailing behind your torso — a stretched curl that never loses tension.' },
  tbarrow:      { name: 'T-Bar Row', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], swaps: ['csrow', 'sealrow'], equip: ['barbell'], cue: 'Hinged over, neutral grip, pull to the navel. Use the chest pad if the machine has one.' },
  pendlayrow:   { name: 'Pendlay Row', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], swaps: ['csrow', 'dbrow'], equip: ['barbell'], cue: 'Torso parallel to the floor, bar back to the deck every rep — dead stop, no bounce, no body english.' },
  kickback:     { name: 'Cable Triceps Kickback', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['pushdown', 'ropeext'], equip: ['cable'], cue: 'Hinged over, upper arm pinned parallel to your torso — the rep is the last few degrees of lockout.' },
  /* ---- v70: the benchmark lifts ----
     Separate exercise ids from the training lifts they mirror, and that is
     the whole design. A rep-out is an RPE 10 set by definition; logged
     against `bench` it would tell nextPrescription() the last session failed
     and trigger a back-off on the real bench press every fourth week. Their
     own ids keep the test day's history, its PRs and its chart to itself, and
     `test: true` routes the progression engine past the RPE ladder entirely
     — a test is scored in reps at a fixed load, not steered by feel. */
  benchmax:     { name: 'Bench Press — rep-out', group: 'upper', mode: 'reps', rest: 180, rpe: null, test: true, wu: 'bar', swaps: ['bench', 'dbbench'], equip: ['barbell', 'bench'], cue: 'One all-out set at a weight you keep the SAME every test. The reps are the score; the weight is the constant.' },
  chinmax:      { name: 'Pull-Up — max reps', group: 'upper', mode: 'bw', rest: 180, rpe: null, test: true, swaps: ['pullup', 'latpull'], equip: [], cue: 'Bodyweight, full hang to chin over the bar, one set to failure. Log 0 as the weight unless you have outgrown it.' },
  abmax:        { name: 'Hanging Leg Raise — max reps', group: 'upper', mode: 'bw', rest: 120, rpe: null, test: true, swaps: ['hangraise', 'abwheel'], equip: [], cue: 'Strict and slow, legs as high as you can hold them. The set ends the rep before the swing starts, not when you run out.' },
};

/* =====================================================================
   EXERCISE INSIGHTS — "why this helps your half"
   Every exercise MUST have an entry: { why, deep, taperWhy? }
   - why:   1-2 sentences, running-specific, shown in-session (expandable)
   - deep:  learn-more paragraph for the exercise detail view
   - taperWhy: optional override shown during taper/race-week phases
   Merged into EXERCISES at load — add an entry when adding an exercise.
   ===================================================================== */
const INSIGHTS = {
  boxjump:   { why: 'Teaches your legs to produce force fast rather than slowly — a quality heavy lifting alone does not build.', deep: 'Strength is how much force you can make; power is how quickly you can make it, and they are trained differently. Low jumps train the fast end with almost no fatigue cost, provided you keep the dose small and the intent high. Three crisp jumps beat ten tired ones. Step down, never jump down — the landing is free damage you do not need.' },
  broadjump: { why: 'Full-body power projected forwards — the hips learn to drive hard and the landing trains your quads to absorb.', deep: 'Jumping for distance rather than height biases hip extension and teaches the whole body to coordinate one fast effort. The stick-the-landing requirement is half the exercise: absorbing the landing quietly is eccentric quad and glute work that heavy lifting does not train in the same way. Keep the reps low and the intent maximal.' },
  depthdrop: { why: 'Pure landing practice — trains your legs to absorb force, which is the half of strength that lifting slowly never builds.', deep: 'Stepping off a low box and absorbing the landing loads the muscles eccentrically at speed, with very little fatigue cost. A quiet landing means the muscles took the impact; a loud one means the joints did. Keep the box low — this is a skill exercise, and height adds risk without adding much stimulus.' },
  bss:       { why: 'Loads one leg at nearly squat intensity — a heavy dose for quads and glutes without the bar on your back, and the weaker side cannot hide.', deep: 'Splitting the stance means each leg carries close to what both would under a much heavier barbell, and the raised rear foot puts the front glute into a deep stretch. It also exposes side-to-side differences a two-leg squat lets you paper over. Front shin vertical, back knee grazing the floor, drive through the front heel.' },
  revlunge:  { why: 'Stepping back keeps the shin upright, which moves the work onto the glutes and off the knee.', deep: 'A forward lunge lets the knee travel well over the toes and loads the patellar tendon; stepping backwards keeps the front shin more vertical and shifts load to the hip. It is the single-leg option to reach for when the knees are complaining but you still want the leg work.' },
  stepup:    { why: 'Pure upward drive from a dead start — no bounce and no help from the other leg, so the quad and glute do all of it.', deep: 'Starting from the bottom with no lowering phase to rebound from makes this the most honest concentric leg exercise in the rotation. Knee-height box, and resist pushing off with the trailing foot — if you need it, the box is too high.' },
  slrdl:     { why: 'Hamstrings and glutes loaded one leg at a time, with the hip and ankle stabilisers working to keep you level — strength the two-leg version lets you fake.', deep: 'A barbell RDL lets the stronger side take more without you noticing. On one leg there is nowhere to hide, and the balance demand means the stabilisers around the hip and foot train alongside the hamstring. Square the hips — letting them open turns it into a much easier movement in a different plane.' },
  bstance:   { why: 'Nearly all the single-leg hamstring benefit, with a kickstand for balance so you can load heavier.', deep: 'The B-stance keeps ~80% of load on the front leg while the rear toe stops balance from limiting the set. You keep the single-leg hinge pattern and heavy hamstring stimulus without turning the lift into a balance drill on tired days.' },
  cableslrdl:{ why: 'The single-leg hinge with the balance problem removed, so the hamstring and glute can be loaded properly rather than limited by wobble.', deep: 'On a free single-leg RDL the limiting factor is usually balance rather than the muscle. The cable gives a slight anchor and constant tension, which means more usable load and a cleaner groove. A good way in to the free version, and a genuine overload tool once you have it.' },
  calfstand: { why: 'Straight-knee raises hit the gastrocnemius — the calf muscle that gives the lower leg its shape, and the one a seated raise misses entirely.', deep: 'The gastrocnemius crosses the knee, so it only works properly with the leg straight; bend the knee and the soleus underneath takes over. Full stretch at the bottom, pause at the top. Calves take a long range and a lot of reps before they complain, so the usual mistake is too little range rather than too little weight.' },
  slcalf:    { why: 'One calf at a time, so the stronger side stops covering for the weaker one — and each takes the full load instead of half.', deep: 'Two-legged raises let one side quietly take more, and calves are among the most commonly asymmetric muscles in the body. Working one at a time also doubles the load each calf sees for the same dumbbell. Let the weaker side set the reps and match it with the other.' },
  lpcalf:    { why: 'Heavy calf loading with balance out of the equation — the press holds far more weight than you can stand under.', deep: 'A standing raise is limited by what you can balance and grip; a leg press lets the calf take a genuinely heavy load with the rest of you supported. Straight knee, deep stretch, and control the way down rather than dropping into it — the lowering is where the calf is longest.' },
  calfseat:  { why: 'Bent-knee raises grow the soleus — the deeper half of the calf that straight-knee raises leave behind.', deep: 'With the knee bent, the gastrocnemius goes slack and the soleus does the lifting. It sits under the gastrocnemius and makes up a large share of calf size, so a calf trained only with straight knees is half-trained. Paired with the standing raise on Lower A, the two cover the whole calf twice a week. Pause in the stretch at the bottom and take sets close to failure [H4][H8].' },
  bkcalfpress:{ why: 'Soleus loading on the leg press — the deep calf endurance muscle, trained heavy and safe.', deep: 'Same logic as the seated raise: bent knee isolates the soleus. The press machine version suits heavier loading with a controlled range — drive through the ball of the foot and pause the stretch.' },
  pullover:    { why: 'Loads the chest in a stretched overhead position nothing else in the rotation reaches.', deep: 'The pullover takes the chest and lats through shoulder extension rather than horizontal adduction, so the tension peaks with the ribcage open and the pecs long. Stretched-position loading is one of the more consistent findings in the hypertrophy literature [H8], and this is the only lift in the chest rotation that gets there from overhead.' },
  dragcurl:    { why: 'Elbows travel backward instead of staying pinned, which biases the long head of the biceps — the part that makes the peak.', deep: 'Dragging the bar up the torso puts the shoulder into slight extension, and the biceps long head crosses the shoulder, so it is the head that lengthens and works hardest there. It is a strict lift by construction: there is nowhere for a hip swing to go, so the weight on the bar is an honest reading of what the biceps moved.' },
  concurl:     { why: 'Biceps with every cheat removed — one arm, elbow braced on your thigh, so the size you build is on the weaker side too.', deep: 'Bracing the elbow removes every bit of body english, so the biceps gets exactly the load you gave it and no more. Working one arm at a time also makes a side-to-side difference impossible to miss, which a barbell curl will hide for months.' },
  closegrip:   { why: 'The one triceps lift in the rotation you can actually go heavy on — a press, not an extension.', deep: 'Narrowing the grip shifts the work from chest to triceps while keeping the press pattern, so it carries load in a way an isolation extension never will. Heavy triceps work alongside the lighter extension work is the same compound-plus-isolation logic the rest of the block runs on [H3].' },
  diamondpu:   { why: 'Triceps to failure with nothing but the floor — and the reason the Upper day still happens when you are away from a gym.', deep: 'Hands close together under the sternum shifts the press from chest to triceps while keeping a pattern you can load with bodyweight alone. Elbows brushing the ribs rather than flaring, and add reps or elevate the feet once it gets easy.' },
  gobletsquat: { why: 'A second quad lift after the squat — the weight in front keeps you upright and puts the work in the quads.', deep: 'Holding load at the chest forces an upright torso and a deeper, more quad-biased squat than a back squat allows, with far less setup and far less to go wrong when tired. A useful second quad lift on a leg day that already has the barbell out of the way.' },
  sissysquat:  { why: 'Pure knee extension under bodyweight — the quads through a range the squat never visits.', deep: 'Letting the knees travel forward while the hips stay extended puts the quads under load in deep knee flexion, the position a squat deliberately avoids. Start with a short range and a hand on something; this is easy to overdo, and the knees will tell you before the quads do.' },
  pullthrough: { why: 'A hinge that loads the glutes hardest at lockout, where a deadlift is easiest.', deep: 'The cable pulls horizontally, so resistance peaks as the hips finish extending, which is exactly where a barbell hinge runs out of tension. It also teaches the hinge honestly — the bar path cannot be fudged — and it is kind to a lower back that has had a heavy RDL earlier in the week.' },
  backext:     { why: 'Glutes and hamstrings through a long range, with the spine supported rather than loaded.', deep: 'The 45° bench lets the hips flex and extend fully against gravity while the torso is braced, so the posterior chain gets a long-range dose without the spinal compression of another loaded hinge. Rounding the upper back slightly biases the glutes over the lower back, which is what this slot is for.' },
  walkinglunge:{ why: 'Each step catches your bodyweight and then drives it forward, so the quads and glutes are loaded in both directions.', deep: 'Stepping through rather than returning to the start means the front leg absorbs the landing and then produces the push, which loads both halves of the movement. Long steps and an upright torso; short choppy ones turn it into a quad-only exercise and lose the glute entirely.' },
  slpress:     { why: 'Heavy single-leg quad work with balance taken out — the leg can reach real failure without your stability giving up first.', deep: 'On a split squat or a lunge the limiting factor is often balance rather than the muscle. A single-leg press removes that, so the quad and glute fail on their own terms and the weaker side can be loaded honestly against the stronger one rather than being protected by it.' },
  donkeycalf:  { why: 'Hinging at the hips lengthens the calf further than standing does, and the stretched position is where it grows.', deep: 'Folded forward, the knee stays straight while the hip flexes, which puts the gastrocnemius into more stretch than an upright raise can reach. The extra range is the whole point, so a lighter weight taken all the way down beats a heavier one bounced through the middle.' },
  smithcalf:   { why: 'The bar tracks for you, so none of the set is spent staying upright — all of it goes into the calf.', deep: 'A fixed bar path removes balance as a limiter, which matters on a lift where the muscle is strong and the stabilisers fail first. Balls of the feet on a plate to get the stretch the floor will not give you, and take the full range every rep.' },
  seatedcalfdb:{ why: 'The bent-knee calf raise with nothing but a dumbbell — the version that works at home.', deep: 'A dumbbell on the knee and the ball of the foot on a plate reproduces what the seated machine does: knee bent, gastrocnemius slack, soleus doing the lifting. Worth having in the rotation purely so a missing machine never costs the slot.' },
  declinesitup:{ why: 'Abs trained the way every other muscle here is: through a long range, against a weight you can add to.', deep: 'The decline angle keeps tension on the rectus abdominis from a stretched position at the bottom rather than only at the crunch, and a plate held at the chest — or overhead, for more leverage — means the load can climb week to week like a squat does. Progressive load is the whole reason this is in the rotation; bodyweight ab work runs out of road quickly.' },
  reversecrunch:{ why: 'Works the abs from the bottom up — the pelvis moves, not the ribcage, which is the half a sit-up misses.', deep: 'Curling the pelvis toward the ribs biases the lower portion of the rectus abdominis and takes the hip flexors largely out of it, which a hanging leg raise does not. Slow and honest beats swinging: the moment momentum starts the set, the abs have stopped working. Add load by holding a dumbbell between the feet once bodyweight is easy.' },
  cablecurl:  { why: 'A curl that stays heavy at the top, where a dumbbell goes light — the biceps never get a rest point mid-rep.', deep: 'Free-weight curls lose tension as the forearm passes vertical, because gravity stops fighting you. A cable pulls horizontally the whole way, so the biceps are loaded through the entire rep including the squeeze at the top that a dumbbell hands back to you.' },
  ropeext:    { why: 'The long head of the triceps only loads properly with the arm overhead, and a rope lets it finish the lockout.', deep: 'Two of the three triceps heads cross only the elbow; the long head also crosses the shoulder, so it is stretched — and best trained — with the upper arm overhead [H6]. A rope splits at lockout, letting the forearms rotate out to complete a contraction a straight bar cuts short — so the rep finishes where a bar would leave it unfinished.' },
  slcalfseat: { why: 'One calf at a time, bent knee — the side that is quietly weaker stops hiding behind the strong one.', deep: 'Two-legged calf work lets the dominant side take more than its share, and calves are among the most asymmetric muscles most people own. Loading one at a time exposes that and makes the lagging side do its own reps. The bent knee keeps it on the soleus, so it slots straight into the seated calf rotation.' },
  copen:     { why: 'The adductors under a hard isometric — the inner thigh is trained directly by nothing else in this programme.', deep: 'No press, pull, squat or hinge loads the adductors the way this does, which makes them a genuine gap in most programmes and this the cheapest way to close it. The Copenhagen plank is also the best-evidenced adductor exercise there is. Top leg on the bench, body in one line, and count seconds per side rather than reps.' },
  sideplank: { why: 'The side of your trunk and the outer hip together — the muscles that stop your pelvis dropping, and the ones front-on ab work never reaches.', deep: 'Crunches and raises train the front of the trunk; this trains the side wall and the glute medius as one unit. It is an endurance position rather than a strength one, so count seconds rather than chasing load, and stop when your hips start sagging rather than when the timer says so.' },
  adductor:  { why: 'Machine-loaded groin strength — same injury insurance as the Copenhagen, dialled by pin.', deep: 'The adductor machine trains the same groin musculature as the Copenhagen plank with easier load selection. Slow negatives matter more than the number on the stack — the eccentric portion is where tendon-protective adaptation happens.' },
  squat:     { why: 'The most load you can put through your legs in one movement — quads and glutes grow from it, and it is the best single measure of whether you are getting stronger.', deep: 'Nothing else loads the legs this heavily in a single pattern, which is why it still anchors the leg day in a block built around the upper body. Depth matters more than the number on the bar: stopping above parallel cuts out the range where the glutes do most of their work. Heavy but crisp — a grinding rep costs more in fatigue than it pays in stimulus.' },
  frontsquat:{ why: 'Squatting with the bar in front forces an upright torso, which pushes the work onto the quads and makes your upper back hold position under load.', deep: 'The front rack keeps the chest up, so the knees travel further and the quads take more of the load than in a back squat. It is also self-limiting in a useful way: the set ends when your elbows drop, which is usually before your back is in trouble. Lighter than a back squat by a clear margin — that is the position, not a loss of strength.' },
  hacksquat: { why: 'Heavy, deep quad work with the balance taken away — so the quads, not your stability, end the set.', deep: 'The machine fixes the path, so you can take the quads close to failure through a full, deep range without technique or balance limiting the set. Deep knee flexion is where quad growth is strongest [H8]. On Lower A it follows the squat: the barbell builds the strength, the hack squat adds the growth volume with less fatigue to the back.' },
  legpress:  { why: 'Lots of quad and glute volume with almost no demand on the lower back — growth work after the squat.', deep: 'The leg press takes the trunk out of the lift, so the quads and glutes can be pushed close to failure without the back or balance giving out first. Depth is what makes it count [H8]: a full range, knees tracking over toes, no bouncing out of the bottom.' },
  rdl:       { why: 'Hamstrings loaded where they are longest, which is both where they grow most and where they tear — so strength here is protective as well as productive.', deep: 'A leg curl trains the hamstring at the knee; the RDL trains it at the hip, through a long stretch under heavy load. Stop where your hamstrings stop rather than where the floor is: a rounding back is the hips running out of range, and pushing past it moves the load onto your spine.' },
  trapbar:   { why: 'Hinge strength with a neutral grip and centred load — posterior-chain power, friendlier setup.', deep: 'The trap bar centres the load through your midfoot and spares grip and lower-back positioning demands. Same hip-hinge engine as the RDL — hamstrings and glutes — with a shape that stays clean under fatigue.' },
  goodmorning:{ why: 'A long-lever hamstring stretch under load — big posterior-chain payoff from a light bar.', deep: 'The good morning loads the hinge with the bar high on your back, creating a long lever that makes light weight feel meaningful through the hamstrings. Treat it as a stretch with load: slow, deep, never heavy enough to round.' },
  hipthrust: { why: 'The most direct glute exercise there is — it loads hip extension at the exact point the glute is working hardest.', deep: 'Squats and hinges load the glute mostly at the bottom, where it is stretched; the thrust loads it at the top, where it is fully shortened and contracting hardest. That makes it the best single lift for glute size and the easiest to add weight to. Full lockout, ribs down, and hold the squeeze for a second — cutting the top short removes the entire point.' },
  slhipthrust:{ why: 'One-side glute drive with a level-pelvis demand — propulsion and stability in a single move.', deep: 'The single-leg version halves the load but doubles the honesty: the working glute drives while the trunk fights rotation, exposing side-to-side gaps. Level hips throughout is the entire assignment.' },
  glutebridge:{ why: 'Floor-based glute drive — the same propulsion pattern, simplest possible setup.', deep: 'The barbell glute bridge shortens the range slightly versus the thrust, favouring heavy loading of the lockout — the exact position of toe-off. From the floor, hard squeeze, one-second hold.' },
  bench:     { why: 'The heaviest chest press available to you, and the lift the whole Push day is built around.', deep: 'A barbell moves more total load than dumbbells or a machine, which makes it the strongest single driver of chest size and the easiest number to follow across a thirty-week block. It is an anchor lift for that reason — everything else on the Push day rotates, this does not, so there is always one chest number running the length of the block.' },
  dbbench:   { why: 'Each arm carries its own weight and the dumbbells travel deeper than a bar allows — more range for the chest, and no strong side covering for the weak one.', deep: 'A barbell lets the dominant side take over without you noticing. Dumbbells make each side pay its own way and let the hands drop below chest level, loading the chest in a stretch a bar cannot reach. Expect less total weight than the barbell press; that is the range and the stability, not a step backwards.' },
  machpress: { why: 'A second chest press with the balancing removed, so you can push nearer to failure than you safely can under a barbell.', deep: 'A machine takes the stabilising work out, which means the chest reaches failure before your setup does. That makes it the right place to take a set genuinely close to the limit — where most of the growth is — without a spotter and without bailing early on a lift you cannot drop.' },
  pullup:    { why: 'The heaviest thing you can do for your lats, because you can hang weight off yourself — the main driver of back width.', deep: 'Vertical pulling is what builds the lats from armpit to waist, and the pull-up loads them with your whole bodyweight plus whatever you add. Full hang to chin over the bar on every rep: the bottom of the range is where the lat is longest and where most people quietly cut it short. Add weight once bodyweight stops being hard.' },
  latpull:   { why: 'The same vertical pull as the chin-up, dosed by a pin — so you can keep training the lats past the point bodyweight stops you.', deep: 'A pulldown lets you choose the weight rather than accept your own, which means you can reach genuine failure and keep adding volume after pull-ups have run out for the day. Pull to the upper chest and resist leaning back, which quietly turns it into a row and hands the work to the mid-back.' },
  assistpull:{ why: 'Pull-up pattern, subtracted load — building toward the real thing while banking back strength.', deep: 'Band or machine assistance preserves the vertical pull\'s full range while you build. Reduce assistance over weeks — the progression IS the program.' },
  dbrow:     { why: 'Lat and mid-back through a longer range than a barbell allows, one side at a time, so the weaker half has nowhere to hide.', deep: 'Rowing one arm supports the torso and gives the working lat a fuller range: the dumbbell can travel past the ribs at the top and hang further at the bottom than a bar would let it. It is also where you find out whether one side has been doing more than its share.' },
  csrow:     { why: 'Chest pinned to the pad so nothing but your back moves the weight — the strictest mid-back work in the rotation.', deep: 'With the torso supported there is no way to heave the load with the hips or lower back, so the weight that moves is the weight the upper back actually produced. That makes it the honest row, and the one to use when you want to know what your back can really do rather than what you can cheat.' },
  cablerow:  { why: 'Rowing with the load pulling the whole way — the lats and mid-back never get a rest point mid-rep.', deep: 'A free-weight row loses tension as the weight nears your body, because gravity stops fighting you near the top. A cable pulls horizontally through the entire stroke, so the back works from full stretch to full squeeze. Let the weight draw your arms forward at the end of each rep; that stretch is half the exercise.' },
  sealrow:   { why: 'Face down on a bench with the weight dead on the floor each rep — no momentum to borrow, all mid-back.', deep: 'Lying prone removes the lower back from the movement entirely, and the dead stop between reps kills the bounce. Every rep has to start from nothing, which is harder than it sounds and produces mid-back strength you can trust.' },
  ohp:       { why: 'Overhead strength builds the shoulder endurance behind ninety minutes of relaxed, rhythmic arm swing.', deep: 'Pressing overhead trains shoulders and triceps plus rib-down trunk control — the anti-arch discipline transfers to running posture under fatigue. Tired shoulders creep toward the ears and waste energy; strong ones stay loose and low.' },
  landmine:  { why: 'An angled press that most stiff shoulders tolerate when a straight overhead press does not — front delts and upper chest without the pinch.', deep: 'The bar travels on an arc between horizontal and vertical, which is usually the most comfortable pressing path for a shoulder that objects to overhead work. It also lets you press heavy one side at a time. A useful substitution rather than a first choice: if overhead pressing feels fine, the overhead press loads more.' },
  dbshoulder:{ why: 'Shoulder strength with independent arms — balanced, durable, swing-ready.', deep: 'Seated or standing, dumbbells let each shoulder work through its own natural path. The stimulus is the same: enough deltoid and tricep strength that your arm swing never becomes the weak link.' },
  incline:   { why: 'Tilts the press toward the upper chest — the part flat pressing underloads, and the part that fills out the top of the chest.', deep: 'The upper head of the pec responds to a more upright pressing angle, and flat work alone leaves it relatively undertrained. Thirty to forty-five degrees is enough; steeper turns it into a shoulder press and hands the work to the front delt. This is also the second chest exposure of the week that [H2] asks for.' },
  incmach:   { why: 'The incline press on rails — balanced pressing upkeep at low fatigue cost.', deep: 'Machine inclines keep the stimulus and drop the stabiliser cost — the right choice when the running week is brutal but you don\'t want to skip upper body.' },
  pushup:    { why: 'Chest and triceps while your trunk holds a rigid line — and the reason the Push day still happens when you are away from a gym.', deep: 'A deficit push-up is a press wrapped in a plank: hands on dumbbells let the chest drop below them for a real stretch while the abs stop the hips sagging. The trunk stiffness it demands is the same quality that holds you braced under a heavy bar.' },
  facepull:  { why: 'Rear delts and the muscles that hold your shoulder blades back — the counterweight to every press in this block.', deep: 'Pressing volume pulls the shoulders forward over time, and the external rotators and lower traps are what pull them back. This is the cheapest insurance in the programme against the shoulder discomfort that turns up when bench and incline volume climbs. Rope to the eyebrows, thumbs back, pause at the end.' },
  revpec:    { why: 'Rear delts on a fixed path — the same balancing work as a face pull, with the load far easier to add to.', deep: 'The machine removes the setup and lets you increase weight cleanly, which makes it the easier of the two to progress over a block. Squeeze and pause at the back of the arc; if you feel it mostly in your traps, drop the weight and keep the elbows level with the shoulders.' },
  bandpull:  { why: 'Micro-dose shoulder health — pull-aparts fight the rounded-forward creep between sessions.', deep: 'Band pull-aparts are portable posture maintenance: high reps, light resistance, scapulae doing exactly the retraction that hunched shoulders forget. Do them anywhere, often.' },
  pallof:    { why: 'Trains your trunk to resist being twisted — the job the abs actually do under a heavy bar, and one no crunch trains.', deep: 'Most ab work moves the spine. This one stops it moving: the cable is trying to rotate you and your only task is to refuse. That anti-rotation strength is what keeps you rigid under a loaded carry or a heavy single-leg lift. Press out slowly, and the further from the stack you stand, the harder it gets.' },
  cablechop: { why: 'Trains the trunk to produce rotation under control, not just resist it — the other half of what the abs and obliques do.', deep: 'The Pallof press trains refusing to rotate; the chop trains rotating on purpose, through a full arc with the hips leading rather than the arms. Both matter, and most programmes only ever do the first. Keep the arms straight and drive from the hips — arms-only turns it into a shoulder exercise.' },
  bandpallof:{ why: 'The anti-rotation press with a band — same trunk stiffness, zero equipment excuses.', deep: 'Band resistance grows through the press-out, peaking exactly where your leverage is worst. Same anti-twist trunk training as the cable version, doable at home or trackside.' },
  carry:     { why: 'Grip, trunk and upper back working together under a load you have to walk with — hard to fake and hard to replace.', deep: 'Holding a heavy weight in one hand forces the opposite side of your trunk to stop you tipping, while the grip and upper back simply have to hold on. It trains three things at once in a way that costs almost no recovery, which is why it survives in a programme with no room to spare. Stand tall and resist leaning away from the weight.' },
  safarmer:  { why: 'The suitcase carry, standing still — lateral trunk endurance by the second.', deep: 'The static single-arm hold isolates the anti-lean component: obliques and QL holding your spine vertical against a one-sided pull. Time under tension replaces steps — same pelvis-level payoff.' },
  abwheel:   { why: 'Trains the abs to stop your spine arching — the same job they do when you are braced under a heavy bar.', deep: 'Rolling out loads the anterior core in extension rather than flexion: the abs are working to resist the arch, not to curl you up. That is a different quality from a crunch and the one that transfers to holding position under load. Shorten the range the moment your lower back starts talking.' },
  hangraise: { why: 'Abs working from a dead hang with the pelvis doing the moving — the hardest bodyweight ab exercise there is.', deep: 'Curling the pelvis up is what makes this an ab exercise; swinging straight legs from a flat back trains mostly hip flexors and is the common way to get it wrong. Strict and slow, and end the set on the rep before the swing starts rather than when you run out.' },
  cablecrunch:{ why: 'Abs against a weight you can add to — the only way to progress them the way you progress everything else here.', deep: 'Most ab work is bodyweight and stalls the moment you can do it, which is why abs plateau while everything else grows. A cable crunch lets you put the stack up week to week. Flex the spine deliberately and keep the hips still — this is ribcage toward pelvis, not a hip hinge.' },
  /* ---- Hypertrophy phase — honestly framed, not stretched to fit "helps your
     half." This phase's actual goal is chest/arm growth, so its rationale is
     the training-science case for that, not a running-transfer story that
     wouldn't be true for a curl. */
  // ---- Hypertrophy block (v34). Honest voice: these are growth lifts for the
  // block you asked for, not running-support lifts, and they say so. ----
  latraise:    { why: 'Side delts are the muscle every press barely touches — this is their only direct work, and it is what gives a shoulder its width.', deep: 'Pressing loads the front delt; the side delt only does real work when the arm travels out to the side against resistance. Without direct raises it stays the weak point of an otherwise well-pressed shoulder. High reps, short rest, close to failure — once sets are hard the rep range matters little for growth [H3][H4].' },
  reardelt:    { why: 'Rear delts and upper back keep the shoulder balanced when pressing volume goes up — the face pull\'s job, a heavier dose of it.', deep: 'Rear delts respond to the same near-failure, moderate-rep work as any small muscle. Hinged over with the arms wide takes the traps out of it; a slight pinkies-up turn puts the rear delt in charge.' },
  cableflye:   { why: 'Chest through a long stretch under constant tension — the range a press never loads at the bottom.', deep: 'Training a muscle at long lengths grows it more [H6][H7][H8]; the cable keeps tension where a dumbbell flye loses it at the top. It rotates with the DB flye and the incline press so the pattern changes every block [H9].' },
  preachercurl:{ why: 'Biceps with the swing removed: the pad makes every rep strict, and the bottom of the rep is the hard part.', deep: 'On the pad the arm sits in front of the body, so the stretched bottom position is where tension peaks — the rep the incline curl gets from behind, this gets from in front. Lower all the way; the shortened rep is the one that doesn\'t count [H8].' },
  legcurl:     { why: 'Seated, not lying: the hamstrings are stretched at the hip while they work at the knee, and that is where they grow most.', deep: 'The seated leg curl produced roughly half again as much hamstring growth as the prone version over twelve weeks — same muscle, longer length [H7]. In this block it is the hamstrings\' main growth lift; the RDL keeps the hinge strong.' },
  legext:      { why: 'Quads in isolation — the rectus femoris is barely trained by squats, and this is the block for it.', deep: 'The rectus femoris crosses the hip, so squats and presses leave it under-worked; the extension is the only lift here that loads it hard. Long, controlled reps close to failure [H3][H4]. A growth lift, on both leg days since v77.' },
  dbflye:      { why: 'Chest volume the pressing lifts don\'t fully cover — a stretch-focused exercise adds range a press can\'t reach.', deep: 'Pressing and flye work overlap but aren\'t redundant: a flye loads the chest through a longer stretch under tension than a press does, and that stretched-position loading is part of what current hypertrophy research points to for growth. Pick a weight you can control at the bottom: a flye is one of the few lifts where the stretched position is also the vulnerable one, and the chest grows from tension there rather than from how far the dumbbells travel.' },
  dip:         { why: 'Bodyweight-loadable chest and triceps volume, deep stretch at the bottom that a press alone won\'t give you.', deep: 'The forward-leaning dip biases chest over triceps and takes the shoulder through a deep stretched position under load. It scales by adding weight once bodyweight gets easy, same principle as the pull-up already in this app.' },
  bbcurl:      { why: 'The heaviest curl you have — both arms on one bar is how you actually add weight to biceps across a block.', deep: 'Every pulling exercise in the programme trains biceps incidentally, never as the target; direct curls close that gap. This is the anchor lift for tracking biceps progress — the accessory curl slot rotates, this one does not, so there is always one arm number running the length of the block.' },
  hammercurl:  { why: 'Neutral-grip curl — hits the brachialis and forearm, the part a regular curl leaves out.', deep: 'Turning the palms to face each other shifts emphasis toward the brachialis, a muscle that sits under the biceps and adds width and elbow-flexion strength a supinated curl undertrains. Grip variety is genuinely different stimulus here, not just a change of scenery.' },
  inclinecurl: { why: 'Arms trail behind your torso, so the biceps start from a real stretch every rep — no cheating the bottom.', deep: 'The incline bench pins your shoulders back, taking away the swing and hip-drive that sneak into a standing curl once it gets heavy. Stretched-position tension is one of the more consistent findings in recent hypertrophy research, and this is the version of a curl that guarantees it.' },
  pushdown:    { why: 'Triceps make up most of your upper arm — this is the anchor lift for tracking that muscle across the phase.', deep: 'The triceps are roughly two-thirds of upper-arm size, yet nothing in the base program trains them directly. Constant cable tension through the full lockout makes this a reliable, easy-to-load anchor — the accessory triceps slot rotates every block, this one stays put so there\'s a number worth tracking.' },
  overheadext: { why: 'Overhead position stretches the long head of the triceps — the part a pushdown barely touches.', deep: 'The triceps\' long head crosses the shoulder as well as the elbow, so it only gets a real stretch when the arm is overhead. A pushdown alone will grow triceps but will undertrain this specific head — this fills that gap.' },
  skullcrusher:{ why: 'The long head of the triceps stretched overhead, but under a barbell — so the arm takes more load than a single dumbbell allows.', deep: 'Same long-head-stretch logic as the overhead extension, but a bar (or EZ-bar) lets you load it more heavily than a single dumbbell — useful once bodyweight-adjacent triceps work stops being the limiting factor.' },
  // ---- v70: the widened rotation pools ----
  kickback:    { why: 'Triceps loaded hardest at full lockout — the shortened end of the range the overhead work leaves untrained.', deep: 'With the upper arm held parallel to the torso the triceps are shortest, and weakest, exactly where the resistance peaks. The overhead extensions load the stretched end; this loads the other. A cable, not a dumbbell — a dumbbell kickback has no tension at all for the first half of the rep.' },
  cablelatraise:{ why: 'Loads the side delt where a dumbbell gives it nothing — a cable is hardest at the bottom, exactly where a raise is easiest.', deep: 'A dumbbell lateral raise has almost no tension in the first third of the range, because gravity pulls straight down the arm. A cable from a low pulley behind you keeps the load on from the dead-hang position, so the same muscle is trained through a range the dumbbell version effectively skips [H9].' },
  uprightrow:  { why: 'Side delts and upper back pulling together, which lets you use far more load than any straight-arm raise will.', deep: 'Everything else in this pool is a raise with a straight arm. Bending the elbow lets the side delt work alongside the upper back and take real weight. Wide grip, and stop at shoulder height: the narrow high-pull version is the one with the impingement reputation and there is no reason to train it.' },
  spidercurl:  { why: 'The one curl that is hardest at the top, so the biceps are loaded at the squeeze end of the range every other curl here lets you off.', deep: 'Lying chest-down on an incline, the arms hang vertically, so resistance peaks with the elbow fully bent rather than at mid-range. The incline and Bayesian curls load the stretched end; this loads the shortened end. Rotating between them covers a strength curve that any single curl leaves half-trained [H9].' },
  bayesiancurl:{ why: 'Biceps stretched behind your body under constant cable tension — the longest position the muscle can be trained in.', deep: 'The long head of the biceps crosses the shoulder, so it is only fully stretched when the arm is behind the body. A cable from a low pulley keeps tension through that whole stretched position, where a dumbbell simply hangs. Stretched-position loading is one of the more consistent findings in the recent hypertrophy literature [H6][H8].' },
  tbarrow:     { why: 'The row you can load heaviest — a neutral grip and a supported torso let the back take more weight than any dumbbell or cable version.', deep: 'The neutral grip is a strong position and the support keeps the lower back out of the equation, so the limiting factor is the back itself rather than your ability to hold a hinge. In the rotation it is the heavy option against the cable row\'s constant tension and the seal row\'s strictness [H9].' },
  pendlayrow:  { why: 'Every rep starts dead on the floor, so the back produces all the force from nothing — and it loads the lats from their longest position.', deep: 'Resetting the bar between reps removes the stretch-shortening bounce a touch-and-go row lives on, which means each rep is started by the lats rather than finished by them. Hinged to parallel it also loads the back at full stretch, the same principle behind the incline curl and the seated leg curl [H6].' },
  // ---- v70: the benchmark lifts ----
  benchmax:    { why: 'The same weight every test, and the only question is how many reps you get. That is the number the chart follows.', deep: 'Training PRs get rarer as a block goes on. That is normal, and it reads like stalling. A fixed-load rep-out is immune to it: the load never changes, so more reps is unambiguously more strength, and a set you could do eight times in October and twelve times in February is progress nothing else in the app shows you as cleanly. It carries its own exercise id so the RPE 10 it always ends at never reaches the real bench press.' },
  chinmax:     { why: 'Relative strength, tested the same way every four weeks. Get stronger or get leaner and this number moves.', deep: 'A max-rep pull-up set is the cheapest whole-body strength test there is, and unlike a loaded lift it responds to bodyweight as well as to strength — which is exactly what you want to watch when the goal is a leaner, stronger upper body. Full hang to chin over the bar on every rep, or the comparison to last time is worth nothing.' },
  abmax:       { why: 'The ab test. Strict hanging leg raises to failure — no load to fiddle with, just reps against last time.', deep: 'Abs are awkward to benchmark because most ab work is either untimed or unloaded. Strict hanging leg raises scale cleanly in reps and demand the trunk flexion this block trains for, and because the score is bodyweight-relative it moves when you get leaner — which is the other half of what makes abs visible.' },
};
for (const id in INSIGHTS) if (EXERCISES[id]) Object.assign(EXERCISES[id], INSIGHTS[id]);
/* generic taper-phase line (exercise-specific taperWhy overrides if present) */
const TAPER_WHY = 'Taper mode: today is about keeping this pattern sharp, not building it — light, crisp, done. Race legs are the priority.';

/* =====================================================================
   HOWTO — step-by-step setup/execution, one level deeper than `cue`.
   `cue` stays a single reminder for mid-set glancing; `steps` is for the
   first time you meet a movement or a variant, read once before you start.
   Scoped to the exercises TEMPLATES actually prescribes (every session in
   buildProgram() draws from this list) rather than the full 54-entry
   library — swap-only variants keep their `cue` alone. Same voice as
   PREPS/STRETCHES: short, plain, second person.
   ===================================================================== */
const HOWTO = {
  /* Added v40 with the coreAcc and widened quadAcc pools — a rotating slot
     can surface either of these on any given block, and every exercise the
     app can prescribe owes the user steps. */
  cablecrunch:{ steps: ['Kneel facing the stack, rope behind your head, hands by your ears.', 'Set your hips and leave them there — this is a spine movement, not a hip hinge.', 'Curl your ribcage down toward your pelvis, rounding the spine deliberately.', 'Come back up under control until you feel the abs lengthen, then go again.'] },
  frontsquat: { steps: ['Bar across the front delts, elbows driven high — the rack, not your hands, holds it.', 'Brace hard, then squat straight down with an upright torso.', 'Let the elbows stay up; the moment they drop the bar follows.', 'Drive up through mid-foot. Stop the set when the elbows start falling, not when the legs give out.'] },
  boxjump:    { steps: ['Stand close to the box, feet hip-width.', 'Swing your arms back, then drive them forward as you jump.', 'Land soft and quiet with both feet, knees slightly bent.', 'Step back down — never jump down, that\'s free eccentric load you don\'t need.'] },
  bss:        { steps: ['Rear foot up on a bench behind you, laces down.', 'Front foot far enough forward that your knee stays over your ankle at the bottom.', 'Drop straight down, back knee grazing the floor.', 'Drive up through the front heel — don\'t push off the back foot.'] },
  slrdl:      { steps: ['Stand on one leg, soft knee, dumbbell in the opposite hand.', 'Hinge forward at the hip, letting the back leg rise as a counterbalance.', 'Keep your hips square — don\'t let them open up.', 'Go as low as your hamstring flexibility allows, then squeeze the glute back to standing.'] },
  calfstand:  { steps: ['Stand tall, balls of your feet on a step or plate if you have one.', 'Rise onto your toes as high as you can, pause a beat at the top.', 'Lower slow, all the way down until you feel a real stretch.', 'Keep the knee straight throughout — bending it turns this into the seated version.'] },
  copen:      { steps: ['Lie on your side, propped on the bottom elbow, directly under your shoulder.', 'Top leg goes on a bench, bottom leg stays underneath.', 'Lift your hips until your body is one straight line from shoulder to ankle.', 'Hold — no sagging at the hips, no rotating forward or back.'] },
  squat:      { steps: ['Bar on your upper back, feet shoulder-width, toes slightly out.', 'Brace your core, unrack, and step back before you start.', 'Sit down and back, knees tracking over your toes, chest tall.', 'Go to at least parallel, then drive up through the whole foot.'] },
  rdl:        { steps: ['Bar in hand at hip height, soft knees.', 'Push your hips straight back, chest staying proud, bar tracking close down your thighs.', 'Stop when you feel a real hamstring stretch — usually mid-shin, not the floor.', 'Drive your hips forward to stand, squeezing the glutes at the top.'] },
  hipthrust:  { steps: ['Upper back braced against a bench, bar rolled over your hips.', 'Feet flat, roughly shin-vertical at the top of the rep.', 'Drive through your heels, pushing your hips to full extension.', 'Squeeze glutes hard for a full second at the top before lowering under control.'] },
  slhipthrust: { steps: ['Upper back against a bench, one foot planted, the other leg held up off the floor.', 'Shin roughly vertical under the working knee at the top.', 'Drive through the planted heel to full hip extension, keeping both hips level.', 'The lifted leg is there to make you honest — if your hips twist to help, the weight is too heavy.'] },
  calfseat:   { steps: ['Sit at the machine, knees bent under the pads, balls of your feet on the platform.', 'Lower your heels for a full stretch.', 'Rise onto your toes as high as you can, slow tempo throughout.', 'The bent knee takes the gastrocnemius out of it — this is soleus work, so it can take higher reps than it feels like it should.'] },
  bench:      { steps: ['Lie back, eyes roughly under the bar, feet planted flat.', 'Grip just outside shoulder width, shoulder blades pulled together and down.', 'Lower the bar to your chest under control, elbows at a moderate angle (not flared to 90°).', 'Drive it back up in a straight line — don\'t let it drift toward your face.'] },
  pullup:     { steps: ['Hang from the bar, hands just outside shoulder width.', 'Pull your shoulder blades down first, then bend the elbows to bring your chin over the bar.', 'Lower all the way to a full hang each rep — that\'s the range that counts.', 'Add weight via a belt or held dumbbell once bodyweight reps stop being hard.'] },
  dbrow:      { steps: ['One knee and hand on a bench, back flat, opposite foot on the floor.', 'Let the dumbbell hang straight down from a relaxed shoulder.', 'Pull it to your hip, leading with the elbow, not the hand.', 'No torso twist — if you need to rotate to finish the rep, the weight is too heavy.'] },
  cablechop:  { steps: ['Set the cable high, stand side-on, and hold the handle with both hands, arms straight.', 'Pull down and across your body to the opposite hip, turning from the hips — your arms just transmit the force.', 'Let your back foot pivot so the hips can rotate fully.', 'Return slowly against the cable. Do all reps on one side, then switch.'] },
  pallof:     { steps: ['Stand side-on to the cable, handle at chest height.', 'Press the handle straight out from your chest until your arms are fully extended.', 'Hold — the cable is trying to rotate you toward it, and your only job is to resist.', 'Bring it back to your chest under control and repeat.'] },
  carry:      { steps: ['Pick up one heavy dumbbell in one hand, the other hand free.', 'Stand tall — resist leaning away from the weight.', 'Walk with even, level steps, hips staying square.', 'Set it down under control at the target distance, then switch hands next set.'] },
  ohp:        { steps: ['Bar at collarbone height, grip just outside shoulder width.', 'Brace your glutes and core hard — this is a full-body lift, not just shoulders.', 'Press straight up, tucking your head through once the bar clears your face.', 'Lock out fully overhead, bar stacked over mid-foot.'] },
  csrow:      { steps: ['Chest flat against the pad, feet braced.', 'Start with arms fully extended, shoulder blades allowed to spread.', 'Pull your elbows back past your ribs, squeezing your shoulder blades together.', 'Control the weight back out — don\'t let it yank your arms straight.'] },
  incline:    { steps: ['Set the bench to 30–45°, dumbbells resting on your thighs.', 'Kick them up to your shoulders as you lie back.', 'Press up and slightly in, stopping just short of locking your elbows.', 'Lower under control to a stretch at the bottom, elbows around 45° from your torso.'] },
  facepull:   { steps: ['Rope attachment at roughly eye height on the cable.', 'Pull toward your face, leading with your elbows high and wide.', 'Aim the ends of the rope toward your eyebrows, thumbs pointing back.', 'Pause and squeeze your shoulder blades together before returning slowly.'] },
  abwheel:    { steps: ['Kneel, wheel in both hands, directly under your shoulders.', 'Roll forward slowly, keeping your hips tucked under — no arch in the lower back.', 'Go only as far as you can control while keeping that flat-back position.', 'Pull back to start using your abs, not your hip flexors.'] },
  glutebridge: { steps: ['Lie on your back, bar over your hips, knees bent, feet flat.', 'Feet a little closer to your hips than a hip thrust — shins near-vertical at lockout.', 'Drive your hips up to full extension, squeezing hard at the top.', 'Lower with control back to the floor between reps.'] },
  pushup:     { steps: ['Hands on two dumbbells (or blocks), set slightly wider than shoulder width.', 'Body in one straight line from head to heels.', 'Lower your chest below the level of your hands — the deficit is the point.', 'Press back up without letting your hips sag or pike.'] },
  bandpull:   { steps: ['Hold the band at chest height, arms straight out in front, shoulder-width grip.', 'Pull the band apart by driving your shoulder blades together.', 'Keep your arms straight throughout — the movement comes from the shoulder blades, not the elbows.', 'Control the return; don\'t let the band snap your hands back in.'] },
  hacksquat:   { steps: ['Shoulders under the pads, back flat on the sled, feet mid-platform about shoulder width.', 'Unlock and lower under control until your thighs pass parallel.', 'Drive through the whole foot, knees tracking over your toes.', 'Stop just short of locking out at the top — keep tension on the quads.'] },
  lpcalf:      { steps: ['Sit in the leg press, balls of your feet on the bottom edge of the platform, legs straight.', 'Let the platform push your heels back for a full stretch.', 'Press through the balls of your feet as high as you can, pause a beat.', 'Lower slowly; keep the knees straight so the calves, not the quads, do the work.'] },
  slcalf:      { steps: ['Stand on one foot on a step, holding something for balance, a dumbbell in the other hand if you have one.', 'Lower the heel all the way down for a full stretch.', 'Rise as high as you can onto the ball of the foot, pause at the top.', 'Slow on the way down — all reps on one leg, then switch.'] },
  bkcalfpress: { steps: ['Sit in the leg press with your knees bent to about 90°, balls of your feet on the platform edge.', 'Keep the knee bend fixed — the bent knee is what makes this soleus work.', 'Press through the balls of your feet, pause at the top.', 'Lower slowly into a full stretch before the next rep.'] },
  revlunge:    { steps: ['Stand tall, dumbbells at your sides.', 'Step one foot back and lower until the back knee grazes the floor, front shin near vertical.', 'Drive through the front heel to stand, bringing the back foot forward.', 'All reps on one leg, then switch — or alternate if balance is the limiter.'] },
  /* v54 — the three promoted from swap-only into the rotation needed steps;
     the rest are new. Every exercise a pool can surface owes the user these. */
  machpress:   { steps: ['Set the seat so the handles sit at mid-chest height.', 'Grip the handles, shoulder blades pinned back against the pad.', 'Press until the arms are straight without letting the shoulders roll forward.', 'Return under control until you feel the chest lengthen, then go again.'] },
  latpull:     { steps: ['Set the thigh pad so you cannot lift off the seat.', 'Grip wider than your shoulders, chest up, slight backward lean and hold it there.', 'Pull the bar to your upper chest by driving the elbows down.', 'Let it rise all the way until the lats are stretched — no heaving the torso to start the next rep.'] },
  sealrow:     { steps: ['Lie face down on a bench set high enough that the weights clear the floor.', 'Let the arms hang straight down, dumbbells dead on the floor between reps.', 'Row to the ribs, leading with the elbows, shoulder blades pulling together.', 'Lower to a full dead stop. No swing is available lying down — that is the point.'] },
  pullover:    { steps: ['Lie along or across a bench, one dumbbell held over your chest in both hands.', 'Ribs down and braced — this is a shoulder movement, not a back arch.', 'Lower the weight in an arc behind your head until you feel the chest and lats stretch.', 'Pull it back over your chest along the same arc, elbows only slightly bent throughout.'] },
  dragcurl:    { steps: ['Stand with a barbell at your thighs, shoulder-width grip.', 'Curl by dragging the bar straight up your torso, keeping it in contact.', 'Let your elbows travel backward as the bar rises — this is what makes it a drag curl.', 'Lower along the same path. The range is shorter than a normal curl; do not chase a higher finish.'] },
  concurl:     { steps: ['Sit on a bench, feet wide, dumbbell in one hand.', 'Brace the back of that upper arm against the inside of your thigh.', 'Curl to the shoulder, squeezing at the top, with the elbow staying put.', 'Lower all the way to straight. Finish the arm, then swap and match the reps.'] },
  closegrip:   { steps: ['Lie on the bench and grip the bar about shoulder-width — narrower is hard on the wrists, not better for the triceps.', 'Unrack, elbows tucked toward the ribs rather than flared out.', 'Lower to the lower chest, keeping the tuck.', 'Press back up and lock out. Elbow position is the whole exercise.'] },
  diamondpu:   { steps: ['Hands on the floor under your sternum, index fingers and thumbs touching.', 'Body in one line from head to heels, ribs down.', 'Lower until the chest touches your hands, elbows brushing past your ribs.', 'Press back to straight arms. Raise the hands onto a bench if the floor version breaks form.'] },
  gobletsquat: { steps: ['Hold one dumbbell vertically against your chest, both hands under the top end.', 'Feet a little wider than shoulders, toes turned out slightly.', 'Sit straight down, elbows tracking inside the knees, chest tall.', 'Drive up through mid-foot. The weight in front is what keeps you upright — let it.'] },
  sissysquat:  { steps: ['Stand tall, holding something solid for balance.', 'Rise onto the balls of your feet and let the knees travel forward as you lean back.', 'Keep the hips extended — a straight line from knee to shoulder throughout.', 'Go only as deep as the knees tolerate, then pull back up with the quads. Build range slowly.'] },
  pullthrough: { steps: ['Face away from a low pulley, rope between your legs, and walk out to tension.', 'Hinge at the hips, letting the rope travel back behind you, knees soft.', 'Feel the hamstrings lengthen, then stand tall by squeezing the glutes.', 'Finish with hips fully extended and ribs down — do not lean back past standing.'] },
  backext:     { steps: ['Set the pad just below the hip crease so your hips can flex freely.', 'Cross your arms or hold a plate to your chest.', 'Lower under control until the hamstrings are stretched.', 'Drive back up with the glutes and stop when your body is level. Never arch beyond it.'] },
  walkinglunge:{ steps: ['Dumbbells at your sides, stand tall with space ahead of you.', 'Step forward into a long lunge, lowering the back knee toward the floor.', 'Drive through the front heel and step the back foot through into the next lunge.', 'Keep the torso upright throughout. Count reps per leg, not steps.'] },
  slpress:     { steps: ['Sit in the leg press and place one foot centred on the platform.', 'Release the safeties and lower until the knee reaches about 90° or your depth limit.', 'Press back without locking the knee out hard.', 'Keep the hips square — if one side of your pelvis lifts, the weight is too heavy.'] },
  donkeycalf:  { steps: ['Set up in the machine with the pad across your hips and the balls of your feet on the platform.', 'Hinge forward so your torso is close to horizontal, knees straight.', 'Let the heels drop for a full stretch.', 'Rise as high as you can and pause. The hinged position is what makes this different — keep it.'] },
  smithcalf:   { steps: ['Set the bar across your upper traps and stand with the balls of your feet on a plate or step.', 'Unlock the bar and let the heels sink for a full stretch.', 'Rise onto the toes as high as the ankle allows, pause at the top.', 'Lower slowly. With no balance demand, the tempo is what makes it hard.'] },
  seatedcalfdb:{ steps: ['Sit on a bench, ball of one foot on a book, plate or step.', 'Rest a dumbbell on that knee and hold it steady.', 'Let the heel drop below the step for a full stretch.', 'Press up onto the toes, pause, and lower slowly. Match the reps on the other side.'] },
  declinesitup:{ steps: ['Hook your feet under the pads on a decline bench, plate held against your chest.', 'Lower under control until your back is flat on the bench and you feel the abs lengthen.', 'Curl up by rounding your spine — ribs toward hips — rather than hinging stiffly at the waist.', 'Once a set of 12 is comfortable, hold a heavier plate rather than adding reps forever.'] },
  reversecrunch:{ steps: ['Lie on your back, hands by your hips or gripping something solid behind your head.', 'Knees bent to about 90°, thighs vertical to start.', 'Curl your pelvis off the floor and draw the knees toward your nose — the movement is small.', 'Lower slowly. If your feet swing or your back arches, you are using momentum, not abs.'] },
  cablecurl:   { steps: ['Stand a pace back from a low pulley, bar or handle in both hands, palms up.', 'Pin your elbows to your sides — they are a hinge, not a lever.', 'Curl up without letting the elbows drift forward.', 'Lower under control all the way to a straight arm; the cable keeps pulling, so do not let it snatch you back.'] },
  ropeext:     { steps: ['Set the pulley high, take the rope and turn away from the stack.', 'Rope behind your head, upper arms beside your ears and staying there.', 'Extend to straight, splitting the two ends of the rope apart at the top.', 'Let the elbows bend back to a deep stretch behind your head before the next rep.'] },
  slcalfseat:  { steps: ['Sit at the calf machine with one foot on the platform, the other resting aside.', 'Lower that heel slowly into a full stretch.', 'Press up as high as the joint allows and pause at the top.', 'Finish the set, then match the reps exactly on the other side — the weaker leg sets the number.'] },
  stepup:      { steps: ['Face a box or bench about knee height, dumbbells at your sides.', 'Put one whole foot on the box and drive through that heel to stand up on it.', 'Don\'t push off the bottom foot — the top leg does all of it.', 'Step down under control, same leg leading each rep, then switch.'] },
  landmine:    { steps: ['Bar in a landmine (or wedged in a corner), end of the bar held at your shoulder, half-kneeling or standing.', 'Brace the core, then press the bar up and forward until your arm is straight.', 'Lower under control back to the shoulder.', 'Weight is the plates only — the angled path is easier on cranky shoulders than a straight overhead press.'] },
  legpress:    { steps: ['Feet mid-platform, about shoulder width, back and hips flat against the pad.', 'Unlock, then lower the sled until your knees are near your chest — as deep as your hips stay down.', 'Drive through the whole foot, knees tracking over your toes.', 'Stop just short of locking the knees at the top.'] },
  cablerow:    { steps: ['Sit tall at the low pulley, feet braced, slight bend in the knees.', 'Pull the handle to your lower ribs, elbows driving back past your sides.', 'Squeeze the shoulder blades together for a beat.', 'Let the weight pull your arms long again under control — no rounding forward.'] },
  dbshoulder:  { steps: ['Sit or stand tall, dumbbells at shoulder height, palms forward or slightly turned in.', 'Brace, then press both up until your arms are straight overhead.', 'Lower under control to just below ear height.', 'Weight is per dumbbell; keep the ribs down, no leaning back.'] },
  hangraise:   { steps: ['Hang from the bar, arms straight, body still.', 'Lift your knees (or straight legs) toward your chest without swinging.', 'At the top, curl your pelvis up — that is where the abs work.', 'Lower slowly all the way, then let the swing settle before the next rep.'] },
  latraise:    { steps: ['Stand tall, a dumbbell in each hand at your sides, slight forward lean.', 'Raise both arms out to the sides, leading with your elbows.', 'Stop at shoulder height — higher is traps, not delts.', 'Lower slowly; no swing from the hips to start the next rep.'] },
  reardelt:    { steps: ['Hinge at the hips until your torso is near parallel, dumbbells hanging under your chest.', 'Raise the arms out wide, elbows slightly bent, pinkies leading.', 'Squeeze between the shoulder blades without shrugging.', 'Lower under control — light weight, strict reps.'] },
  cableflye:   { steps: ['Set both pulleys at chest height, a handle in each hand, step forward into a split stance.', 'Arms wide with a slight fixed elbow bend — feel the stretch across the chest.', 'Sweep the handles together in front of your chest and squeeze for a beat.', 'Open back out slowly — the stretch at the back is where the growth is.'] },
  preachercurl:{ steps: ['Sit at the preacher bench, armpits snug over the top of the pad.', 'Curl the dumbbells up without lifting your elbows off the pad.', 'Squeeze at the top.', 'Lower all the way to a straight arm — slowly, that is the hard part.'] },
  legcurl:     { steps: ['Sit in the machine, back flat against the pad, thigh pad locked snug.', 'Legs straight out on the roller to start — that stretched position is the point.', 'Curl your heels down and under as far as the machine allows.', 'Return slowly to straight legs; no bouncing at the top.'] },
  legext:      { steps: ['Sit back in the machine, knees lined up with the pivot, pad on your shins.', 'Extend to a full lockout and squeeze the quads for a beat.', 'Lower under control, at least three seconds.', 'Lean back slightly if the machine allows — it lengthens the rectus femoris.'] },
  dbflye:      { steps: ['Lie on a flat or slightly inclined bench, a dumbbell in each hand above your chest.', 'Set a slight, fixed bend in your elbows and keep it there the whole set.', 'Lower your arms out to the sides in an arc until you feel a real stretch across your chest.', 'Bring the dumbbells back together over your chest in the same arc, squeezing at the top.'] },
  dip:         { steps: ['Support yourself on parallel bars, arms locked.', 'Lean your torso forward and lower under control, elbows flaring slightly out.', 'Go down until you feel a real stretch across your chest.', 'Press back up without letting your shoulders shrug toward your ears.'] },
  bbcurl:      { steps: ['Stand tall, bar in an underhand grip, roughly shoulder width.', 'Elbows pinned to your sides for the whole set.', 'Curl the bar up without letting your elbows drift forward or your hips swing.', 'Lower under control all the way to a straight arm.'] },
  hammercurl:  { steps: ['Stand tall, a dumbbell in each hand, palms facing your body.', 'Curl one or both dumbbells up keeping your thumbs pointed up throughout.', 'Elbows stay pinned to your sides — no swing.', 'Lower under control to a straight arm.'] },
  inclinecurl: { steps: ['Sit back on an incline bench, arms hanging straight down behind your torso.', 'Curl the dumbbells up without letting your elbows drift forward.', 'Squeeze at the top.', 'Lower slowly all the way down — this is where the stretch happens, don\'t rush it.'] },
  pushdown:    { steps: ['Stand at the cable stack, bar or rope attachment at chest height.', 'Elbows pinned to your ribs for the whole set.', 'Press down to a full lockout, squeezing the triceps.', 'Let the weight travel back up under control, elbows never leaving your sides.'] },
  overheadext: { steps: ['Sit or stand tall, one or two dumbbells held overhead, arms straight.', 'Elbows pointed forward and kept still.', 'Lower the weight behind your head until you feel a real stretch.', 'Press back up to straight arms without letting the elbows flare out.'] },
  skullcrusher:{ steps: ['Lie on a bench, bar held straight above your shoulders.', 'Keeping your upper arms still and vertical, bend only at the elbow.', 'Lower the bar toward your forehead, not your chest.', 'Extend back to straight arms, elbows staying stacked over your shoulders throughout.'] },
  // ---- v70 ----
  kickback:     { steps: ['Low-to-mid pulley, single handle, hinge forward to about 45°.', 'Pin the working upper arm against your side, parallel to the floor, and leave it there.', 'Straighten the elbow until the arm is fully locked out behind you, and hold a beat.', 'Return only as far as the elbow bending — if the upper arm drops, the weight is too heavy.'] },
  /* dbbench, incmach and revpec have been in the library since the race block
     but were only ever swap targets, which need no steps. v70 put them into
     rotation pools, so the app can now prescribe them and owes the user the
     same instructions as everything else it schedules. */
  dbbench:      { steps: ['Dumbbell in each hand, sit on the bench and kick them up to your shoulders as you lie back.', 'Shoulder blades pinned down and together, feet flat on the floor.', 'Press up and slightly together, stopping short of clanging the bells at the top.', 'Lower until your hands are level with your chest or a touch below — further than a bar would let you go, which is the reason to use these.'] },
  incmach:      { steps: ['Set the seat so the handles line up with your upper chest, not your shoulders.', 'Back flat against the pad, feet planted.', 'Press out and slightly up, full lockout without shrugging.', 'Return under control until you feel the chest stretch, and do not let the weight stack touch down between reps.'] },
  revpec:       { steps: ['Sit facing the pec-deck pad, chest against it, handles set for a wide arc.', 'Take the handles with a neutral or thumbs-up grip, arms almost straight.', 'Open your arms out and back, leading with the elbows, until they are level with your torso.', 'Pause a beat at the back, then return slowly. If your traps are doing the work, drop the weight.'] },
  cablelatraise:{ steps: ['Set a pulley at the lowest notch and stand side-on, the cable running behind your back.', 'Take the handle in the outside hand, arm hanging across your body.', 'Lead with the elbow and raise out to the side, stopping level with your shoulder.', 'Lower all the way back across your body — the cable is still pulling down there, which is the point.'] },
  uprightrow:   { steps: ['Barbell in front of your thighs, hands wider than shoulder-width — wider than feels natural.', 'Pull the bar up your body by driving the elbows out and up.', 'Stop when your upper arms reach shoulder height. Not higher.', 'Lower under control. If the shoulders pinch, widen the grip again or go back to lateral raises.'] },
  spidercurl:   { steps: ['Set a bench to about 45° and lie chest-down on it, arms hanging straight toward the floor.', 'Dumbbells in both hands, palms forward, arms fully straight.', 'Curl up without letting the upper arms swing back — only the elbow moves.', 'Squeeze hard at the top, where this version is hardest, then lower all the way to straight.'] },
  bayesiancurl: { steps: ['Low pulley behind you, single handle taken in one hand.', 'Step forward until the cable pulls your arm back behind your torso — that is the start position.', 'Curl up keeping the upper arm where it is; it should stay behind your body for the whole set.', 'Lower slowly back into the stretch and hold it a beat before the next rep.'] },
  tbarrow:      { steps: ['Straddle the bar, or set up on the T-bar machine, with a neutral grip on the handles.', 'Hinge to roughly 45°, chest up, back flat — use the chest pad if there is one.', 'Pull to the navel, driving the elbows back past the ribs.', 'Lower to a full stretch of the lats before the next rep. The torso angle does not change all set.'] },
  pendlayrow:   { steps: ['Bar on the floor, feet hip-width, hinge until your torso is parallel to the ground.', 'Overhand grip just outside the knees, back flat, head neutral.', 'Pull explosively to the lower ribs, keeping the torso exactly where it is.', 'Lower the bar all the way back to the floor and let it settle before the next rep — every rep starts from dead.'] },
  benchmax:     { steps: ['Warm up as you would for a normal bench session, then load the test weight — the same one you used last time.', 'Set up exactly as for a working set: feet planted, blades pinned, bar over the eyes.', 'Do as many strict reps as you can. No bounce, no hips leaving the bench, full lockout each rep.', 'Log the weight and the reps. The next test uses the same weight — the reps are the score.'] },
  chinmax:      { steps: ['Warm the lats up with a light set or two of pulldowns or band pull-aparts.', 'Full dead hang, hands just outside shoulder-width.', 'One set to failure: chin clearly over the bar, full hang at the bottom of every rep.', 'Log the reps with weight 0. A half rep is not a rep — the comparison only means something if the standard holds.'] },
  abmax:        { steps: ['Hang from the bar, shoulders pulled down and away from your ears.', 'Raise your legs as high as you can hold them, knees straight or nearly so.', 'Lower under control — no drop, no swinging back into the next rep.', 'The set ends the first time you need a swing to start a rep. Log the strict reps only.'] },
};
for (const id in HOWTO) if (EXERCISES[id]) Object.assign(EXERCISES[id], HOWTO[id]);

/* =====================================================================
   STRETCH LIBRARY + MUSCLE MAP (post-session routine)
   MUSCLE_MAP: exId → muscle tags used to weight the routine toward what
   you actually trained. Tags: quads glutes hams calves adductors hipflex
   chest back shoulders core. Add a mapping when adding an exercise.
   ===================================================================== */
const MUSCLE_MAP = {
  squat:['quads','glutes'], frontsquat:['quads','glutes','core'], hacksquat:['quads','glutes'], legpress:['quads','glutes'],
  bss:['quads','glutes','adductors'], revlunge:['quads','glutes'], stepup:['quads','glutes'],
  slrdl:['hams','glutes'], bstance:['hams','glutes'], cableslrdl:['hams','glutes'],
  rdl:['hams','glutes','back'], trapbar:['hams','glutes','back'], goodmorning:['hams','back'],
  hipthrust:['glutes'], slhipthrust:['glutes'], glutebridge:['glutes'],
  calfstand:['calves'], slcalf:['calves'], lpcalf:['calves'], calfseat:['calves'], bkcalfpress:['calves'], slcalfseat:['calves'],
  cablecurl:['biceps'], ropeext:['triceps'], declinesitup:['core'], reversecrunch:['core'],
  pullover:['chest','back'], dragcurl:['biceps'], concurl:['biceps'],
  closegrip:['triceps','chest'], diamondpu:['triceps','chest'],
  gobletsquat:['quads','glutes'], sissysquat:['quads'],
  pullthrough:['glutes','hams'], backext:['glutes','hams'],
  walkinglunge:['quads','glutes'], slpress:['quads','glutes'],
  donkeycalf:['calves'], smithcalf:['calves'], seatedcalfdb:['calves'],
  copen:['adductors','core'], sideplank:['core','glutes'], adductor:['adductors'],
  boxjump:['calves','quads'], broadjump:['glutes','quads'], depthdrop:['quads','calves'],
  bench:['chest','shoulders'], dbbench:['chest','shoulders'], machpress:['chest','shoulders'],
  incline:['chest','shoulders'], incmach:['chest','shoulders'], pushup:['chest','core'],
  pullup:['back'], latpull:['back'], assistpull:['back'],
  dbrow:['back'], csrow:['back'], cablerow:['back'], sealrow:['back'],
  ohp:['shoulders'], landmine:['shoulders','core'], dbshoulder:['shoulders'],
  facepull:['shoulders','back'], revpec:['shoulders','back'], bandpull:['shoulders','back'],
  pallof:['core'], cablechop:['core'], bandpallof:['core'],
  carry:['core','back'], safarmer:['core','back'],
  abwheel:['core','hipflex'], hangraise:['core','hipflex'], cablecrunch:['core'],
  // ---- Hypertrophy phase — introduces the biceps/triceps tags ----
  dbflye:['chest'], dip:['chest','triceps'],
  bbcurl:['biceps'], hammercurl:['biceps'], inclinecurl:['biceps'],
  pushdown:['triceps'], overheadext:['triceps'], skullcrusher:['triceps'],
  // ---- Hypertrophy block (v34) ----
  latraise:['shoulders'], reardelt:['shoulders','back'], cableflye:['chest'], preachercurl:['biceps'],
  legcurl:['hams'], legext:['quads'],
  // ---- v70: the widened pools and the benchmark lifts ----
  cablelatraise:['shoulders'], uprightrow:['shoulders','back'], kickback:['triceps'],
  spidercurl:['biceps'], bayesiancurl:['biceps'],
  tbarrow:['back'], pendlayrow:['back'],
  benchmax:['chest','shoulders'], chinmax:['back'], abmax:['core','hipflex'],
};
/* "Get ready" gap before every hold: the next stretch is shown while this counts
   down, so you have time to get on the floor and into position before the hold
   timer starts. Applies to every stretch AND to each side of a per-side stretch
   (swapping legs is its own setup). Budgeting in buildStretchRoutine() and the
   "time left" readout both derive from this, so the routine estimate stays honest. */
const STRETCH_SETUP_SECS = 10;

/* Stretches: written for someone tired at the end of a session — short sentences,
   no jargon. hold = seconds (per side when perSide). */
const STRETCHES = [
  { id:'st-calf-wall', name:'Calf stretch (wall)', muscles:['calves'], perSide:true, hold:40, instr:'Hands on a wall. Step one foot back. Keep that leg straight, heel on the floor. Lean in until the calf pulls.' },
  { id:'st-soleus', name:'Bent-knee calf stretch', muscles:['calves'], perSide:true, hold:30, instr:'Same wall position, back foot a bit closer. Now bend the back knee, heel down. You\'ll feel it lower, near the Achilles.' },
  { id:'st-hipflex', name:'Kneeling hip flexor stretch', muscles:['hipflex'], perSide:true, hold:40, instr:'Kneel on one knee, other foot in front. Tuck your tailbone under, then shift your hips forward a little. Feel the front of the hip on the kneeling side.' },
  { id:'st-fig4', name:'Figure-4 glute stretch', muscles:['glutes'], family:'glute-fig4', perSide:true, hold:40, instr:'Lie on your back. Cross one ankle over the other knee. Reach through and pull the bottom thigh toward your chest.' },
  { id:'st-pigeon-seat', name:'Seated glute stretch', muscles:['glutes'], family:'glute-fig4', perSide:true, hold:35, instr:'Sit on a bench or chair. Ankle over the opposite knee. Sit tall, then lean forward slowly until the outside of the hip pulls.' },
  { id:'st-ham-lying', name:'Lying hamstring stretch', muscles:['hams'], perSide:true, hold:40, instr:'Lie on your back. Lift one leg, hands behind the thigh. Keep the knee nearly straight and pull gently toward you.' },
  { id:'st-quad', name:'Standing quad stretch', muscles:['quads'], family:'quad-heel', perSide:true, hold:35, instr:'Stand tall, hold something if you need to. Grab your ankle behind you. Knees together, tailbone tucked. Feel the front of the thigh.' },
  { id:'st-butterfly', name:'Butterfly stretch', muscles:['adductors'], perSide:false, hold:40, instr:'Sit down, soles of your feet together. Let your knees fall toward the floor. Lean forward slowly with a long back.' },
  { id:'st-childpose', name:'Child\'s pose', muscles:['back','shoulders'], perSide:false, hold:45, instr:'Kneel, knees wide, sit back toward your heels. Walk your hands forward and let your chest sink. Breathe slow into your back.' },
  { id:'st-twist', name:'Lying spinal twist', muscles:['back','core'], perSide:true, hold:35, instr:'Lie on your back. Bring one knee across your body toward the floor. Arms wide, look the other way. Let gravity do it.' },
  { id:'st-doorway', name:'Doorway chest stretch', muscles:['chest'], perSide:true, hold:30, instr:'Forearm on a door frame, elbow at shoulder height. Step through gently until the chest opens. Don\'t force it.' },
  { id:'st-crossbody', name:'Cross-body shoulder stretch', muscles:['shoulders'], perSide:true, hold:30, instr:'Bring one arm across your chest. Use the other arm to hug it in. Keep the shoulder down away from your ear.' },
  { id:'st-latreach', name:'Overhead side reach', muscles:['back','shoulders'], perSide:true, hold:30, instr:'Stand, one arm overhead. Lean sideways away from that arm. One long line from hip to fingertips.' },
  { id:'st-knees-chest', name:'Knees to chest', muscles:['back','glutes'], perSide:false, hold:35, instr:'Lie on your back. Hug both knees in. Rock gently side to side if that feels good.' },
  { id:'st-cobra', name:'Cobra stretch', muscles:['core','hipflex'], perSide:false, hold:35, instr:'Lie face down, hands under your shoulders. Push your chest up, hips stay on the floor. Stop where it feels good.' },
  { id:'st-downdog-calf', name:'Down-dog calf pedal', muscles:['calves','hams'], perSide:false, hold:40, instr:'Hands and feet on the floor, hips high like a triangle. Slowly pedal your heels toward the floor, one at a time.' },
  /* Added because an upper-body day could previously only ever find ONE chest
     stretch (and one quad, one adductor) — the library was too thin to fill a
     routine from what an upper session actually trains. These sit at the end so
     the long-standing primaries above stay the first pick for each muscle. */
  { id:'st-chest-floor', name:'Floor chest opener', muscles:['chest','shoulders'], perSide:true, hold:35, instr:'Lie face down. Stretch one arm straight out to the side. Roll gently onto that shoulder until the chest opens.' },
  { id:'st-chest-clasp', name:'Hands-behind-back stretch', muscles:['chest','shoulders'], perSide:false, hold:30, instr:'Stand tall. Clasp your hands behind your back. Straighten your arms and lift them a little. Chest forward, shoulders down.' },
  { id:'st-openbook', name:'Open-book twist', muscles:['back','chest'], perSide:true, hold:35, instr:'Lie on your side, knees bent, arms together in front. Open the top arm across your body like a book. Follow your hand with your eyes.' },
  { id:'st-couch', name:'Couch stretch', muscles:['quads','hipflex'], perSide:true, hold:40, instr:'Kneel with your back foot up on a bench or couch. Tuck your tailbone under and stand the front leg tall. Strong one — ease into it.' },
  { id:'st-quad-side', name:'Side-lying quad stretch', muscles:['quads'], family:'quad-heel', perSide:true, hold:35, instr:'Lie on your side. Grab the top ankle and draw your heel toward your backside. Knees stacked, hips pushed forward.' },
  { id:'st-sidelunge', name:'Side lunge groin stretch', muscles:['adductors'], perSide:true, hold:35, instr:'Stand wide. Bend one knee and sink your weight onto it, the other leg straight. Feel the inside of the straight leg.' },
  { id:'st-ham-seated', name:'Seated forward fold', muscles:['hams','back'], perSide:false, hold:40, instr:'Sit with your legs out in front. Hinge from the hips and reach toward your feet. Long back, soft knees if you need them.' },
  /* Added for the hypertrophy phase — biceps/triceps had no stretch anywhere in
     the library, so an arm-heavy session could never get one. */
  { id:'st-bicep-wall', name:'Bicep wall stretch', muscles:['biceps'], family:'bicep-brace', perSide:true, hold:30, instr:'Stand side-on to a wall. Place your palm flat against it behind you, arm straight, thumb pointing down. Turn your body slowly away from the wall.' },
  { id:'st-bicep-doorway', name:'Doorway bicep stretch', muscles:['biceps'], family:'bicep-brace', perSide:true, hold:30, instr:'Stand in a doorway. Place one straight arm along the frame behind you, roughly shoulder height. Lean your body forward and away from that arm.' },
  { id:'st-tricep-overhead', name:'Overhead triceps stretch', muscles:['triceps'], family:'tricep-overhead', perSide:true, hold:30, instr:'Reach one arm overhead, then bend the elbow so your hand drops behind your head. Use the other hand to gently press the elbow back and down.' },
  { id:'st-tricep-doorway', name:'Doorway triceps stretch', muscles:['triceps'], family:'tricep-overhead', perSide:true, hold:30, instr:'Bend one elbow overhead, hand dropping behind your head. Gently press that elbow into a wall or door frame for a deeper stretch than your hand alone gives.' },
];

/* =====================================================================
   STRETCH ROUTINE BUILDER
   =====================================================================
   Runner essentials (calves, hip flexors, glutes, hamstrings) used to be placed
   FIRST unconditionally, ahead of anything the session actually trained. On an
   upper-body day they ate the whole time budget before chest/back/shoulders were
   even considered — a 5-minute routine after Upper A contained zero stretches for
   anything that had been worked.

   The fix is priority and proportion, not deletion. The essentials still belong in
   every routine: this is a running app, and those four take their load from RUNNING
   as much as from lifting, so they need attention on an upper day too. But they are
   a TAIL, not the head, and they are capped at a share of the budget:

     1. what you just trained, hardest-worked muscle first  (>= TRAINED_SHARE of time)
     2. runner essentials you did NOT train — a shorter maintenance dose, capped
     3. leftover time — a second stretch for the muscles you worked hardest

   Callers can also pass synthetic loads for a recent long run (see
   buildStretchRoutine in app.js), which is how "day after a long run" gets its
   calves and hamstrings back to the front on an upper day — as trained muscles,
   through rule 1, rather than as a special case. */
/* The four a runner's legs take load from whether or not the gym session
   touched them. They are NOT a reserved share of every routine any more — see
   stretchRoutine() — they are the fallback when nothing was trained at all. */
const STRETCH_ESSENTIALS = ['calves', 'hipflex', 'glutes', 'hams'];
const TRAINED_SHARE = 0.65;   // kept for the bare-day cap; see stretchRoutine()
/* Two stretches are "the same stretch" when they brace the same joint the same
   way and differ only in what you lean on. The builder will not put two members
   of a family in one routine: a doorway bicep stretch after a wall bicep stretch
   is the same movement twice, and it reads as the app repeating itself even
   though the ids differ. Anything without a family is unique by definition. */
function sameFamily(a, b) { return !!a.family && a.family === b.family; }

/* Wall-clock cost of one stretch: every hold is preceded by a STRETCH_SETUP_SECS
   "get ready" gap, and a per-side stretch pays for both a setup and a hold twice. */
function stretchDur(st, hold) {
  const h = hold != null ? hold : st.hold;
  /* Prep items carry their own, shorter setup gap (see PREP_SETUP_SECS): ten
     seconds to get down into a floor stretch is right, ten seconds before leg
     swings is dead air. Anything without an explicit setup keeps the original. */
  const setup = st.setup != null ? st.setup : STRETCH_SETUP_SECS;
  return (setup + h) * (st.perSide ? 2 : 1);
}

/* loads: { muscle: setsCompleted }. opts: { soreBias }.
   Pure — no app state — so tools/test-stretch.js can drive it directly. */
function stretchRoutine(loads, mins, opts) {
  opts = opts || {};
  loads = loads || {};
  const budget = mins * 60;
  const trained = Object.keys(loads).filter(m => loads[m] > 0).sort((a, b) => loads[b] - loads[a]);
  // Nothing logged (mobility/rest day): fall back to the essentials as the routine,
  // uncapped — otherwise there would be nothing to do at all.
  const bare = !trained.length;
  const tail = STRETCH_ESSENTIALS.filter(m => !loads[m]);
  const tailCap = bare ? budget : budget * (1 - TRAINED_SHARE);

  const used = new Set(); const list = []; let total = 0; let tailTime = 0;
  /* Skips anything already used AND anything from a family already represented
     — see sameFamily(). Falling through to the next candidate rather than
     returning nothing means a second biceps slot picks a genuinely different
     stretch if one exists, and simply goes unfilled if one does not. */
  const nextFor = m => STRETCHES.find(x => x.muscles.includes(m) && !used.has(x.id)
    && !list.some(done => sameFamily(done, x)));
  const take = (st, hold, isTail) => {
    const d = stretchDur(st, hold);
    if (total + d > budget + 20) return false;
    if (isTail && tailTime + d > tailCap + 20) return false;
    used.add(st.id); list.push({ ...st, hold }); total += d;
    if (isTail) tailTime += d;
    return true;
  };

  // 1. what you actually trained, hardest-worked first — longer holds where the
  //    volume was heavy (6+ sets through a muscle)
  for (const m of trained) {
    const st = nextFor(m); if (!st) continue;
    take(st, loads[m] >= 6 ? Math.max(st.hold, 40) : st.hold, false);
  }
  // 2. a second stretch for the muscles that took the most work — this used to
  //    run third, behind the essentials.
  for (const m of trained) {
    const st = nextFor(m); if (!st) continue;
    take(st, st.hold, false);
  }
  // 3. a third pass, still on what you trained, before anything else is considered
  for (const m of trained) {
    const st = nextFor(m); if (!st) continue;
    take(st, st.hold, false);
  }
  /* 4. THE ESSENTIALS — only on a day that trained nothing at all.
     They used to sit at step 2 with a reserved 35% of every routine, on every
     day, whatever you had done: a pull session spent two of its seven stretches
     on calves and hip flexors. The comment justifying it said "this is a running
     app", and that stopped being true at v68 — no race on the calendar, two easy
     runs a week, thirty weeks of hypertrophy.

     They are not deleted, because legs that run still need looking at. They
     arrive the honest way now: buildStretchRoutine() in app.js feeds any run
     from the last two days in as LOAD, so the day after a run the calves,
     hamstrings and hips ARE trained muscles and get picked at step 1, ranked
     against everything else by how much work they took. What is left here is the
     rest day / mobility case, where nothing was trained and the alternative is
     an empty routine.

     The cost, stated plainly: on an upper day with no recent run the calves get
     nothing, and over a week of those they would drift. The two easy runs are
     what stop that, and if the running stops this is the line to revisit. */
  if (bare) {
    for (const m of tail) {
      const st = nextFor(m); if (!st) continue;
      take(st, opts.soreBias ? Math.max(st.hold, 45) : Math.min(st.hold, 30), true);
    }
  }
  return { list, total };
}

/* =====================================================================
   ON-DEMAND, AREA-TARGETED STRETCHING — no workout required
   =====================================================================
   For "I'm sore/tight right now," not for what a session just trained.
   Deliberately NOT stretchRoutine(): that builder always gives
   STRETCH_ESSENTIALS a guaranteed slot (right for a runner's post-session
   routine, meaningless when someone picked "shoulders" because that's what's
   bothering them) and dedupes to one stretch per muscle per call, which
   fights the actual goal here — depth on a couple of areas, not breadth
   across a whole session.

   Framing matters as much as the selection: this is range-of-motion and
   comfort work, not a diagnosis or treatment for pain. [S1][S2] The UI layer
   (app.js) is responsible for saying that plainly and persistently — this
   file only owns picking stretches and timing them honestly.

   [S1] Herbert RD, Gabriel M. "Effects of stretching before and after
        exercising on muscle soreness and risk of injury." BMJ 2002 —
        static stretching does not meaningfully reduce soreness.
   [S2] Hayden JA, Ellis J, Ogilvie R, Malmivaara A, van Tulder MW. "Exercise
        therapy for chronic low back pain." Cochrane Database Syst Rev —
        exercise therapy, not passive stretching alone, is the evidence-backed
        approach to actual back pain; this feature is deliberately NOT that.
   [S3] Thomas E, Bianco A, Paoli A, Palma A. "The Relation Between Stretching
        Typology and Stretching Duration: The Effects on Range of Motion."
        Int J Sports Med 2018 — roughly 60s total time-under-stretch per
        muscle per session captures most of the ROM benefit; more is
        diminishing returns, not "more thorough." Drives AREA_TARGET_SECS. */
const AREA_TARGET_SECS = 60;

/* Body-area picker → the existing STRETCHES muscle vocabulary. 'back' alone
   has to stand in for both neck/upper-back and lower-back complaints — there
   is no finer tag in the library — so Neck & Lower Back share it deliberately
   rather than inventing a distinction the content can't back up. */
const STRETCH_AREAS = [
  { id: 'neck',     label: 'Neck & upper back',   muscles: ['back', 'shoulders'] },
  { id: 'shoulder', label: 'Shoulders & chest',   muscles: ['shoulders', 'chest'] },
  { id: 'lowback',  label: 'Lower back',          muscles: ['back', 'core'] },
  { id: 'hip',      label: 'Hip & glutes',        muscles: ['glutes', 'hipflex', 'adductors'] },
  { id: 'thigh',    label: 'Front of hip/thigh',  muscles: ['quads', 'hipflex'] },
  { id: 'hams',     label: 'Hamstrings',          muscles: ['hams'] },
  { id: 'calf',     label: 'Calves & Achilles',   muscles: ['calves'] },
  { id: 'arms',     label: 'Arms',                muscles: ['biceps', 'triceps'] },
];

/* muscleTags: array of muscle strings (already resolved from the areas the
   user picked — dedupe before calling if multiple areas were selected).
   Pure — no app state — so tools/test-stretch.js can drive it directly.

   Two passes: first one rep of every matching stretch (best-matching —
   most overlapping tags — first), then, budget allowing, repeat reps of
   the best match for any muscle still short of AREA_TARGET_SECS. A stretch
   can legally appear more than once in the returned list — startRoutine()/
   vStretch() just play whatever's there, no dedup of their own. */
function areaStretchRoutine(muscleTags, mins) {
  const budget = mins * 60;
  const tagSet = new Set(muscleTags);
  const candidates = STRETCHES.filter(st => st.muscles.some(m => tagSet.has(m)));
  const ranked = candidates
    .map((st, i) => ({ st, score: st.muscles.filter(m => tagSet.has(m)).length, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(x => x.st);

  const list = []; let total = 0;
  const exposure = {}; for (const m of muscleTags) exposure[m] = 0;
  const add = st => {
    const d = stretchDur(st);
    if (total + d > budget + 20) return false;
    list.push({ ...st }); total += d;
    const gain = st.hold * (st.perSide ? 2 : 1);
    for (const m of st.muscles) if (m in exposure) exposure[m] += gain;
    return true;
  };

  /* pass 1: one rep of everything relevant, best match first — skipping a
     near-twin of anything already in (see sameFamily). Pass 2 below still
     repeats a stretch deliberately, which is a different thing: the same hold
     again to reach a dose, not a second movement that feels like the first. */
  for (const st of ranked) { if (!list.some(done => sameFamily(done, st))) add(st); }
  // pass 2: top up any muscle still short of the evidence-based target [S3],
  // repeating its best-matching stretch until it clears the target or the
  // budget runs out
  for (const m of muscleTags) {
    const best = ranked.find(st => st.muscles.includes(m));
    if (!best) continue;
    while (exposure[m] < AREA_TARGET_SECS) { if (!add(best)) return { list, total }; }
  }
  return { list, total };
}

/* soreLog: [{date, areas:[STRETCH_AREAS ids]}], appended once per picked
   session in app.js. This does not diagnose anything — it just notices when
   the same area keeps coming back, which is exactly the kind of pattern
   worth an actual assessment rather than more stretching. Pure — no app
   state — so tools/test-stretch.js can drive it directly.
   Returns [{areaId, count}] for areas picked >= threshold times within the
   trailing `days`-day window, most-picked first. */
function sorePattern(soreLog, todayISO, days, threshold) {
  const cutoff = dadd(todayISO, -(days || 30));
  const counts = {};
  for (const entry of (soreLog || [])) {
    if (!entry || entry.date < cutoff) continue;
    for (const a of (entry.areas || [])) counts[a] = (counts[a] || 0) + 1;
  }
  return Object.entries(counts)
    .filter(([, c]) => c >= (threshold || 3))
    .map(([areaId, count]) => ({ areaId, count }))
    .sort((a, b) => b.count - a.count);
}

/* Pure judgment call on whether a recent-vs-prior set count for a muscle
   group counts as a "notable" increase — correlational context to sit
   alongside a sorePattern() hit, never framed as a cause. Deliberately
   conservative: a floor on the absolute set count (6) so a 2-vs-1 blip never
   qualifies, and a 30% jump on top of that for the case where there IS a
   real prior baseline. Returns a plain "X → Y sets" fragment, or null if the
   shift isn't worth mentioning. app.js supplies the actual set counts (it
   owns ST.sessions) — this file only owns the threshold judgment. */
function volumeShiftNote(recentSets, priorSets) {
  if (recentSets < 6) return null;
  if (priorSets === 0) return `0 → ${recentSets} sets`;
  if (recentSets / priorSets >= 1.3) return `${priorSets} → ${recentSets} sets`;
  return null;
}

/* =====================================================================
   MOVEMENT PREP — the routine that runs BEFORE a session
   =====================================================================
   Evidence base, cited the same way as the progression engine below, so a
   future change can be checked against the literature rather than vibes.

   [1] Behm DG, Chaouachi A. "A review of the acute effects of static and dynamic
       stretching on performance." Eur J Appl Physiol 2011;111(11):2633-51.
   [2] Simic L, Sarabon N, Markovic G. "Does pre-exercise static stretching
       inhibit maximal muscular performance? A meta-analysis." Scand J Med Sci
       Sports 2013;23(2):131-48.
   [3] Behm DG, Blazevich AJ, Kay AD, McHugh M. "Acute effects of muscle
       stretching on physical performance, range of motion, and injury incidence
       in healthy active individuals." Appl Physiol Nutr Metab 2016;41(1):1-11.
   [4] Jeffreys I. "Warm-up revisited — the RAMP method." UKSCA 2006.

   Two rules follow, and the whole library is built around them.

   NOTHING IS HELD. [1][2][3] Static holds at or beyond ~60s per muscle
   measurably cut force and power output; below ~30s the effect is trivial but
   there is still nothing to gain. So every item here is a movement, not a hold,
   and STRETCHES above — the post-session library — must never be used to build
   a prep routine. tools/test-warmup.js asserts exactly that, because reaching
   for the ready-made muscle-tagged stretch library is the obvious shortcut and
   the wrong call.

   MOBILISE, THEN ACTIVATE. [4] RAMP is Raise, Activate, Mobilise, Potentiate.
   Two of those four are deliberately absent here because they are already
   covered elsewhere:
     - Potentiate, for lifts, is the barbell ramp in warmupPlan().
     - Raise, for runs, is the first easy kilometre of the run itself. This app
       does NOT prescribe a warm-up jog, strides or running drills before a run —
       a deliberate product decision, not an oversight. Nothing in PREPS involves
       going anywhere.
   What is left is the part nothing else covers: take the joints the session will
   use through their range, then switch on the muscles that will do the work.
   Run continuously with short setup gaps, a six-minute circuit of this raises
   muscle temperature on its own.
   ===================================================================== */

/* Prep items are movements, so the "get ready" gap is half the stretch one —
   you are already standing up. stretchDur() honours the per-item override. */
const PREP_SETUP_SECS = 5;

/* work = seconds of movement (per side when perSide). The rep target lives in
   the instruction rather than in a counter: every time estimate in this app
   derives from durations, and a rep-counted item would make the "~N min"
   buttons and the "time left" readout lie. tier orders the routine — every
   mobilise item runs before any activate item. */
const PREPS = [
  // ---- mobilise ----
  { id:'wu-ankle-rock',  name:'Ankle rocks',            muscles:['calves'],              tier:'mobilise', perSide:true,  work:30, instr:'Stand facing a wall, one foot forward. Drive that knee forward over your toes and back. Heel stays down. About 15 rocks.' },
  { id:'wu-legswing-fb', name:'Leg swings, front to back', muscles:['hipflex','hams'],   tier:'mobilise', perSide:true,  work:30, instr:'Hold a wall. Swing one leg forward and back, relaxed and loose. Let the range build. About 15 swings.' },
  { id:'wu-legswing-lr', name:'Leg swings, side to side', muscles:['adductors','glutes'],tier:'mobilise', perSide:true,  work:30, instr:'Face the wall, hands on it. Swing one leg across your body and out. Keep your hips facing forward. About 15 swings.' },
  { id:'wu-9090',        name:'90-90 hip switches',     muscles:['hipflex','glutes'],    tier:'mobilise', perSide:false, work:40, instr:'Sit with both knees bent, one leg in front, one to the side. Rotate your knees over to the other side. Slow, controlled, back and forth.' },
  { id:'wu-worldgreat',  name:'Deep lunge with a turn',  muscles:['hipflex','hams','back'], tier:'mobilise', perSide:true, work:35, instr:'Step into a long lunge, both hands inside the front foot. Reach the inside arm up and follow it with your eyes. Step back, repeat.' },
  { id:'wu-catcow',      name:'Cat-cow',                muscles:['back','core'],         tier:'mobilise', perSide:false, work:30, instr:'On hands and knees. Round your back up, then let it sag and lift your chest. Move with your breathing.' },
  { id:'wu-tspine',      name:'Open-book rotations',    muscles:['back','chest'],        tier:'mobilise', perSide:true,  work:30, instr:'On your side, knees bent, arms out in front. Sweep the top arm across and open your chest to the ceiling. Back and forth.' },
  { id:'wu-armcircle',   name:'Arm circles',            muscles:['shoulders'],           tier:'mobilise', perSide:false, work:30, instr:'Big slow circles forward, then backward. Let them get bigger as the shoulders free up.' },
  { id:'wu-wallslide',   name:'Wall slides',            muscles:['shoulders','chest'],   tier:'mobilise', perSide:false, work:30, instr:'Back to a wall, arms in a goalpost shape touching it. Slide them up overhead and back down. Keep contact if you can.' },
  { id:'wu-squat-deep',  name:'Bodyweight squats',      muscles:['quads','glutes'],      tier:'mobilise', perSide:false, work:35, instr:'Feet about shoulder width. Squat as deep as you comfortably go, stand tall. Slow down, no bouncing.' },
  { id:'wu-revlunge-dyn',name:'Reverse lunges',         muscles:['quads','hipflex'],     tier:'mobilise', perSide:true,  work:30, instr:'Step back into a lunge, back knee toward the floor, then drive up. Tall chest. About 8 each side.' },
  { id:'wu-inchworm',    name:'Inchworm walkouts',      muscles:['hams','core','shoulders'], tier:'mobilise', perSide:false, work:35, instr:'Bend and put your hands down. Walk them out to a plank, hold a beat, walk them back and stand up.' },
  { id:'wu-cossack',     name:'Side lunges',            muscles:['adductors','quads'],   tier:'mobilise', perSide:true,  work:30, instr:'Stand wide. Sink your weight onto one bent leg, the other stays straight. Push across to the other side.' },
  { id:'wu-elbowswing',  name:'Elbow swings',           muscles:['biceps','triceps'],    tier:'mobilise', perSide:true,  work:30, instr:'Stand tall, arm relaxed at your side. Swing your forearm up toward your shoulder and back down, loose and rhythmic. About 15 each side.' },

  // ---- activate ----
  { id:'wu-glutebridge', name:'Glute bridges',          muscles:['glutes'],              tier:'activate', perSide:false, work:30, instr:'On your back, knees bent. Drive your hips up, squeeze hard at the top for a beat, lower. About 15.' },
  { id:'wu-monster',     name:'Lateral band walks',     muscles:['glutes','adductors'],  tier:'activate', perSide:false, work:35, instr:'Band round your shins or knees, small squat. Step sideways one way, then back. No band? Just step wide and slow.' },
  { id:'wu-calfraise',   name:'Calf raises',            muscles:['calves'],              tier:'activate', perSide:false, work:30, instr:'Stand tall, rise onto your toes, lower slow. Straight knees. About 15.' },
  { id:'wu-soleus',      name:'Bent-knee calf raises',  muscles:['calves'],              tier:'activate', perSide:false, work:30, instr:'Same again but with your knees slightly bent the whole time. This one wakes up the deep calf muscle underneath.' },
  { id:'wu-kneedrive',   name:'Standing knee drives',   muscles:['hipflex','core'],      tier:'activate', perSide:true,  work:30, instr:'Stand tall, hold something if you need to. Drive one knee up to hip height and lower it under control. About 12 each side.' },
  { id:'wu-deadbug',     name:'Dead bugs',              muscles:['core'],                tier:'activate', perSide:false, work:40, instr:'On your back, arms up, knees over hips. Lower one arm and the opposite leg, then swap. Lower back stays flat.' },
  { id:'wu-birddog',     name:'Bird dogs',              muscles:['core','back','glutes'],tier:'activate', perSide:true,  work:30, instr:'On hands and knees. Reach one arm forward and the opposite leg back. Hips level, no twisting. Swap slowly.' },
  { id:'wu-slbalance',   name:'Single-leg reaches',     muscles:['glutes','calves'],     tier:'activate', perSide:true,  work:30, instr:'Stand on one leg. Reach the other foot forward, out, then behind you, tapping lightly. Stay tall.' },
  { id:'wu-bandpull',    name:'Band pull-aparts',       muscles:['shoulders','back'],    tier:'activate', perSide:false, work:30, instr:'Band at chest height, arms straight. Pull it apart to your chest, control it back. No band? Squeeze your shoulder blades together instead.' },
  { id:'wu-scappush',    name:'Scap push-ups',          muscles:['chest','shoulders'],   tier:'activate', perSide:false, work:30, instr:'In a plank or against a wall, arms straight. Let your chest sink between your shoulder blades, then push it away. Elbows stay locked.' },
  { id:'wu-planktap',    name:'Plank shoulder taps',    muscles:['core','shoulders'],    tier:'activate', perSide:false, work:30, instr:'High plank, feet wide. Tap one hand to the opposite shoulder, then swap. Stop your hips rocking.' },
  { id:'wu-hamcurl-sl',  name:'Standing hamstring curls', muscles:['hams'],              tier:'activate', perSide:true,  work:30, instr:'Stand tall, hold something. Curl one heel up toward your backside and lower it slow. About 12 each side.' },
  /* Added for the hypertrophy phase — biceps/triceps had no warm-up item either. */
  { id:'wu-armpump',     name:'Light arm pumps',          muscles:['biceps'],              tier:'activate', perSide:false, work:30, instr:'Empty bar or light dumbbells, easy curls — nowhere near working weight. About 12, just getting blood into the muscle.' },
  { id:'wu-benchdip',    name:'Bench dips',               muscles:['triceps'],             tier:'activate', perSide:false, work:30, instr:'Hands on a bench behind you, feet out in front. Bend your elbows and lower a little, then press back up. About 12, easy range.' },
];

/* =====================================================================
   PREP INSIGHTS — "why am I doing this before I train?"
   Every PREPS entry MUST have one: { why, deep }. Same contract and same voice
   as INSIGHTS above, with one deliberate difference — a warm-up movement's job
   is to PREPARE, not to build. These say what it buys you in the next hour, not
   what it adapts over a block. Claiming otherwise would be the easy lie here.
   tools/test-warmup.js fails the build if an entry is missing.
   ===================================================================== */
const PREP_INSIGHTS = {
  'wu-ankle-rock': { why: 'Your ankle needs to bend about ten degrees past vertical for a normal stride. Thirty seconds there first means your foot isn\'t hunting for that range on the first kilometre.', deep: 'Dorsiflexion — the shin travelling forward over a planted foot — is the most commonly limiting joint range in both running and squatting. When it is short the body finds the range elsewhere: the foot rolls in, the knee drifts, the heel lifts early. Rocking into the range under bodyweight restores what is available today without the force loss a long static hold would cost you.' },
  'wu-legswing-fb': { why: 'Takes your hip through the exact arc it is about to repeat several thousand times, before any of those reps happen at speed.', deep: 'Running is hip flexion and extension repeated quickly, and the hamstring\'s most vulnerable moment is late swing — lengthened, decelerating the shin. Swinging the leg freely rehearses that arc at low speed and low force, raising tissue temperature while the range builds progressively. Relaxed and rhythmic beats forced: you are opening a door, not kicking it down.' },
  'wu-legswing-lr': { why: 'Running is almost entirely forward and back, which is exactly why the sideways range quietly disappears. This keeps it.', deep: 'The adductors and lateral hip stabilise the pelvis every time you land on one leg, but they rarely get taken through their full side-to-side range in a week made of running and lifting. Swinging across the body and out restores that range cheaply and warms the groin musculature — a common place to pick up a niggle on cambered roads.' },
  'wu-9090': { why: 'Rotation is the hip range you lose first and miss most. This finds today\'s honest amount before you ask the joint to work.', deep: 'The hip is a ball joint with rotation available both ways, and both sitting and running narrow it. Switching between 90-90 positions moves the joint through internal and external rotation under no load at all. Restricted hip rotation tends to get borrowed from the lower back, so this is spine maintenance as much as hip work.' },
  'wu-worldgreat': { why: 'One movement that opens the hip, the hamstring and the upper back — the three places a session is most likely to find you stiff.', deep: 'The deep lunge loads the front hip while the back leg\'s hip flexor is taken into length, and the reach adds thoracic rotation. Doing them together is time-efficient and closer to how the body actually moves than isolating each. For a runner it hits the specific combination that long hours of sitting most reliably takes away.' },
  'wu-catcow': { why: 'Wakes the spine up segment by segment so your trunk can do its real job — staying quiet while your legs move.', deep: 'Running asks the trunk to resist movement rather than produce it, but a spine that has not moved all morning stiffens into a single block. Flexing and extending through full range, slowly and with the breath, restores segmental motion and raises temperature around the spinal muscles. It costs almost nothing and makes everything after it feel less rigid.' },
  'wu-tspine': { why: 'Your upper back rotates with every arm swing. If it will not, your lower back does it instead — and it is not built for that.', deep: 'The thoracic spine is designed for rotation; the lumbar spine mostly is not. When the upper back stiffens, rotational demand migrates down to a region that resists it, which is a well-trodden route to low-back irritation in runners and lifters alike. Open-books restore that rotation on the floor, where the pelvis cannot cheat the movement.' },
  'wu-armcircle': { why: 'Thirty seconds of blood flow through the shoulder before you ask it to press or pull anything.', deep: 'The shoulder has the largest range of any joint and the least bony stability, so it leans on soft tissue that works better warm. Big slow circles raise temperature through the cuff and deltoid without loading them — which is the whole point of a raise-and-mobilise item: prepare the tissue, spend nothing.' },
  'wu-wallslide': { why: 'Teaches the shoulder blade to travel properly before you ask it to do that under a loaded barbell.', deep: 'Pressing overhead requires the shoulder blade to rotate upward as the arm rises; when it does not, the space the tendons pass through narrows. Wall slides rehearse that upward rotation against a surface that gives instant feedback about whether you are arching your back to fake the range rather than finding it at the shoulder.' },
  'wu-squat-deep': { why: 'The cheapest way to warm the whole leg — knees, hips and ankles moving together under nothing but your own weight.', deep: 'A bodyweight squat takes every major lower-body joint through a large range at once, which raises muscle temperature faster than isolated drills do. For a lifter it doubles as a rehearsal of the pattern about to be loaded; for a runner it is an honest check on what the knees and ankles are offering today, before you go and repeat a much smaller range for an hour.' },
  'wu-revlunge-dyn': { why: 'Splits your stance the way running does — one leg at a time — and opens the hip flexor of the leg behind you.', deep: 'Every stride is a split stance, yet most warm-ups stay square. Stepping back loads the front leg\'s quad and glute while lengthening the rear hip flexor through movement rather than a held stretch. The reverse direction keeps the shin more vertical than a forward lunge, which is kinder to the knee while the legs are still cold.' },
  'wu-inchworm': { why: 'Walks you through hamstring length, a plank and a shoulder position in one movement — a whole-body wake-up in half a minute.', deep: 'The walkout lengthens the hamstrings dynamically on the way out, asks the trunk to hold a plank at the far end, then reverses it. Because it is continuous rather than held, it raises temperature while restoring range — the distinction that matters before a session rather than after one. It is also a fair self-test: wherever the walkout feels worst today is what needs your attention.' },
  'wu-cossack': { why: 'Loads the inside of your thigh through range — the direction running never trains and cambered roads keep demanding.', deep: 'Side lunges take the adductors into length while the opposite quad and glute work, covering the frontal plane that a running-and-lifting week almost entirely ignores. Groin strains tend to happen at the end of available range under load, so visiting that range deliberately, unloaded and warm, is sensible before a session rather than after it.' },
  'wu-elbowswing': { why: 'Takes the elbow through its full range before you load either side of it — flexion and extension, biceps and triceps in one movement.', deep: 'A swinging, unloaded rep through full elbow flexion and extension raises temperature and rehearses the range both an arm curl and an arm extension are about to use, without spending anything on either muscle before the working sets do.' },
  'wu-glutebridge': { why: 'Gets the glutes firing before you train, so they lead hip extension instead of leaving your hamstrings to cover for them.', deep: 'Hip extension can be produced by the glutes or, less efficiently, largely by the hamstrings. After hours of sitting the glutes are often slow to switch on and the hamstrings — already the tissue most at risk in a runner — take a bigger share than they should. A short set of bridges with a genuine squeeze at the top raises glute activation before the work starts. This is the "activate" half of a warm-up doing its job.' },
  'wu-monster': { why: 'Switches on the side-hip muscles that stop your knee collapsing inward every time you land.', deep: 'Glute medius controls the pelvis in single-leg stance. When it is underactive the pelvis drops and the knee tracks inward on landing — a pattern associated with knee and ITB irritation in runners. Stepping sideways against resistance targets it directly and takes under a minute. No band is needed to get most of the benefit; slow, deliberate, wide steps will do.' },
  'wu-calfraise': { why: 'Your calves absorb several times bodyweight on every stride. Fifteen easy reps first is a small courtesy.', deep: 'The gastrocnemius crosses the knee and powers toe-off. Loading it gently through full range beforehand raises tissue temperature and rehearses the exact contraction it is about to repeat thousands of times. Calf and Achilles complaints are among the most common running injuries, and the tissue measurably tolerates load better warm than cold.' },
  'wu-soleus': { why: 'The deep calf muscle carries the highest force of any muscle when you run — and bending the knee is the only way a warm-up reaches it.', deep: 'With the knee bent the gastrocnemius goes slack and the soleus does the lifting. Modelling studies put peak soleus force during running above any other muscle in the body, and it is a frequent hidden source of shin and Achilles trouble. Every straight-legged movement lets it hide, so thirty seconds of bent-knee raises is the only reliable way to include it.' },
  'wu-kneedrive': { why: 'Rehearses the hip flexor drive that picks your knee up on every stride, without going anywhere to do it.', deep: 'The hip flexors do the swing-phase work of bringing the leg through, and they fatigue late in a long run. Driving the knee to hip height under control activates them through the range they are about to use, while the standing leg gets a moment of single-leg balance for free. The controlled lowering matters as much as the drive up.' },
  'wu-deadbug': { why: 'Trains your trunk to stay still while your arms and legs move — which is exactly its job when you run.', deep: 'The trunk\'s role in running is anti-movement: resisting the rotation and extension that swinging limbs would otherwise impose. Dead bugs isolate that demand precisely, moving opposite limbs while the lower back stays flat against the floor. If the back lifts, the trunk has stopped doing its job — which makes this an honest test as well as a warm-up.' },
  'wu-birddog': { why: 'The floor version of what your trunk does mid-stride: one arm forward, opposite leg back, hips refusing to twist.', deep: 'Bird dogs load the posterior trunk and glutes while demanding rotational stability through the pelvis — the same diagonal pattern walking and running use. Keeping the hips level is the entire exercise; the reach is just the challenge that makes it hard. Slow and level beats far and fast every time.' },
  'wu-slbalance': { why: 'Running is a series of one-legged landings. This reminds your ankle and hip of that before the first of them.', deep: 'Standing on one leg while reaching in different directions asks the foot, ankle and lateral hip to co-ordinate exactly as they do at mid-stance. It wakes the small stabilisers a warm-up otherwise skips, and it quietly surfaces asymmetry: the side that wobbles more is usually the side that has been compensating.' },
  'wu-bandpull': { why: 'Undoes the rounded-forward shoulder position before you load it — which matters more than it sounds.', deep: 'Pull-aparts activate the rear shoulder and the muscles that draw the shoulder blades together, the group a day at a desk leaves long and quiet. Doing them first puts the shoulder blade in a better position for whatever press follows. High reps, light resistance, no strain: this is a switch being flicked, not a set being trained.' },
  'wu-scappush': { why: 'Wakes up the muscle that holds your shoulder blade flat against your ribs — the foundation every press is built on.', deep: 'Serratus anterior keeps the shoulder blade flat and rotating properly as the arm moves. Scap push-ups isolate it by removing the elbow from the equation entirely: arms locked, only the shoulder blades travel. It is a small movement most people have never trained deliberately, and pressing feels noticeably more stable once it is switched on.' },
  'wu-planktap': { why: 'Anti-rotation with your bodyweight on one arm — the trunk demand of running, made obvious.', deep: 'Lifting one hand in a plank creates a rotational force the trunk has to cancel, the same job it does each time an arm swings while the opposite leg drives. Widening the feet makes it easier and narrowing them harder, so the difficulty is yours to set. Success is measured by the hips not rocking, never by the number of taps.' },
  'wu-hamcurl-sl': { why: 'Wakes the hamstring through the knee-bending action it performs on every stride, before you ask it for anything hard.', deep: 'The hamstrings both extend the hip and flex the knee, and the knee-bending role is the one warm-ups usually miss entirely. Curling the heel up under control activates the muscle through range while it is still unloaded. Given hamstrings are among the tissues a runner is most likely to strain, a few controlled reps beforehand is cheap insurance.' },
  'wu-armpump': { why: 'Blood into the biceps before you load them — a small dose, easy weight, well short of your working sets.', deep: 'Light, high-rep pumping work raises local blood flow and temperature in the muscle about to be trained, the same raise-before-load logic behind every item in this list. Kept deliberately far under working weight so it primes rather than pre-fatigues.' },
  'wu-benchdip': { why: 'Bodyweight triceps activation through a real range before you load the joint.', deep: 'Bench dips take the elbow through flexion and extension under nothing heavier than bodyweight, waking the triceps and rehearsing the lockout you are about to load. Easy range, easy pace — this is priming, not a set.' },
};
for (const id in PREP_INSIGHTS) { const p = PREPS.find(x => x.id === id); if (p) Object.assign(p, PREP_INSIGHTS[id]); }

const PREP_TIER_ORDER = { mobilise: 0, activate: 1 };
/* Ceiling on how much of a prep budget mobilising may spend — see prepRoutine. */
const PREP_MOBILISE_SHARE = 0.6;
const PREP_MOBILISE_SHARE_SORE = 0.75;

/* Synthetic muscle loads for a run, on the same scale as lift sets so the
   trained-share arithmetic in prepRoutine behaves identically for both. These
   describe what the run will DEMAND, not what a warm-up jog would do — there
   is no warm-up jog. Easy days get a light dose; long and hard days weight the
   posterior chain and hip flexors up, because that is what goes first. */
const RUN_LOADS = {
  easy: { calves: 4, glutes: 3, hams: 3, quads: 2, hipflex: 3 },
  hard: { calves: 6, glutes: 5, hams: 5, quads: 4, hipflex: 4 },
  long: { calves: 6, hams: 6, glutes: 5, quads: 4, hipflex: 5 },
  race: { calves: 6, glutes: 5, hams: 5, quads: 4, hipflex: 5 },
};
/* Minutes of prep per run type. An easy recovery run does not need six minutes
   of anything; race morning does. */
const RUN_PREP_MINS = { easy: 4, hard: 6, long: 6, race: 8 };

function runType(day) {
  if (!day) return 'easy';
  if (day.kind === 'race') return 'race';
  const t = (day.title || '').toLowerCase();
  if (t.includes('hard')) return 'hard';
  if (t.includes('long')) return 'long';
  return 'easy';
}
function runLoads(day) { return { ...RUN_LOADS[runType(day)] }; }
function runPrepMins(day) { return RUN_PREP_MINS[runType(day)]; }

/* Loads a lift session is ABOUT to produce, from its template — the prep
   equivalent of the { muscle: setsCompleted } map buildStretchRoutine() derives
   from a finished session. Prescribed sets, because nothing is done yet.
   dateISO/mesoStartISO are optional and only matter for hypertrophy-phase
   templates carrying 'ROTATE:<pool>' sentinels (see materializeTemplate) —
   every other caller can omit them and get the exact old behaviour, since a
   template with no sentinel resolves identically either way. */
function plannedLoads(tplId, dateISO, mesoStartISO) {
  const tpl = dateISO ? materializeTemplate(tplId, dateISO, mesoStartISO) : TEMPLATES[tplId];
  const loads = {};
  if (!tpl) return loads;
  for (const [exId, sets] of tpl.items) {
    for (const m of (MUSCLE_MAP[exId] || [])) loads[m] = (loads[m] || 0) + sets;
  }
  return loads;
}

/* Same contract and the same three-pass shape as stretchRoutine, so the two are
   learnable as one idea: what the session will use (hardest-loaded first), then
   the runner essentials it will not, capped, then whatever budget is left.
   STRETCH_ESSENTIALS and TRAINED_SHARE are reused deliberately — "what a runner
   always needs a look at" is the same list coming or going.
   opts: { soreBias } — a sore body gets more mobilising and less activating,
   done by taking a second mobilise pass before activation is considered. */
function prepRoutine(loads, mins, opts) {
  opts = opts || {};
  loads = loads || {};
  const budget = mins * 60;
  const trained = Object.keys(loads).filter(m => loads[m] > 0).sort((a, b) => loads[b] - loads[a]);
  const bare = !trained.length;
  const tail = STRETCH_ESSENTIALS.filter(m => !loads[m]);
  const tailCap = bare ? budget : budget * (1 - TRAINED_SHARE);

  /* Mobilising is cheap to want and expensive to buy: one item per trained
     muscle will happily consume the entire budget and leave nothing switched
     on, which is a stretch routine wearing a warm-up's clothes. So mobilise is
     capped at a share of the budget exactly as the essentials tail is, and
     activation always has room left. A sore body gets a bigger mobilise share
     and correspondingly less activation. */
  /* Second cap, and it exists for the reason documented above stretchRoutine:
     two passes over today's muscles will otherwise consume the whole budget and
     leave an upper-body day with no calf or hip work at all — the exact
     regression that routine was fixed for. So the trained passes are held to
     TRAINED_SHARE and the essentials tail keeps its share. The final leftover
     pass is uncapped, so nothing is wasted when the tail comes up short. */
  const trainedCap = budget * TRAINED_SHARE;
  const mobCap = trainedCap * (opts.soreBias ? PREP_MOBILISE_SHARE_SORE : PREP_MOBILISE_SHARE);

  const used = new Set(); const list = []; let total = 0; let tailTime = 0; let mobTime = 0; let trainedTime = 0;
  const nextFor = (m, tier) => PREPS.find(x => x.muscles.includes(m) && !used.has(x.id) && (!tier || x.tier === tier));
  const take = (p, isTail, capped) => {
    const item = { ...p, hold: p.work, setup: PREP_SETUP_SECS };
    const d = stretchDur(item);
    if (total + d > budget + 20) return false;
    if (isTail && tailTime + d > tailCap + 20) return false;
    if (!isTail && capped && trainedTime + d > trainedCap + 20) return false;
    if (capped && p.tier === 'mobilise' && mobTime + d > mobCap + 20) return false;
    used.add(p.id); list.push(item); total += d;
    if (isTail) tailTime += d; else trainedTime += d;
    if (p.tier === 'mobilise') mobTime += d;
    return true;
  };
  const pass = (muscles, tier, isTail, capped) => {
    for (const m of muscles) { const p = nextFor(m, tier); if (p) take(p, isTail, capped); }
  };

  pass(trained, 'mobilise', false, true);                 // 1. free up what today will use, capped
  pass(trained, 'activate', false, true);                 // 2. switch it on, within the same share
  pass(tail, null, true, false);                          // 3. runner essentials today skips, capped
  pass(trained, null, false, false);                      // 4. spend what is left on the heaviest-loaded

  // RAMP order is a property of the routine, not of the selection: mobilise
  // everything before activating anything. Sort is stable, so muscle priority
  // survives inside each tier.
  list.sort((a, b) => PREP_TIER_ORDER[a.tier] - PREP_TIER_ORDER[b.tier]);
  return { list, total };
}

/* Session templates. items: [exId, sets, reps] — reps is per side for perSide, seconds for 'time', metres for 'carry'. */
const TEMPLATES = {
  /* build-phase sessions extended after week-1 feedback (finished in ~20 min):
     +1 exercise on lower A, +1 set on most mains. Race/taper weeks stay deliberately short. */
  lowerA:        { title: 'Lower A · Light', est: 48, items: [['boxjump', 3, 3], ['bss', 4, 8], ['slrdl', 3, 8], ['slhipthrust', 3, 10], ['calfstand', 4, 10], ['copen', 3, 30]] },
  lowerA_noplyo: { title: 'Lower A · Light', est: 44, items: [['bss', 4, 8], ['slrdl', 3, 8], ['slhipthrust', 3, 10], ['calfstand', 4, 10], ['copen', 3, 30]] },
  lowerB:        { title: 'Lower B · Heavy', est: 50, items: [['boxjump', 3, 3], ['squat', 5, 4], ['rdl', 4, 6], ['hipthrust', 3, 8], ['calfseat', 4, 12]] },
  upperA:        { title: 'Upper A', est: 45, items: [['bench', 5, 5], ['pullup', 5, 6], ['dbrow', 4, 8], ['pallof', 3, 12], ['carry', 4, 30]] },
  upperB:        { title: 'Upper B', est: 45, items: [['ohp', 5, 5], ['csrow', 4, 8], ['incline', 4, 8], ['facepull', 4, 15], ['abwheel', 4, 10]] },
  /* TAPER VOLUME — sized from Bosquet et al. 2007 (see PROGRESSION ENGINE header,
     ref [4]): the biggest performance gains came from cutting training VOLUME by
     roughly 41-60% while HOLDING intensity and frequency. So taper templates keep
     the same rep schemes and loads (the progression engine freezes the load) and
     cut sets only. Peak build week is 81 sets; the taper weeks below land at
     32-34, i.e. a 58-60% cut — the deep end of the band, because these weeks have
     only three lift days (the fourth slot is race-eve mobility). Nothing new is
     introduced in a taper week by design. */
  // Geelong (B race) mini-taper — no plyo, nothing heavy after Tue
  lowerTaperG:   { title: 'Lower · Geelong taper', est: 32, items: [['bss', 3, 6], ['slrdl', 2, 6], ['calfstand', 3, 8], ['copen', 2, 20]] },
  upperLight:    { title: 'Upper · Light', est: 32, items: [['bench', 4, 5], ['pullup', 4, 5], ['pallof', 3, 10]] },
  upperLightB:   { title: 'Upper · Light', est: 32, items: [['ohp', 4, 5], ['csrow', 4, 8], ['facepull', 3, 15]] },
  // Week 6 — rebuild
  lowerFinal:    { title: 'Lower · Final stimulus', est: 35, items: [['squat', 3, 5], ['rdl', 2, 6], ['hipthrust', 2, 8], ['calfseat', 2, 12]] },
  upperMod:      { title: 'Upper · Moderate', est: 30, items: [['ohp', 3, 5], ['csrow', 3, 8], ['incline', 2, 8], ['abwheel', 2, 10]] },
  // Melbourne taper week — volume ~58% down on peak, intensity untouched (heavy
  // triples stay heavy triples), no plyo. Four lift days here, 34 sets total. [4]
  lowerTaperA:   { title: 'Lower · Taper', est: 30, items: [['bss', 3, 6], ['slrdl', 2, 6], ['calfstand', 3, 8], ['copen', 2, 20]] },
  lowerTaperB:   { title: 'Lower · Taper (crisp)', est: 26, items: [['squat', 3, 3], ['calfseat', 3, 10]] },
  upperTaperA:   { title: 'Upper · Taper', est: 28, items: [['bench', 4, 4], ['pullup', 3, 5], ['pallof', 3, 10]] },
  upperTaperB:   { title: 'Upper · Taper (optional)', est: 24, items: [['ohp', 3, 5], ['csrow', 3, 8], ['facepull', 2, 15]] },
  // Week 8 — race week primer
  primer:        { title: 'Full-Body Primer · Very light', est: 25, items: [['squat', 2, 5], ['bench', 2, 8], ['csrow', 2, 10], ['calfstand', 2, 10]] },
  // Maintenance mode (post-Melbourne): 3 flexible sessions/week, ~40 min each
  maintLower:    { title: 'Maintenance · Lower', est: 40, items: [['squat', 3, 5], ['rdl', 3, 6], ['bss', 3, 8], ['calfstand', 3, 10], ['copen', 3, 30]] },
  maintUpper:    { title: 'Maintenance · Upper', est: 38, items: [['bench', 3, 5], ['csrow', 3, 8], ['ohp', 2, 6], ['pullup', 3, 6], ['pallof', 3, 12]] },
  maintFull:     { title: 'Maintenance · Full Body', est: 42, items: [['hipthrust', 3, 8], ['incline', 3, 8], ['slrdl', 3, 8], ['dbrow', 3, 8], ['calfseat', 3, 12], ['abwheel', 3, 10]] },
  // Post-race recovery week: one very light session, movement over load
  recoverySession:{ title: 'Recovery · Move & Loosen', est: 25, items: [['glutebridge', 2, 10], ['pushup', 2, 8], ['bandpull', 2, 15], ['calfstand', 2, 10]] },

  /* v27 chest-and-arms templates. No longer scheduled — the v34 block below
     replaced them — but sessions logged in the old free-form hypertrophy
     mode carry these ids, and summaries look the template up by id. */
  hyperChestTri:     { title: 'Chest & Triceps', est: 48, items: [['bench', 4, 6], ['ROTATE:chestAcc', 3, 10], ['pushdown', 3, 12], ['ROTATE:tricepsAcc', 3, 12]] },
  hyperBackBi:       { title: 'Back & Biceps', est: 48, items: [['pullup', 4, 6], ['ROTATE:backAcc', 3, 8], ['bbcurl', 3, 10], ['ROTATE:bicepsAcc', 3, 12]] },
  hyperShoulderArms: { title: 'Shoulders & Arms', est: 45, items: [['ohp', 4, 6], ['facepull', 3, 15], ['ROTATE:bicepsAcc', 3, 12], ['ROTATE:tricepsAcc', 3, 12]] },
  hyperChestBack:    { title: 'Chest & Back', est: 38, items: [['incline', 3, 10], ['dip', 3, 10], ['ROTATE:backAcc', 3, 10]] },

  /* Hypertrophy block (v34, Mon 28 Sep → Sun 29 Nov 2026): 5 lifts a week,
     every major muscle twice a week, balanced — legs are trained for growth
     now that no race is near. `hyper: true` opts a template into the block's
     volume ramp and deload in materializeTemplate(); 'ROTATE:<pool>' slots
     resolve from HYPER_POOLS on a HYPER_MESO_WEEKS boundary. Sets below are
     block-week-1 numbers; week 2 adds a set to the first two lifts, week 3 to
     the first four, week 4 halves everything. Evidence: HYPERTROPHY BLOCK
     header below. Order inside a session: compounds first, then the
     long-length isolation work, calves/core last. */
  // Every session carries at least one ROTATE slot so the exercise selection
  // actually changes each block [H9]; the seven anchors and the two lifts
  // with no real alternative in the library (leg extension, seated curl)
  // stay fixed.
  /* Session lengths and priority, v40. Every session is 60 min except the
     short one, which is 30 because a run is stacked on that day. The minutes
     the four long sessions gained went to the three muscles this block is
     for — chest, biceps and core — and NOT to more leg volume, which is the
     one thing three runs a week already supply. Concretely: both lower days
     gained a rotating core slot, Upper B gained a second biceps slot, and
     Upper A absorbed the side-delt work the arms day no longer has room for.
     The ≥2×/week rule [H2] still holds for every major muscle: csrow on the
     push day and incline on the pull day are the second exposures for back
     and chest, as they always were. */
  /* Every 60 min template is 21 base sets. Not a coincidence: the deload
     halves each item with Math.ceil, so six items of 3-4 sets round up to 12
     — under 60% of 21, but not of 20. An even-set core/calf/delt slot is what
     keeps the deload an actual deload rather than a 62% week. */
  /* ---- v67: the split rebuilt around chest, biceps and abs ----
     The old week was a runner's upper/lower with an arms day bolted on: two of
     five lifting days were legs, and they were the two biggest sessions, so
     legs took 50 weekly sets against 38 for chest and arms combined. That is
     the wrong way round for the stated goal.

     What the evidence constrains is volume, frequency, proximity to failure
     and selection — not the day arrangement, so the split itself is only the
     vehicle. The lever is that MAINTAINING a muscle costs far less than
     growing one: roughly a third of the volume, and once a week is enough.
     Legs go to a single full session on that basis, which frees the sets the
     priority muscles needed.

     Push and Pull are two of the three upper days; the third (Upper) is the
     second chest and back exposure, which is what [H2] asks for. Every 60 min
     session is 21 base sets, the number that keeps the Math.ceil deload under
     60% of the loading week. */
  /* v79: delts were the thinnest upper muscles — 7 side, 3 rear a week
     against 18 for chest. On request, chest keeps its priority dose and the
     delts get a set each on top: Push's side-delt slot 3 → 4, Pull's
     rear-delt slot 3 → 4 (side delts 8, rear 4). Both days go to 22 sets;
     the deload still rounds to 12, 55%. */
  hypPush:   { title: 'Push · Chest', hyper: true, est: 63, items: [['bench', 4, 6], ['ROTATE:pressAcc', 4, 8], ['ROTATE:chestAcc', 3, 12], ['ROTATE:tricepsLong', 4, 12], ['ROTATE:sideDelt', 4, 15], ['ROTATE:coreAcc', 3, 12]] },
  hypPull:   { title: 'Pull · Back & Biceps', hyper: true, est: 60, items: [['pullup', 4, 6], ['ROTATE:backAcc', 4, 10], ['ROTATE:bicepsLong', 4, 12], ['ROTATE:bicepsAcc', 3, 12], ['ROTATE:rowAcc', 3, 10], ['ROTATE:rearDelt', 4, 15]] },
  /* The second chest exposure, and the one that carries the stretch-biased
     work: an incline press plus dips. Both curls live on Pull and Arms, so
     this day is chest, back and the triceps rotation. */
  hypUpper:  { title: 'Upper · Chest & Back', hyper: true, est: 60, items: [['incline', 4, 8], ['dip', 3, 10], ['latpull', 4, 10], ['ROTATE:coreAcc', 4, 12], ['ROTATE:sideDelt', 3, 15], ['ROTATE:tricepsAcc', 3, 12]] },
  /* 30 min, and now two curls rather than one: biceps were the thinnest of the
     three priority muscles at 11 weekly sets. The triceps rotation moved to
     Upper to make room — triceps still get three exposures. */
  hypArms:   { title: 'Arms & Core', hyper: true, est: 30, items: [['bbcurl', 4, 10], ['ROTATE:bicepsAcc', 3, 12], ['pushdown', 4, 12], ['ROTATE:coreAcc', 3, 12]] },
  /* The summer block's single lower day (v58). It replaced alternating
     Lower A / Lower B on the Monday, which looked reasonable and audited
     badly: quads took 13 sets one week and 2 the next, hams 8 then 3. That is
     a fortnightly stimulus wearing a weekly schedule, and [H2] is about
     frequency of actual exposure, not of the calendar slot.
     One blended session trains quads, hamstrings, glutes, calves, core and
     adductors every week instead. Still one lower day, so still short of
     [H2]'s two — that is the cost of four lifting slots, and it is paid
     knowingly — but a steady weekly dose beats a sawtooth.
     Order matters: the ramp bumps the first four items, which here are the
     two big compounds and the two direct quad/ham lifts. */
  /* The one leg day, so it has to cover the patterns two used to: a squat, a
     hinge, single-leg work (which a runner needs more than a second bilateral
     quad lift), knee flexion, calves and adductors. Calves at 6 because 5 sat
     under even a maintenance dose once this became their only exposure. */
  hypLowerS: { title: 'Lower · Full', hyper: true, est: 62, items: [['squat', 4, 6], ['rdl', 4, 8], ['ROTATE:unilateral', 3, 10], ['legcurl', 3, 12], ['ROTATE:calfStand', 6, 12], ['ROTATE:coreAcc', 3, 12], ['copen', 2, 30]] },
  /* ---- v77: TWO LEG DAYS, UPPER-BODY PRIORITY ----
     The goal is now maximum muscle with no running, and the audit of v76's
     week found legs at 8–9 weekly sets on one day against 25–26 for chest —
     under the ~10+ where [H1]'s dose-response is clearly positive, for the
     muscles that are about half the body's trainable mass. v67's reasoning
     ("maintaining costs a third", "three runs a week supply the legs") no
     longer applies: this is a growth block and there are no runs.
     The athlete chose the upper-priority version of the fix: legs go to two
     sessions (~16 quad, ~10 ham, 8 calf sets), and the upper body keeps
     three days with chest at ~18, biceps and triceps at ~10 direct each.
     hypUpper, hypArms and hypLowerS stay defined — logged sessions carry
     their tpl id and must keep resolving — but the block no longer
     schedules them.
     Lower A leads with the squat and the quad work; Lower B with the hinge.
     The seated leg curl appears on both: it is the lengthened-position curl
     [H7] and the library has no second knee-flexion machine worth rotating
     to. The two calf slots are straight-knee (gastrocnemius) on A and
     bent-knee (soleus) on B.
     v79: Saturday's coreTrunk slot moved here — Lower A had no core work and
     Saturday ran ~75 min. Four sets, not three: at three the day is 20 sets
     and the Math.ceil deload lands on exactly 60%; at four it is 21 → 12,
     57%. Last in the session, so the ramp never touches it. */
  hypLowerQ: { title: 'Lower A · Quads', hyper: true, est: 65, items: [['squat', 4, 6], ['ROTATE:quadAcc', 3, 10], ['legext', 3, 12], ['legcurl', 3, 12], ['ROTATE:calfStand', 4, 12], ['ROTATE:coreTrunk', 4, 12]] },
  hypLowerH: { title: 'Lower B · Hinge', hyper: true, est: 57, items: [['rdl', 4, 8], ['ROTATE:unilateral', 3, 10], ['legcurl', 3, 12], ['legext', 3, 12], ['ROTATE:calfSeat', 4, 15], ['copen', 2, 30]] },
  /* The third upper day, and where the arms priority lives: the second
     chest exposure (incline + dips), a curl and a triceps press in the
     ramped first four, then the second back and side-delt exposures and
     the week's second core slot. Longer than the others (~65 min) — the
     price of keeping arms at ~10 direct sets once hypArms left the week.
     A second ab slot closes the day (on request: Saturday was short on ab
     work), ~75 min. It draws from coreTrunk, not coreAcc, so the two ab
     exercises can never be the same one: coreAcc curls the spine, coreTrunk
     rotates it or refuses to be rotated. 27 base sets deload to 16 — 59%,
     still under the 60% the Math.ceil note above asks for.
     v79: the coreTrunk slot moved to Lower A, the one session with no core
     work, to bring Saturday down to ~71 min. 24 base sets deload to 14,
     58%. The side-delt slot stays at 4: at 5 the deload is exactly 60%. */
  hypUpperArms: { title: 'Upper + Arms', hyper: true, est: 71, items: [['incline', 4, 8], ['dip', 3, 10], ['bbcurl', 3, 10], ['ROTATE:tricepsAcc', 4, 12], ['latpull', 3, 10], ['ROTATE:sideDelt', 4, 15], ['ROTATE:coreAcc', 3, 12]] },
  /* ---- v70: BENCHMARK DAY ----
     Takes the deload week's Saturday slot from hypArms — see deloadWeekLayout().
     Deliberately NOT `hyper: true`: three single all-out sets are not block
     volume and must not be ramped, halved or counted as such.

     Why it exists at all. Removing the February race (v69) left thirty weeks
     with nothing dated on them, and a block with no test in it is a block
     where the only feedback is the number on the bar — which stops moving
     every few months, exactly when motivation does. This puts a fixed,
     comparable measurement four weeks away at all times.

     Why the deload week. It is the one week of the mesocycle where fatigue is
     deliberately low, so a test lands on fresh legs and measures adaptation
     rather than how tired week 3 left you. It is also already the light week,
     so a maximal set costs nothing that was being spent elsewhere.

     Why single sets of test-only exercise ids: see benchmax/chinmax/abmax in
     EXERCISES. The three cover a press, a pull and the trunk — the block's
     three jobs — and each is scored in reps at a load that never changes, so
     the comparison across tests is exact. */
  hypBench:  { title: 'Benchmark · Test day', est: 30, items: [['benchmax', 1, 8], ['chinmax', 1, 8], ['abmax', 1, 12]] },
};

/* =====================================================================
   HYPERTROPHY BLOCK — volume, frequency, effort, rest, selection, rotation
   =====================================================================
   Evidence base (each verified against the journal record, Sep 2026):
   [H1] Schoenfeld BJ, Ogborn D, Krieger JW. Dose-response relationship
        between weekly resistance training volume and increases in muscle
        mass. J Sports Sci 2017;35(11):1073-82 — hypertrophy rises with
        weekly hard sets per muscle, clearly to ~10+/week, diminishing (not
        zero) beyond. → per-muscle weekly set targets: ≥10 in block week 1,
        rising to ~16-18 by week 3 (the ramp in materializeTemplate).
   [H2] Schoenfeld BJ, Grgic J, Krieger J. How many times per week should a
        muscle be trained to maximize muscle hypertrophy? J Sports Sci
        2019;37(11):1286-95 — at matched volume ≥2×/week beats 1×/week.
        → every major muscle appears on at least two days of HYPER_WEEK.
   [H3] Schoenfeld BJ, Grgic J, Ogborn D, Krieger JW. Strength and
        hypertrophy adaptations between low- vs. high-load resistance
        training. J Strength Cond Res 2017;31(12):3508-23 — similar growth
        across ~6-20+ reps when sets are close to failure; heavy still wins
        for strength. → compounds 6-10 reps, isolation 10-15 reps.
   [H4] Robinson ZP, Pelland JC, Remmert JF, et al. Exploring the
        dose-response relationship between estimated resistance training
        proximity to failure, strength gain, and muscle hypertrophy: a series
        of meta-regressions. Sports Med 2024;54(9):2209-31 — hypertrophy
        improves the closer sets get to failure; strength does not need it.
        → isolation lifts carry rpe [8,9] (1-2 RIR, last set harder);
        compounds keep [7,8]/[8,8]; PHASE_POLICY.hypertrophy never parks
        an on-target set as a hold.
   [H5] Schoenfeld BJ, Pope ZK, Benik FM, et al. Longer interset rest periods
        enhance muscle strength and hypertrophy in resistance-trained men.
        J Strength Cond Res 2016;30(7):1805-12 — 3 min beat 1 min on
        compounds. → compounds rest 120-150 s, isolation 60-75 s, set per
        exercise in EXERCISES[x].rest, never one global value.
   [H6] Maeo S, Wu Y, Huang M, et al. Triceps brachii hypertrophy is
        substantially greater after elbow extension training performed in
        the overhead versus neutral arm position. Eur J Sport Sci
        2023;23(7):1240-50 — ~1.5× the growth overhead.
   [H7] Maeo S, Huang M, Wu Y, et al. Greater hamstrings muscle hypertrophy
        but similar damage protection after training at long versus short
        muscle lengths. Med Sci Sports Exerc 2021;53(4):825-37 — seated leg
        curl 14% vs prone 9% over 12 weeks.
   [H8] Kassiano W, Costa B, Nunes JP, et al. Which ROMs lead to Rome? A
        systematic review of the effects of range of motion on muscle
        hypertrophy. J Strength Cond Res 2023;37(5):1135-44 — full ROM or
        the lengthened part of it beats the shortened part for quads,
        biceps, glutes, adductors (triceps is the exception: mid-range did
        well, which is why the triceps call rests on [H6], not [H8]).
        → [H6-H8] drive selection: overhead extension is the main triceps
        lift, incline/preacher curls, seated leg curl, deep squat/press,
        flyes loaded at the stretch, RDL.
   [H9] Fonseca RM, Roschel H, Tricoli V, et al. Changes in exercises are
        more effective than in loading schemes to improve muscle strength.
        J Strength Cond Res 2014;28(11):3085-92 — varied selection beat
        constant selection at matched overload. → accessories rotate per
        mesocycle (HYPER_POOLS); anchor lifts never do, so the e1RM
        trajectory the app tracks stays continuous.
   [H10] Coleman M, Burke R, Augustin F, et al. Gaining more from doing less?
        The effects of a one-week deload period during supervised resistance
        training on muscular adaptations. PeerJ 2024;12:e16777 — a one-week
        deload mid-programme neither helped nor hurt growth over 9 weeks.
        → deloads here are fatigue management at the mesocycle boundary
        (sets halved, loads kept — PHASE_POLICY.hyperDeload), not a growth
        strategy, and are not claimed as one.
   [H11] Schumann M, Feuerbacher JF, Sünkeler M, et al. Compatibility of
        concurrent aerobic and strength training for skeletal muscle size and
        function: an updated systematic review and meta-analysis. Sports Med
        2022;52(3):601-12 — concurrent training does not compromise
        hypertrophy or maximal strength (only explosive strength), same-day
        vs separate-day made no difference. → the two easy runs sit where
        they suit the week (Wed with mobility, Sun), not out of interference
        fear; a Sunday run before Monday's quad day is fine.
   [H12] Thomas E, Bianco A, Paoli A, Palma A. The relation between
        stretching typology and stretching duration: the effects on range of
        motion. Int J Sports Med 2018;39(4):243-54 — ROM improves with
        roughly ≥5 min of stretching per muscle group per week, split any
        way. → the weekly mobility session (mobilityRoutine, 25 min) plus
        post-lift cool-downs clear that for every area.

   Mesocycle: HYPER_MESO_WEEKS = 4 (3 loading weeks + deload), twice, then a
   transition week. Anchor lifts — squat, bench, rdl, pullup, ohp, bbcurl,
   overheadext — are literal ids in the templates and never rotate [H9]. */
const HYPER_MESO_WEEKS = 4;
/* Pool order = block order: index 0 in block 1 (weeks 1-4), index 1 in
   block 2 (weeks 5-8), index 2 (or back to 0) in the transition week. */
const HYPER_POOLS = {
  /* Isolation only since v67 — incline and machpress are fixed lifts on the
     Upper and Push days, so a pool holding them would surface the same
     exercise twice in a week. */
  chestAcc:    ['cableflye', 'dbflye', 'pullover'],
  backAcc:     ['cablerow', 'dbrow', 'sealrow'],   // latpull is a fixed lift; the second row slot is rowAcc
  /* ---- v70: the slots that used to be frozen ----
     Every pool below is disjoint from every other pool that appears in the
     same template, which is not decoration: materializeTemplate() resolves
     each ROTATE slot independently, so two overlapping pools can and
     eventually would surface the same exercise twice in one session.
     tools/test-progression.js asserts the disjointness rather than trusting
     it to stay true. */
  pressAcc:    ['machpress', 'dbbench', 'pushup'],          // Push #2, the second chest press
  tricepsLong: ['overheadext', 'ropeext', 'skullcrusher'],  // Push #4, the overhead/stretch slot
  sideDelt:    ['latraise', 'cablelatraise', 'uprightrow'], // Push #5 and Upper #5
  bicepsLong:  ['inclinecurl', 'spidercurl', 'bayesiancurl'], // Pull #3, the long-head curl slot
  rowAcc:      ['csrow', 'tbarrow', 'pendlayrow'],          // Pull #5, the heavy horizontal row
  rearDelt:    ['reardelt', 'revpec', 'facepull'],          // Pull #6
  /* POOL LENGTH IS ARITHMETIC, NOT TASTE. A pool of length L and the four
     rep styles repeat their combination every lcm(L, 4) mesocycles: three
     deep gives twelve blocks (forty-eight weeks, past the end of the
     block), five deep gives twenty. Two or four deep gives FOUR blocks —
     sixteen weeks — which is the resync this whole change exists to
     remove, and it is exactly what a plausible-looking fourth member or a
     merely-adequate pair would quietly reintroduce. Three and five only.
     tools/test-progression.js asserts it against REP_STYLES.length so the
     rule cannot be broken from either side.
     The two triceps pools were split by position rather than padded:
     tricepsLong is the overhead/stretched work on the Push day,
     tricepsAcc the pressing and shortened-position work on Upper. */
  /* Three deep as of v46. At two each these came back every eight weeks, so
     the twenty-one weeks to the February race held only two and a half
     cycles of the same two lifts — less variety than [H9] is asking for. */
  bicepsAcc:   ['hammercurl', 'preachercurl', 'cablecurl', 'dragcurl', 'concurl'],
  /* Narrowed to the three pressing options in v70: skullcrusher and ropeext
     moved to tricepsLong on the Push day, and a pool member appearing in two
     pools is the one thing that can put the same lift on the board twice. */
  tricepsAcc:  ['closegrip', 'diamondpu', 'kickback'],       // Upper #6; dip is a fixed lift on the same day
  /* quadAcc, gluteAcc and calfSeat retired in v67: with one leg day there is
      no room for a second quad compound, a dedicated glute lift or a second
      calf slot. Their exercises stay in the library as swap targets — a pool
      with no template to surface it is dead weight, the exercises are not. */
  unilateral:  ['bss', 'revlunge', 'stepup', 'walkinglunge', 'slpress'],
  /* v77: the second leg day brings back a quad compound and a bent-knee
     calf slot — the two pools v67 retired for lack of a day to put them on. */
  quadAcc:     ['hacksquat', 'legpress', 'gobletsquat'],    // Lower A #2, after the squat
  calfSeat:    ['calfseat', 'slcalfseat', 'seatedcalfdb'],  // Lower B, bent-knee (soleus) slot
  calfStand:   ['calfstand', 'slcalf', 'lpcalf', 'donkeycalf', 'smithcalf'], // straight-knee (gastroc) slot on Lower A
  /* Added v40. Core had 2 sets a week of one exercise (hangraise on the arms
     day) against 20 for glutes — the widest gap in the block, and abs are one
     of the three muscles this summer is actually for. It now rotates like any
     other accessory and appears on both lower days and the short session, so
     it is trained 2-3× a week [H2]. Loaded flexion deliberately: pallof,
     copen and sideplank already cover anti-rotation in the running templates,
     and what was missing was trunk flexion under a load that can progress. */
  /* Five deep as of v52, and ordered so the two that take external load sit
     next to the two that don't — the rotation alternates between "add weight"
     and "add reps" blocks rather than stacking both bodyweight options
     together. Deliberately NOT here: loaded side bends. They would thicken
     the obliques, and a thicker waist works against exactly the look this
     block is for, so the oblique work stays the unloaded anti-rotation kind
     that already lives in the running templates. */
  coreAcc:     ['cablecrunch', 'hangraise', 'declinesitup', 'abwheel', 'reversecrunch'],
  /* v77: Saturday's second ab slot. Disjoint from coreAcc on purpose — a
     second coreAcc slot would resolve to the same exercise twice. Rotation
     and anti-rotation: the obliques trained to turn and to brace, not to
     bend sideways under load, per the note above. */
  coreTrunk:   ['cablechop', 'pallof'],
  /* shoulderAcc (dbshoulder / landmine) retired v40. The arms day it lived on
     became a 30 min session and lost the slot; ohp already presses overhead
     twice a week and latraise moved onto Upper A, so the vertical-press
     accessory was the redundant one to drop rather than the side delts. */
};
/* The five lifting templates of a block week, Mon→Sun order (HYPER_WEEK is
   the dated layout; this is the list the block retro reports against, and a
   test asserts the two agree — so this moves whenever HYPER_WEEK does. Upper
   A leads since v57. */
const HYPER_ORDER = ['hypPush', 'hypLowerQ', 'hypPull', 'hypLowerH', 'hypUpperArms'];
/* =====================================================================
   REP-STYLE PERIODISATION (v70)
   =====================================================================
   Each mesocycle runs a different rep style. Be exact about why, because the
   obvious reason is the wrong one: this is NOT claimed to grow more muscle.
   [H3] found 6-20+ reps produce comparable hypertrophy when sets are taken
   near failure, and v68 used that same finding to argue AGAINST periodising
   reps. That argument was sound on hypertrophy grounds and it has not been
   overturned here.

   What changed is the question being asked. Over a thirty-week block the
   binding constraint is not stimulus, it is whether the sessions still get
   done — and eight months of identical sets of six is a different problem
   from eight months of insufficient stimulus. [H3] is precisely what makes
   this cheap: because the rep ranges are equivalent for growth, varying them
   costs nothing and buys a session that feels different every four weeks.
   That is an adherence decision with a hypertrophy licence, not a
   hypertrophy decision, and it is labelled as one in the UI too.

   The deltas are clamped inside the band each lift already sits in, so a
   compound never leaves 5-10 and an isolation lift never leaves 10-15. A
   heavy block is not a strength block and a volume block is not a pump
   circuit; both stay inside what [H1] and [H3] describe. */
/* FOUR styles against pools of three, and that count is arithmetic rather
   than taste. With three styles and mostly three-deep pools the two cycles
   share a period: every slot and every rep target came back together at
   block 4 — week 13, almost exactly the three-month mark where this whole
   change is aimed. Measured before the fix, week 13 repeated 20 of the
   week's 29 slots verbatim. Four styles against three-deep pools share no
   period shorter than twelve blocks, which is forty-eight weeks: longer
   than the block. The exercises still come round at week 13 — twelve weeks
   apart is variation by any reading — but they arrive at a rep target that
   session has not used before. tools/test-progression.js asserts the
   combination does not repeat inside BLOCK_WEEKS, so shortening either list
   fails loudly instead of quietly rebuilding the thing this replaced.
   Ordered to undulate: no two consecutive blocks sit next to each other on
   the scale, so each one is a real change of gear from the last. */
const REP_STYLES = [
  { key: 'steady', name: 'Steady', delta: 0, note: 'The block\'s baseline rep ranges — moderate loads, moderate reps.' },
  { key: 'heavy', name: 'Heavy', delta: -2, note: 'Fewer reps, heavier bar. Same sets and the same effort — the load does the talking.' },
  { key: 'volume', name: 'Volume', delta: 4, note: 'Higher reps, lighter bar. Rest stays the same, and the last few reps should still be a fight.' },
  { key: 'moderate', name: 'Mid-range', delta: 2, note: 'Between the two — a shade more reps than baseline, a shade less load.' },
];
/* Which style a date falls in. Counts in mesocycles from the rotation anchor,
   so the rep style and the exercise rotation turn over on the same Monday —
   one "new block" moment rather than two unrelated ones. */
function repStyleFor(startISO, dateISO) {
  if (!startISO || !dateISO) return REP_STYLES[0];
  return REP_STYLES[Math.floor(weeksSince(startISO, dateISO) / HYPER_MESO_WEEKS) % REP_STYLES.length];
}
/* A lift's reps under a style, clamped to the band it already occupies. The
   band is inferred from the template's own number rather than from a
   hand-kept compound list: a lift prescribed at 10 or fewer is being used as
   a compound here, whatever it is called elsewhere. */
function styledReps(baseReps, style) {
  if (!style || !style.delta) return baseReps;
  const band = baseReps <= 10 ? [5, 10] : [10, 15];
  return Math.max(band[0], Math.min(band[1], baseReps + style.delta));
}
/* Volume ramp inside a mesocycle [H1]: item indexes that gain one set in
   block week 1, 2, 3. Week HYPER_MESO_WEEKS is the deload (sets halved). */
const HYPER_RAMP = [[], [0, 1], [0, 1, 2, 3]];
function hyperWeekInBlock(startISO, dateISO) { return (weeksSince(startISO, dateISO) % HYPER_MESO_WEEKS) + 1; }
/* Two anchors, not one (v40). The volume ramp and the accessory rotation used
   to count from the same date, which made the summer block a forced choice:
   re-anchor on 30 Nov and the block opens on mesocycle week 1 but every
   accessory snaps back to the ones trained in October — the exact opposite of
   what rotation is for [H9] — or carry the old anchor and the block opens
   mid-ramp on week 2. So the ramp re-anchors and the rotation does not.
   `mesoStartISO` stays the rotation anchor (mesoAnchor()); this derives the
   ramp anchor from the date. Pure: the block boundary is a constant, not a
   clock read. The legacy maintenance mode owns both anchors, because it has
   no calendar to re-anchor against. */
function rampAnchor(dateISO, rotStartISO) {
  if (rotStartISO && rotStartISO !== HYPER_START) return rotStartISO;
  return HYPER_START;   // one continuous block since v68 — nothing to re-anchor against
}

/* Whole weeks elapsed between two ISO dates. Pure — both dates are inputs,
   never read from the clock — so rotation is exactly reproducible in tests. */
function weeksSince(startISO, todayISO) {
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ty, tm, td] = todayISO.split('-').map(Number);
  // UTC, not local midnight: a daylight-saving change inside the span (the
  // first Sunday of October, mid-block) makes "7 days" 6.96 local days and
  // floor() lands a week early — which silently delayed the volume ramp and
  // the accessory rotation by a week. Calendar days have no DST in UTC.
  const start = Date.UTC(sy, sm - 1, sd);
  const t = Date.UTC(ty, tm - 1, td);
  return Math.max(0, Math.floor((t - start) / (7 * 86400000)));
}
/* Which mesocycle a date falls in, counting from the rotation anchor. 0-based,
   so it doubles as the key ST.picks is stored under. */
function mesoIndex(startISO, dateISO, blockWeeks) {
  return Math.floor(weeksSince(startISO, dateISO) / (blockWeeks || HYPER_MESO_WEEKS));
}
/* Which pool member is "live" for a given date. blockWeeks defaults to
   HYPER_MESO_WEEKS but takes a param so tests can drive it directly.

   `picks` (v70) is the user's own choice for this mesocycle, shaped
   { [mesoIndex]: { [poolName]: exId } }. A pick wins over the computed
   rotation, but only when it names a real member of that pool — a stale pick
   left behind by a pool that has since changed must not be able to schedule
   an exercise the block no longer contains. Falling through to the computed
   value makes that failure invisible and harmless.

   Why a choice at all: the rotation was already correct and already changed
   the exercises, and it did it silently, four weeks at a time, with no moment
   at which the athlete did anything. Being handed the same substitution as a
   decision is not a training difference, it is an adherence one — the same
   honest framing REP_STYLES carries. No citation is offered for it because
   none is being claimed. */
function hyperExId(pool, startISO, todayISO, blockWeeks, picks, poolName) {
  const idx = mesoIndex(startISO, todayISO, blockWeeks);
  if (picks && poolName) {
    const pick = (picks[idx] || {})[poolName];
    if (pick && pool.includes(pick)) return pick;
  }
  return pool[idx % pool.length];
}
/* Resolves a TEMPLATES entry's 'ROTATE:<pool>' sentinels into real exIds for
   a given date, returning the same { title, est, items } shape a plain
   TEMPLATES entry has. Templates with no ROTATE sentinel pass through
   unchanged (mesoStartISO is simply unused), so this is safe to call for
   every tplId, not just hypertrophy ones — see buildSession() in app.js. */
function materializeTemplate(tplId, dateISO, mesoStartISO, picks, ext) {
  const tpl = TEMPLATES[tplId];
  if (!tpl) return null;
  /* v81: the physique programme resolves its own slots — injury status,
     block theme, its own picks. `ext` carries what the legacy four
     arguments never needed; every older caller simply omits it. */
  if (tpl.phys) return materializePhys(tplId, dateISO || PHYS_START, ext && ext.physPicks, ext);
  // Block volume periodisation lives here so the day preview, the warm-up
  // (plannedLoads) and the session itself all agree: +1 set on the first two
  // lifts in week 2, the first four in week 3, everything halved in the
  // deload week [H1][H10]. Non-hyper templates pass through untouched.
  const wk = tpl.hyper ? hyperWeekInBlock(rampAnchor(dateISO, mesoStartISO), dateISO) : 0;
  const deload = tpl.hyper && wk === HYPER_MESO_WEEKS;
  const bump = new Set(tpl.hyper && !deload ? (HYPER_RAMP[wk - 1] || []) : []);
  // Rep style turns over with the exercise rotation, on the rotation anchor.
  const style = tpl.hyper ? repStyleFor(mesoStartISO, dateISO) : null;
  const items = tpl.items.map(([exId, sets, reps], i) => {
    if (typeof exId === 'string' && exId.startsWith('ROTATE:')) {
      const poolName = exId.slice(7);
      exId = hyperExId(HYPER_POOLS[poolName], mesoStartISO, dateISO, null, picks, poolName);
    }
    const n = deload ? Math.max(1, Math.ceil(sets / 2)) : sets + (bump.has(i) ? 1 : 0);
    /* Timed and carry work logs seconds or metres in this column — a
       Copenhagen plank's "30" is half a minute, and adding three to it is
       meaningless. Only real repetitions are restyled. */
    const ex = EXERCISES[exId];
    const r = style && ex && (ex.mode === 'reps' || ex.mode === 'bw') ? styledReps(reps, style) : reps;
    return [exId, n, r];
  });
  return { title: tpl.title, est: tpl.est, items, style: style || null };
}

/* =====================================================================
   THE TIME CAP (v71)
   =====================================================================
   Five 60 min sessions is five hours a week, and the commonest reason a
   session does not happen is not boredom — it is not having an hour. The
   readiness downgrades ('light', 'red') already existed and do not help
   here: they trim sets and load, so a 60 min session keeps all six
   exercises and still takes most of an hour. Nothing in the app converted
   'I have twenty-five minutes' into a session instead of a skip.

   What gets kept is a PREFIX, and that is not laziness about ordering —
   the templates are already written priority-first (HYPER_RAMP bumps items
   0-3, so the first four are the block's priority work by construction).
   Taking from the front is taking the most important work.

   The last exercise that will not fit whole is trimmed to the sets that do
   fit rather than dropped, because two sets of something beat none of it.

   The time model is calibrated against the template's OWN `est` rather
   than against absolute seconds. A raw sum of sets x (work + rest) puts
   hypLowerS at 75 min where the template says 62, because nobody takes the
   full 150 s between every squat set. Scaling the model so the whole
   template equals its stated `est` means the cap is expressed in the same
   minutes the app already promises on the card — if the estimate is
   optimistic, the cap is optimistic in exactly the same proportion, and
   the two can never disagree with each other. */
const SET_WORK_SECS = 40;        // a working set, bar to bar
const EX_SETUP_SECS = 120;       // finding the station, loading, the first setup
const WARMUP_RAMP_SECS = 180;    // exercises carrying `wu` ramp up to the working weight
const TIME_CAPS = [20, 30, 45];  // offered only where they are shorter than the session
function itemSecs(exId, sets) {
  const ex = EXERCISES[exId];
  if (!ex) return 0;
  return EX_SETUP_SECS + (ex.wu ? WARMUP_RAMP_SECS : 0) + sets * (SET_WORK_SECS + (ex.rest || 60));
}
/* Trim a materialised template to fit `mins`. Returns the same shape plus
   `dropped` (names, template order), `trimmed` (each exercise whose sets
   were cut) and `capMins`, so the UI can say exactly what was given up — a
   session that silently contains less than it promised is worse than no cap.

   COVERAGE BEFORE SETS, which is the whole design and was got wrong first
   time. The obvious algorithm — keep whole exercises from the front until
   the budget runs out — is greedy in the wrong dimension: it spends the
   entire budget on full sets of the first lift, so a 30 min leg day came
   out as four squats and four RDLs and a 20 min one as nothing but squats.
   A coach with half an hour does not do that. They do two or three
   movements for two or three sets each, because at short duration what you
   lose by dropping a movement is far more than what you lose by dropping
   its third set.

   So: find the longest PREFIX that fits at a floor of two sets each, then
   spend whatever is left adding sets back one at a time, in template order
   — which is priority order, since HYPER_RAMP bumps items 0-3. Exercises
   past the prefix are dropped and named. The first exercise survives any
   cap, at one set if that is all there is room for: fifteen minutes should
   produce one hard set of the main lift, not an empty session.

   Pure: takes a materialised template, returns a new one. */
const CAP_MIN_SETS = 2;
function fitToMinutes(tpl, mins) {
  if (!tpl) return tpl;
  /* Always the same shape, capped or not. An early return of the bare
     template would hand callers an object with no `dropped` to read. */
  const whole = { title: tpl.title, est: tpl.est, items: tpl.items, style: tpl.style || null, dropped: [], trimmed: [], capMins: null, fullEst: tpl.est, phys: tpl.phys || null };
  if (!mins || !tpl.items.length || mins >= tpl.est) return whole;
  const nameOf = id => (EXERCISES[id] ? EXERCISES[id].name : id);
  const raw = tpl.items.map(([id, sets]) => itemSecs(id, sets));
  const total = raw.reduce((a, b) => a + b, 0);
  if (!total) return whole;
  const scale = (tpl.est * 60) / total;     // the model agrees with the card
  const budget = mins * 60;
  const fixed = i => { const ex = EXERCISES[tpl.items[i][0]] || {}; return (EX_SETUP_SECS + (ex.wu ? WARMUP_RAMP_SECS : 0)) * scale; };
  const per = i => { const ex = EXERCISES[tpl.items[i][0]] || {}; return (SET_WORK_SECS + (ex.rest || 60)) * scale; };
  const floorSets = i => Math.min(tpl.items[i][1], CAP_MIN_SETS);
  // 1. longest prefix that fits at the floor
  let k = 0, spent = 0;
  for (let i = 0; i < tpl.items.length; i++) {
    const cost = fixed(i) + floorSets(i) * per(i);
    if (spent + cost > budget) break;
    spent += cost; k++;
  }
  const sets = [];
  if (k === 0) {   // not even one exercise at the floor — give the main lift what fits
    k = 1;
    const n = Math.max(1, Math.min(tpl.items[0][1], Math.floor((budget - fixed(0)) / per(0))));
    sets.push(n); spent = fixed(0) + n * per(0);
  } else {
    for (let i = 0; i < k; i++) sets.push(floorSets(i));
  }
  // 2. add sets back in priority order while they fit
  let added = true;
  while (added) {
    added = false;
    for (let i = 0; i < k; i++) {
      if (sets[i] >= tpl.items[i][1]) continue;
      if (spent + per(i) > budget) continue;
      sets[i]++; spent += per(i); added = true;
    }
  }
  const items = [], trimmed = [], dropped = [];
  tpl.items.forEach(([exId, full, reps], i) => {
    if (i >= k) { dropped.push(nameOf(exId)); return; }
    /* slice(3) carries a phys item's metadata through the cap (v81); a
       legacy three-element item has nothing there and is unchanged. */
    items.push([exId, sets[i], reps].concat(tpl.items[i].slice(3)));
    if (sets[i] < full) trimmed.push({ name: nameOf(exId), from: full, to: sets[i] });
  });
  return { title: tpl.title, est: Math.max(1, Math.round(spent / 60)), items, style: tpl.style || null, dropped, trimmed, capMins: mins, fullEst: tpl.est, phys: tpl.phys || null };
}

/* =====================================================================
   RESCUING A MISSED SESSION (v71)
   =====================================================================
   Miss a Monday and the session was simply gone. The day-swap has existed
   since v36 but cannot help: swapLockReason() refuses to move a day that is
   already in the past, and correctly so — a swap would put Wednesday's run
   back onto a Monday that has been and gone, where it can never be logged.

   So this is a one-way move, not a swap. The missed day stays missed,
   because that is what happened, and the session is re-planned onto an
   upcoming day that is not already a lift. What was on that day — in this
   block, a run — comes off the plan, and the UI says so plainly rather than
   quietly overwriting it. The result is checked by swapWarnings() like any
   other rearrangement, so moving legs next to the long run still warns. */
const RESCUE_LOOKBACK_DAYS = 3;
/* Lift days just gone with nothing logged against them. `logged(date)` is
   supplied by the app, exactly as swapLockReason() takes it. */
function missedLifts(days, todayISO, logged, lookback) {
  const from = dadd(todayISO, -(lookback || RESCUE_LOOKBACK_DAYS));
  return (days || []).filter(d => d && d.kind === 'lift' && !d.optional
    && d.date >= from && d.date < todayISO && !logged(d.date));
}
/* Where it could go: the soonest day from today on that is not already a
   lift, is not a race, and has nothing logged on it. Returns null when the
   week has no room — in which case the honest answer is that the session is
   gone, and the card does not appear. */
function rescueTarget(days, todayISO, logged) {
  return (days || []).find(d => d && d.date >= todayISO && d.kind !== 'lift'
    && d.kind !== 'race' && !logged(d.date)) || null;
}
/* The week as it would look after the move, for swapWarnings(). */
function rescueWeek(days, fromISO, toISO) {
  const moved = (days || []).find(d => d && d.date === fromISO);
  if (!moved) return days;
  return days.map(d => (d.date === toISO ? { ...moved, date: toISO } : d));
}

/* race-week checklist defaults (editable per race in-app) */
/* Stable ids, not positional index — ST.races[key].checklist is keyed by
   item.id so reordering or inserting an item here can never scramble an
   existing user's checked state the way a plain array-of-strings did. */
const RACE_CHECKLIST = [
  { id: 'kit', text: 'Race kit laid out (shoes, socks, top, shorts, anti-chafe)' },
  { id: 'bib', text: 'Bib collected / registration confirmed' },
  { id: 'breakfast', text: 'Breakfast planned and tested (nothing new on race day)' },
  { id: 'fuel', text: 'Gels / fuel packed (~30-60g carbs per hour)' },
  // [T4] ~90 min event: a modest day-before load is enough, no multi-day protocol
  { id: 'carbs', text: 'Carbs up the day before (~7-10 g/kg — normal meals, more rice/pasta/bread, nothing exotic)' },
  { id: 'hydration', text: 'Hydration plan sorted (course drink stations checked)' },
  { id: 'pacing', text: 'Pacing plan set (check the app\'s projection — start conservative)' },
  { id: 'logistics', text: 'Transport & start-line logistics confirmed' },
  { id: 'taper', text: 'Trust the taper: feeling flat this week is normal and temporary' },
];
const RECOVERY_WEEK = [
  'Day 1-2: walk, eat, sleep. Nothing else — the race is still in your legs.',
  'Day 3: 20 minutes easy mobility or a gentle spin if you feel like moving.',
  'Day 4: optional Recovery workout in the app — light movement, zero grinding.',
  'Day 5-6: easy short jog if the legs feel genuinely fresh; skip guilt-free.',
  'Day 7: normal life resumes. Maintenance mode starts when you\'re ready.',
];

const WHY_SCHEDULE = `**Why this plan?**

The goal is as much muscle as possible, with cardio for fitness and staying lean. Running is retired as a goal — your runs stay in your history, and the treadmill turns up now and then on a Sunday.

**The week**
• **Mon — Upper · Push.** Chest, shoulders and the overhead triceps work, plus abs.
• **Tue — Lower A · Quads.** Squat, a machine quad lift, leg extension, seated leg curl, standing calves.
• **Wed — Rest.** An optional easy spin bike or walk (no running) and the week's mobility session. Skipping the cardio is fine.
• **Thu — Upper · Pull.** Back, rear delts and two curls.
• **Fri — Lower B · Hinge.** Romanian deadlift, single-leg work, leg curl, leg extension, seated calves.
• **Sat — Upper + Arms.** The second chest session, plus curls, triceps, side delts and two ab exercises. The longest day (~75 min).
• **Sun — Intervals.** The week's one hard session, two days from each leg day — a different machine or format every week.

**Why it's shaped like this**
• **Upper body first.** Chest gets ~18 direct sets a week, biceps ~10 and triceps ~8 plus dips, across three upper days — you chose upper-body priority.
• **Legs twice a week.** Quads ~16 and hamstrings ~11 sets, split over two sessions three days apart. One leg day at 8–9 sets was well short of what grows the body's biggest muscles, and splitting the work means each set counts more.
• **A real rest day.** Seven training days on 6–7 hours of sleep was the recovery problem behind tired Thursday legs.
• **Cardio that costs the lifting as little as possible.** Mostly air bike, rower and spin bike, which interfere with muscle growth less than running; a treadmill run about once a block, and a dead-ball circuit now and then. No SkiErg or kettlebell swings — the upper days and Friday's hinge already cover that work.
• **A new Sunday every week, a little harder each time.** About 10% more hard work each loading week and never more than 20%. Reps lengthen each block — 1 min, then 2 min, then 4 min — and once the 45 minutes are full, the rests get shorter and then you aim for about 2% more output than last time on that machine.

**How it progresses**
Blocks of four weeks: three building weeks, then a deload with halved sets and a benchmark test on Saturday. Loads go up when your logged effort (RPE) says the last session was comfortable. The accessory exercises and rep ranges change each block for variety; the main lifts stay, so their progress stays comparable.

**Moving days**
Swap days in the Plan tab when life needs it. The app warns you if a move puts two leg days back to back, or legs next to Sunday's intervals.`;

/* ---- date helpers (local time) ---- */
function dstr(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dadd(iso, days) { const [y, m, dd] = iso.split('-').map(Number); const d = new Date(y, m - 1, dd + days); return dstr(d); }
function today() { return dstr(new Date()); }
/* Calling toLocaleDateString() with an options object builds a fresh Intl
   formatter every time, which is startlingly expensive in bulk: profiling the
   Progress → Log view found 45 ms of a 82 ms render sitting in this one
   function across 346 calls — more than half the cost of the slowest screen in
   the app. One shared formatter, plus a memo keyed on the ISO string, takes it
   to roughly nothing. The memo never needs clearing: a given date always
   formats to the same text, and it is bounded by how many distinct days exist. */
const _DTF = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const _fmtDateMemo = new Map();
function fmtDate(iso) {
  if (!iso) return '—';
  let s = _fmtDateMemo.get(iso);
  if (s === undefined) {
    const [y, m, d] = iso.split('-').map(Number);
    s = _DTF.format(new Date(y, m - 1, d));
    _fmtDateMemo.set(iso, s);
  }
  return s;
}
function daysUntil(iso) { const [y, m, d] = iso.split('-').map(Number); const t = new Date(); const a = new Date(y, m - 1, d); const b = new Date(t.getFullYear(), t.getMonth(), t.getDate()); return Math.round((a - b) / 86400000); }

/* ---- program generation ---- */
/* =====================================================================
   GEELONG TAPER — the final week (Mon 14 → Sun 20 Sep 2026)
   =====================================================================
   Geelong became the A race with eight days to go (Melbourne dropped), so
   the old B-race "mini-taper" turned into a real taper with only one week
   to do it in. The week is shaped by:
   [T1] Bosquet L, Montpetit J, Arvisais D, Mujika I. "Effects of tapering
        on performance: a meta-analysis." Med Sci Sports Exerc 2007;39(8):
        1358-65 — best results from a 41-60% cut in training VOLUME with
        intensity and frequency maintained, over roughly 8-14 days,
        progressive rather than step. ~2-3% performance gain.
   [T2] Mujika I, Padilla S. "Scientific bases for precompetition tapering
        strategies." Med Sci Sports Exerc 2003;35(7):1182-7 — fatigue clears
        faster than fitness fades, and the intensity work is what keeps
        fitness from fading, hence "cut volume, keep intensity".
   [T3] Bosquet L, Berryman N, Dupuy O, et al. "Effect of training cessation
        on muscular performance: a meta-analysis." Scand J Med Sci Sports
        2013;23(3):e140-9 — strength is retained for 2-3 weeks without
        training, so the gym's only job this week is to stay crisp and
        avoid soreness: two short exposures early, then nothing.
   [T4] Burke LM, Hawley JA, Wong SHS, Jeukendrup AE. "Carbohydrates for
        training and competition." J Sports Sci 2011;29(S1):S17-27 — for a
        ~90-minute event a modest load (~7-10 g/kg/day over the final
        24-36 h) is enough; no multi-day supercompensation protocol.

   How the rules land on the calendar:
   • Sun 13 (last day of peak week): long run cut from ~20 km to 12-14 km
     with the final 3 km at goal pace — the first ~40% volume cut [T1],
     and the last touch of race pace at distance [T2].
   • Mon: squat triples + calves (lowerTaperB, 6 sets) — intensity kept,
     volume ~40% of a peak lower day, and no eccentric-heavy single-leg
     work that could leave soreness 6 days out [T1][T3].
   • Tue: bench/pull-up/Pallof (upperTaperA, 10 sets) — last gym session,
     5 days out, no running cost [T3].
   • Wed: sharpener — 5 × 2 min at goal half pace inside an easy run. The
     hard day at about half its usual volume; intensity is the thing the
     taper must keep [T1][T2].
   • Thu: mobility only. "Nothing heavy within 3 days of the race" is the
     rule this app has always used for race week.
   • Fri: 25-30 min easy + strides — frequency maintained, volume cut [T1].
   • Sat: rest or a 15 min shake-out, easy stretch + rollout.
   Running volume Sun 13 → Sat 19 lands near 25-30 km against a ~37 km
   normal week — a 30-40% cut in the final 8 days on top of the shortened
   long run. That is inside the [T1] window given one week, not the
   two-week ideal, and WHY_SCHEDULE says so. Lifting drops to 16 sets from
   a peak of 81 (~80% cut): deeper than the 41-60% band, deliberately —
   with a single week available the race gets priority over the barbell,
   and [T3] says nothing is lost in the gym by doing so.
   Sessions missed in peak week are NOT made up: a missed session eight
   days out is gone, and adding it to the taper is the classic error [T1].
   ===================================================================== */
/* A day-plan → the stored day shape. Shared by every block builder so a
   lift/run/race/mobility/rest day always looks the same in ST.program. Extra
   flags pass through: `optional` (doesn't count against adherence),
   `mobility` (a run day that also carries the week's mobility session). */
function dayFromPlan(date, plan) {
  const day = { date, kind: plan.kind };
  if (plan.kind === 'lift') {
    day.tpl = plan.tpl;
    day.title = plan.title || TEMPLATES[plan.tpl].title;
    if (plan.sub) day.sub = plan.sub;
  } else if (plan.kind === 'race') {
    const r = RACES.find(x => x.key === plan.race);
    day.title = '🏁 ' + r.name;
    /* An A race is the thing the whole block pointed at; a B race is a day
       out on the back of a block that was about something else. Saying "the
       one it was all for" about the 10 km would be the app overclaiming. */
    day.sub = r.tag === 'A race'
      ? r.tag + ' — the one it was all for. Replaces the long run.'
      : r.tag + ' — go and enjoy it. Replaces the long run.';
  } else {
    day.title = plan.title; day.sub = plan.sub;
  }
  if (plan.optional) day.optional = true;
  if (plan.mobility) day.mobility = true;
  if (plan.cardio) { day.cardio = { ...plan.cardio }; if (plan.cardio.stations) day.cardio.stations = plan.cardio.stations.slice(); }
  /* A lift day the user also runs on (the summer block's Tuesday, the
     hypertrophy block's Sunday). The lift is the primary kind because it is
     the part the app drives — templates, progression, the session flow —
     while the run is logged the same way every other run is. Mirrors the
     `mobility` flag, which marks a run day that also carries mobility. */
  if (plan.run) { day.run = true; if (plan.runSub) day.runSub = plan.runSub; }
  return day;
}

function buildRaceBlock() {
  const weeks = [];
  const phases = [
    'Intro — conservative loads', 'Build', 'Build', 'Build — peak load',
    'Geelong taper',
  ];
  // Week 1: partial intro week, Thu Aug 13 – Sun Aug 16 (two conservative sessions)
  weeks.push({
    num: 1, phase: 'Intro — conservative loads', monday: PROGRAM_START,
    days: [
      { date: '2026-08-13', kind: 'lift', tpl: 'lowerA', title: TEMPLATES.lowerA.title },
      { date: '2026-08-14', kind: 'run', title: 'Easy Run', sub: 'Recovery pace' },
      { date: '2026-08-15', kind: 'lift', tpl: 'upperA', title: TEMPLATES.upperA.title },
      { date: '2026-08-16', kind: 'run', title: 'Long Run', sub: '~20 km' },
    ],
  });
  // day plan per week: map dayIndex(0=Mon..6=Sun) → {kind, tpl?, title?}
  const RUN = { 2: { kind: 'run', title: 'Hard Run', sub: 'Intervals / tempo — lifting stays out of the way' }, 4: { kind: 'run', title: 'Easy Run', sub: 'Recovery pace' }, 6: { kind: 'run', title: 'Long Run', sub: '~20 km' } };
  const layouts = [
    /* wk2-4 */ null, null, null,
    /* wk5 — peak week, but its Sunday is already the first taper day (see the
       GEELONG TAPER header): the long run is cut, nothing else changes. */
    { 6: { kind: 'run', title: 'Long Run', sub: '12–14 km easy, last 3 km at goal half pace — the taper starts here, not race pace all the way' } },
    /* wk6 — Geelong taper / race week. Two short lifts early, then nothing. */
    {
      0: { kind: 'lift', tpl: 'lowerTaperB' },
      1: { kind: 'lift', tpl: 'upperTaperA' },
      2: { kind: 'run', title: 'Hard Run', sub: 'Sharpener: 15 min easy → 5 × 2 min at goal half pace / 2 min easy float → 10 min easy (~8 km)' },
      3: { kind: 'mobility', title: 'Mobility only', sub: 'Nothing heavy within 3 days of the race — easy stretch + rollout' },
      4: { kind: 'run', title: 'Easy Run', sub: '25–30 min easy + 4 × 20 s relaxed strides. Short on purpose.' },
      5: { kind: 'mobility', title: 'Rest / shake-out', sub: 'Optional 15 min shake-out + 3 strides, then easy stretch + rollout. Carbs up today.' },
      6: { kind: 'race', race: 'geelong' },
    },
  ];
  // Build weeks: Mon light lower, Tue upper, Thu heavy lower, Sat upper (WHY_SCHEDULE)
  const norm = { 0: { kind: 'lift', tpl: 'lowerA' }, 1: { kind: 'lift', tpl: 'upperA' }, 3: { kind: 'lift', tpl: 'lowerB' }, 5: { kind: 'lift', tpl: 'upperB' } };
  for (let w = 0; w < phases.length; w++) {
    const monday = dadd(WEEK2_MONDAY, w * 7);
    const days = [];
    const layout = layouts[w];
    const raceWeek = !!(layout && Object.values(layout).some(p => p.kind === 'race'));
    for (let i = 0; i < 7; i++) {
      const date = dadd(monday, i);
      // A layout entry always wins (a race replaces the long run, a cut long run
      // replaces the default one); a race week has no default lifts at all.
      const plan = (layout && layout[i]) || (raceWeek ? null : norm[i]) || RUN[i] || { kind: 'rest', title: 'Rest' };
      days.push(dayFromPlan(date, plan));
    }
    weeks.push({ num: w + 2, phase: phases[w], monday, days });
  }
  return weeks;
}

/* =====================================================================
   OFF-SEASON — recovery week + hypertrophy block (post-Geelong)
   =====================================================================
   Geelong (2026-09-20) is the last race until the February 2027 half. The
   weeks between are a dated calendar like the race block, not a free-form
   "maintenance mode": the Plan tab shows them, Home reads them through
   dayFor(), adherence and streaks count them, and (later) days can be
   swapped between each other like any other day.

   • One continuous block, Mon 21 Sep 2026 → Sun 18 Apr 2027 (BLOCK_WEEKS
     = 30), in four-week mesocycles of three loading weeks and a deload.
     HYPER_WEEK is the weekly layout — 5 lifts (four of 60 min, one of
     30 min on Saturday), 2 easy runs, 1 mobility session on the Wednesday
     run day. Templates and the evidence live in the HYPERTROPHY PHASE
     section above; the reasoning for a block this long is in the ONE
     CONTINUOUS BLOCK header.
   ===================================================================== */
/* The post-race recovery week (Mon 21 → Sun 27 Sep) was removed on the user's
   instruction the evening of the Geelong Half: they wanted the block to start
   the next morning. The mitigation is real but partial — block week 1 is the
   lightest week of a mesocycle (HYPER_RAMP adds nothing until week 2), and a
   poor readiness check still downgrades the session on the day. RECOVERY_LAYOUT
   went with it; `recoverySession` and inRecoveryWeek() stay, because the legacy
   free-form maintenance mode has its own recovery week and still uses both. */
const HYPER_START = '2026-09-21';       // Monday of block week 1; also the accessory-rotation anchor
/* Phase label per block week (1-based). phaseKeyFromLabel() maps these to
   PHASE_POLICY: loading weeks → 'hypertrophy', deloads → 'hyperDeload'.
   Kept as the shared labeller; blockPhaseLabel() is the same rule and the
   one the calendar calls. */
function hyperPhaseLabel(weekN) {
  const block = Math.floor((weekN - 1) / HYPER_MESO_WEEKS) + 1;
  const inBlock = ((weekN - 1) % HYPER_MESO_WEEKS) + 1;
  return inBlock === HYPER_MESO_WEEKS ? `Hypertrophy — block ${block} deload` : `Hypertrophy — block ${block} · week ${inBlock}`;
}
const EASY_RUN_SUB = '40–50 min conversational — if you can\'t chat, slow down';
/* =====================================================================
   CONDITIONING (v75, Sunday rebuilt v78) — Wednesday easy, Sunday hard
   =====================================================================
   Set from the athlete's questionnaire (23 Sep 2026): muscle is the
   priority, cardio is for fitness and staying lean; 6–7 h sleep; 8–12k
   steps a day; loves intervals, wants variety; own day only, ≤ 45 min,
   early morning; resting HR 32, highest seen 170. Logs minutes, average
   HR and RPE.

   The evidence it is built on:
   [C1] Wilson JM et al. 2012, J Strength Cond Res 26:2293 — meta-analysis
        of concurrent training: interference with hypertrophy and strength
        grows with endurance frequency and duration, and running interferes
        more than cycling (impact and eccentric damage).
   [C2] Schumann M et al. 2022, Sports Med 52:601 — meta-analysis: adding
        aerobic training did not blunt hypertrophy or maximal strength;
        explosive strength was the casualty.
   [C3] Sabag A et al. 2018, J Sports Sci 36:2472 — HIIT with resistance
        training: no effect on hypertrophy, a small cost to lower-body
        strength. → short sessions, away from the leg days.
   [C4] Little JP et al. 2010, J Physiol 588:1011 — ~10 × 60 s hard improves
        aerobic markers in little time. → the 1-minute reps.
   [C5] Helgerud J et al. 2007, Med Sci Sports Exerc 39:665 — 4 × 4 min at
        90–95% HRmax improved VO2max more than steady work. → the 4-minute
        reps.
   [C6] Hickson RC et al. 1985 — aerobic fitness holds on reduced frequency
        while intensity is kept. → one hard session a week is enough.
   [C7] Nielsen RO et al. 2014, J Orthop Sports Phys Ther 44:739 — novice
        runners: weekly increases above 30% had more distance-related
        injuries than increases under 10%; 10–30% was not clearly worse.
   [C8] Damsted C et al. 2019, J Orthop Sports Phys Ther 49:230 —
        half-marathon preparation: weekly increases of 20–60% had more
        injuries at 21 days than increases under 20%.
   [C9] Damsted C et al. 2018, Int J Sports Phys Ther 13:931 — systematic
        review: the evidence linking load change to injury is limited, so
        these thresholds are guides, not guarantees.
   [C10] Milanović Z et al. 2015, Sports Med 45:1469 — meta-analysis: high-
        intensity interval training improved VO2max more than continuous
        training, across the running and cycling studies pooled. → the
        stimulus is the intensity and the minutes, not the machine, which is
        what lets the machine change every week.

   The week (v77): Mon push · Tue Lower A (quads) · Wed rest · Thu pull ·
   Fri Lower B (hinge) · Sat upper + arms · Sun intervals.
   • Wednesday is the rest day between the two leg days: optional, zone 2,
     non-impact (spin bike, or a walk outside), then the mobility session.
     It does not progress — its job is recovery and aerobic base. No
     running: Wednesday sits between Tuesday's quads and Friday's hinge.
   • Sunday is the one hard session, 48 h from each leg day (Friday hinge,
     Tuesday quads), so its leg cost has cleared either way [C3].

   v78, on request: a new Sunday every week — the machine or format changes
   each Sunday and never repeats a program — on one progression ladder so
   it still gets harder every loading week. SUNDAY_PLAN below.
   • Hard minutes rise ~10% per loading week and never more than 20% on
     the previous loading week [C7][C8][C9] (the injury evidence is from
     running; it is used as the conservative rate for every machine). One
     variable changes a week: reps, rep length, recovery or output.
   • Rep length lengthens by mesocycle — 1 min [C4] → 2 min → 4 min [C5],
     then round again — and the ladder carries on across the change.
   • Deload weeks (every 4th, with the lifting deload) are ~60% of the
     previous week's hard minutes, on the spin bike or rower, and the next
     mesocycle resumes from the last loading week, not the deload.
   • The 45 min cap (12 warm-up + 5 cool-down) stops hard minutes at 16.
     From there each loading week either shortens the recoveries by 15 s a
     rep down to a 1:0.75 work:rest floor, or asks for ~2% more output than
     the last time on that machine at that rep length (logged in watts or
     km/h, so the card can show the number to beat).
   • The machines, and what keeps them from costing the lifting:
     spin bike, air bike and rower carry most of it — concentric, little
     impact [C1]. Treadmill running at most about once a mesocycle: the
     athlete is run-adapted, but running interferes more than cycling [C1].
     Dead-ball slams only as a circuit station. Left out on purpose, and
     confirmed by the athlete: the SkiErg (it trains the lats and triceps
     the three upper days already load) and kettlebell swings (a hinge, two
     days after Friday's hinge session).
   • HR targets are heart-rate reserve (Karvonen) off RHR 32 / max 170:
     easy 60–70% HRR, hard 85–95% HRR. 170 is the highest seen, not a tested
     max — if it is exceeded the targets move up. Reps under 4 min are
     judged on RPE because a watch lags on short efforts.
   ===================================================================== */
const CARDIO_HR = { rest: 32, max: 170, easy: [115, 128], hard: [150, 163] };
const CARDIO_MAX_MINS = 45;
const CARDIO_WARMUP_MINS = 12;   // early-morning training: a longer warm-up than usual
const CARDIO_COOLDOWN_MINS = 5;
const HR_EASY = `HR ${CARDIO_HR.easy[0]}–${CARDIO_HR.easy[1]}`;
const HR_HARD = `HR ${CARDIO_HR.hard[0]}–${CARDIO_HR.hard[1]}`;
/* Wednesday (v78): the same every week — spin bike by default, a walk
   outside as the alternative. No running, no incline walking (loaded
   calves and glutes between the leg days) and no rower (back, before
   Thursday's pull). */
const CARDIO_EASY = { machine: 'Spin bike (or a walk outside)', how: 'Easy spin bike, or a walk outside' };
/* The Sunday machines. `unit` is what the athlete logs as output (the
   number the next session on that machine tries to beat); `easy` is what
   the recovery between reps is on that machine. */
const SUNDAY_MACHINES = {
  airbike: { name: 'Air bike', unit: 'W', easy: 'easy pedal' },
  spin: { name: 'Spin bike', unit: 'W', easy: 'easy pedal' },
  rower: { name: 'Rower', unit: 'W', easy: 'easy paddle' },
  treadmill: { name: 'Treadmill run, 1% incline', unit: 'km/h', easy: 'walk' },
  slams: { name: 'Dead-ball slams', unit: null, easy: 'walk' },
};
/* Sunday, one entry per block week (index 0 = week 1). on/off are seconds
   per rep and between reps. `m` is the machine list: one machine; a relay
   (`fmt: 'relay'`, alternating machines rep by rep); or a circuit
   (`fmt: 'circuit'`, each machine a station, round after round). `step` is
   what changed on the loading week before:
     start · reps (+1 rep) · length (new rep length for the mesocycle) ·
     recovery (−15 s rest) · output (~2% more than last time) · deload.
   Hard minutes: 8 9 10 | 6 | 12 14 14 | 8 | 16 16 16 | 10 | then 16 with
   10-minute deloads. 16 is the 45 min cap at the 1:0.75 floor for every
   rep length (16 × 1 min / 45 s, 8 × 2 min / 90 s, 4 × 4 min / 3 min).
   No two Sundays are the same program, and no Sunday repeats the machine
   of the Sunday before. */
const SUNDAY_PLAN = [
  // mesocycle 1 — 1 min reps [C4]
  { m: ['airbike'], reps: 8, on: 60, off: 60, step: 'start' },
  { m: ['rower'], reps: 9, on: 60, off: 60, step: 'reps' },
  { m: ['airbike', 'rower'], fmt: 'relay', reps: 10, on: 60, off: 60, step: 'reps' },
  { m: ['spin'], reps: 6, on: 60, off: 60, step: 'deload' },
  // mesocycle 2 — 2 min reps
  { m: ['rower'], reps: 6, on: 120, off: 120, step: 'length' },
  { m: ['treadmill'], reps: 7, on: 120, off: 120, step: 'reps' },
  { m: ['airbike', 'spin'], fmt: 'relay', reps: 7, on: 120, off: 105, step: 'recovery' },  // 8 × 2 min no longer fits in 45 min
  { m: ['spin'], reps: 4, on: 120, off: 105, step: 'deload' },
  // mesocycle 3 — 4 min reps [C5]; hard minutes reach the cap
  { m: ['rower'], reps: 4, on: 240, off: 240, step: 'length' },
  { m: ['treadmill'], reps: 4, on: 240, off: 225, step: 'recovery' },
  { m: ['airbike'], reps: 4, on: 240, off: 210, step: 'recovery' },
  { m: ['spin'], reps: 5, on: 120, off: 105, step: 'deload' },
  // mesocycle 4 — 1 min reps, already at the 1:0.75 floor → output
  { m: ['airbike', 'slams', 'rower', 'spin'], fmt: 'circuit', reps: 16, on: 60, off: 45, step: 'length' },
  { m: ['rower'], reps: 16, on: 60, off: 45, step: 'output' },
  { m: ['airbike'], reps: 16, on: 60, off: 45, step: 'output' },
  { m: ['spin'], reps: 10, on: 60, off: 45, step: 'deload' },
  // mesocycle 5 — 2 min reps at the floor → output
  { m: ['treadmill'], reps: 8, on: 120, off: 90, step: 'length' },
  { m: ['rower', 'spin'], fmt: 'relay', reps: 8, on: 120, off: 90, step: 'output' },
  { m: ['airbike'], reps: 8, on: 120, off: 90, step: 'output' },
  { m: ['spin'], reps: 5, on: 120, off: 90, step: 'deload' },
  // mesocycle 6 — 4 min reps: picks up the recoveries where block 3 left them
  { m: ['rower'], reps: 4, on: 240, off: 210, step: 'length' },
  { m: ['spin'], reps: 4, on: 240, off: 195, step: 'recovery' },
  { m: ['treadmill'], reps: 4, on: 240, off: 180, step: 'recovery' },
  { m: ['rower'], reps: 5, on: 120, off: 90, step: 'deload' },
  // mesocycle 7 — 1 min reps → output
  { m: ['rower', 'slams', 'spin', 'airbike'], fmt: 'circuit', reps: 16, on: 60, off: 45, step: 'length' },
  { m: ['spin'], reps: 16, on: 60, off: 45, step: 'output' },
  { m: ['airbike', 'spin'], fmt: 'relay', reps: 16, on: 60, off: 45, step: 'output' },
  { m: ['rower'], reps: 10, on: 60, off: 45, step: 'deload' },
  // mesocycle 8 (block weeks 29–30) — 2 min reps → output
  { m: ['airbike', 'rower'], fmt: 'relay', reps: 8, on: 120, off: 90, step: 'length' },
  { m: ['spin'], reps: 8, on: 120, off: 90, step: 'output' },
];
const OUTPUT_STEP = 0.02;        // ~2% more than last time on an output week
function fmtDur(sec) {
  if (sec < 60) return `${sec} s`;
  if (sec % 60 === 0) return `${sec / 60} min`;
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
/* Session length: warm-up + reps + the rests between them + cool-down. The
   rest after the last rep is the start of the cool-down, not extra time. */
function hiitMins(r) {
  return CARDIO_WARMUP_MINS + CARDIO_COOLDOWN_MINS + Math.round((r.reps * r.on + (r.reps - 1) * r.off) / 60);
}
/* Minutes of hard work in a session — what the ladder progresses. */
function hiitHardMins(r) { return r.reps * r.on / 60; }
function sundayEntry(n) { return SUNDAY_PLAN[Math.min(Math.max(n, 1), SUNDAY_PLAN.length) - 1]; }
/* Minutes of work a session puts on one machine (relay reps alternate
   machines; circuit reps go round the stations). */
function machineMins(r, key) {
  const k = r.m.length;
  let reps = 0;
  for (let i = 0; i < r.reps; i++) if (r.m[i % k] === key) reps++;
  return reps * r.on / 60;
}
/* Effort cue by rep length: shorter reps run harder; 4 min reps are long
   enough to judge on heart rate. */
function hiitTarget(r) {
  if (r.fmt === 'circuit') return 'RPE 8 · the same effort every round';
  if (r.on <= 60) return 'RPE 9 · hard, but the same on every rep';
  if (r.on <= 120) return 'RPE 8–9';
  return `${HR_HARD} · RPE 8`;
}
const SUNDAY_STEP_TEXT = {
  start: 'First session of the block: find the effort that matches the target and log your output.',
  reps: 'One more rep than last week.',
  length: 'New mesocycle, new rep length — the same hard minutes or a little more.',
  recovery: 'Rests 15 s shorter than last week.',
  output: `About ${Math.round(OUTPUT_STEP * 100)}% more output than last time on this machine. Repeat last time's number instead if that session went above RPE 9 or ${CARDIO_HR.hard[1]} bpm.`,
  deload: 'Deload: about 60% of last week\'s hard work, at the same effort.',
};
/* The day plan for one cardio slot ('easy' | 'hiit') in block week `n`. */
function cardioPlan(type, n) {
  const deload = (n - 1) % HYPER_MESO_WEEKS === HYPER_MESO_WEEKS - 1;
  if (type === 'easy') {
    const mins = deload ? '30' : '35–40';
    /* `optional` (v77): it is the rest day, so skipping the spin is the plan
       working, not a miss — adherence excludes it and the streak bridges it. */
    return {
      kind: 'cardio', mobility: true, optional: true,
      title: `Rest · optional easy cardio + mobility`,
      sub: `Rest day. If you want to move: ${CARDIO_EASY.how.toLowerCase()} · ${mins} min at ${HR_EASY} (RPE 3–4), nose-breathing easy · then the week's mobility session. It helps Sunday's session and your recovery between the leg days; skipping it is fine.`,
      cardio: { type: 'easy', machine: CARDIO_EASY.machine, mins: deload ? 30 : 40, main: `${CARDIO_EASY.how}, ${mins} min`, target: `${HR_EASY} · RPE 3–4` },
    };
  }
  const r = sundayEntry(n);
  const names = r.m.map(k => SUNDAY_MACHINES[k].name);
  const one = r.m.length === 1 ? SUNDAY_MACHINES[r.m[0]] : null;
  let title, main;
  if (r.fmt === 'circuit') {
    const rounds = r.reps / r.m.length;
    title = 'Intervals · circuit';
    main = `${rounds} round${rounds === 1 ? '' : 's'} × ${r.m.length} stations, ${fmtDur(r.on)} each / ${fmtDur(r.off)} to change: ${names.join(' → ')}`;
  } else if (r.fmt === 'relay') {
    title = `Intervals · ${names.join(' / ')} relay`;
    main = `${r.reps} × ${fmtDur(r.on)} / ${fmtDur(r.off)} easy, alternating ${names.join(' and ')}`;
  } else {
    title = `Intervals · ${one.name.replace(/, .*/, '')}`;
    main = `${r.reps} × ${fmtDur(r.on)} hard / ${fmtDur(r.off)} ${one.easy}`;
  }
  const target = hiitTarget(r);
  const notes = [];
  if (r.m.includes('slams')) notes.push('Slams: brace, full extension overhead, let the ball do the work on the way down.');
  return {
    kind: 'cardio',
    title,
    sub: `${CARDIO_WARMUP_MINS} min warm-up (easy on the first machine, then 3 × 20 s pick-ups) → ${main} (${target}) → ${CARDIO_COOLDOWN_MINS} min easy. ${SUNDAY_STEP_TEXT[r.step]}${notes.length ? ' ' + notes.join(' ') : ''}`,
    cardio: {
      type: 'hiit', machine: names.join(' · '), machines: r.m.slice(), fmt: r.fmt || 'single',
      reps: r.reps, repSec: r.on, restSec: r.off,
      hardMins: hiitHardMins(r), step: r.step, outputUp: r.step === 'output' ? OUTPUT_STEP : 0,
      unit: one ? one.unit : null,
      mins: hiitMins(r), main, target,
    },
  };
}
const HYPER_WEEK = {
  /* v80: upper / lower / upper / rest / lower / upper + arms / intervals.
     The two leg days are three days apart and never back to back; Sunday's
     intervals sit two days from each (48 h — separation of 24 h or more
     leaves little interference [H11]); Thursday is the week's rest day,
     with an optional easy spin. v77–v79 had the rest day on Wednesday and
     Pull on Thursday; swapped on request from the week of 26 Oct 2026
     (PULL_WEDNESDAY_FROM). See the TWO LEG DAYS note in TEMPLATES. */
  0: { kind: 'lift', tpl: 'hypPush' },
  1: { kind: 'lift', tpl: 'hypLowerQ' },
  2: { kind: 'lift', tpl: 'hypPull' },
  /* Thursday: rest, with an optional easy spin and the week's mobility.
     Built by cardioPlan() each week — see the CONDITIONING header. */
  3: cardioPlan('easy', 1),
  4: { kind: 'lift', tpl: 'hypLowerH' },
  5: { kind: 'lift', tpl: 'hypUpperArms' },
  6: cardioPlan('hiit', 1),
};
/* =====================================================================
   ONE CONTINUOUS BLOCK (v68)
   =====================================================================
   The calendar used to be four things in a row: a nine-week hypertrophy
   block, a twelve-week summer block where running took over and lifting
   dropped to four days, a transition week to prepare for it, and an
   eight-week post-race block. The user has decided not to switch to a
   running programme, so all of that collapses into one block running the
   same five-day split from 21 Sep 2026 to 18 Apr 2027 — thirty weeks.

   What extending a block this long actually needs, and what it does not:

   • Mesocycle rhythm stays: three loading weeks then a deload, indefinitely.
     [H10] found a mid-programme deload neither helped nor hurt growth over
     nine weeks, so this is fatigue management rather than a growth tool, and
     it is not claimed as one. Over thirty weeks it matters more than it did
     over nine.
   • Overload comes from LOAD, not from ratcheting volume. Weekly sets stay
     in [H1]'s productive band and nextPrescription() raises weight against
     logged RPE [H4]. Adding sets month after month would run past the point
     where the dose-response flattens and only fatigue keeps climbing.
   • Selection keeps rotating every mesocycle [H9]. With pools three to five
     deep an exercise returns after twelve to twenty weeks, which over this
     span is variation, not repetition.
   • Rep ranges now turn over with the mesocycle (REP_STYLES, v70), and the
     reasoning there is deliberately not a hypertrophy claim — [H3] still
     says the ranges are equivalent for growth. That equivalence is exactly
     what makes the variation free, and free variation is worth having when
     the block runs for eight months. See the REP_STYLES header.

   There is no race on the calendar any more (v69), which is what v70's
   benchmark day answers: thirty weeks with nothing dated on them is thirty
   weeks in which the only feedback is the bar, and the bar stops moving
   weekly long before the block ends. The deload week's Saturday tests a
   press, a pull and the trunk at a fixed load, so there is always a
   measurement four weeks out.
   ===================================================================== */
const PULL_WEDNESDAY_FROM = '2026-10-26';  // v80: first week with Pull on Wednesday, rest on Thursday
const BLOCK_WEEKS = 30;                 // 21 Sep 2026 → Sun 18 Apr 2027
function blockPhaseLabel(weekN) {
  const block = Math.floor((weekN - 1) / HYPER_MESO_WEEKS) + 1;
  const inBlock = ((weekN - 1) % HYPER_MESO_WEEKS) + 1;
  return inBlock === HYPER_MESO_WEEKS
    ? `Hypertrophy — block ${block} deload`
    : `Hypertrophy — block ${block} · week ${inBlock}`;
}
/* Race week: the two 60 min upper days stay because they do not touch the
   legs, the leg day and the second upper day give way to the short session
   and mobility, and nothing heavy lands after the Wednesday. */
function raceWeekLayout(raceKey) {
  return {
    0: { kind: 'lift', tpl: 'hypPush' },
    1: { kind: 'run', title: 'Easy Run', sub: '30–40 min conversational' },
    2: { kind: 'lift', tpl: 'hypArms', sub: 'Last lift of the week — nothing heavy from here.' },
    3: { kind: 'mobility', title: 'Mobility only', sub: 'Easy stretch and rollout. Legs stay fresh.', mobility: true },
    4: { kind: 'run', title: 'Easy Run', sub: '25–30 min easy + 4 × 20 s relaxed strides. Short on purpose.' },
    5: { kind: 'rest', title: 'Rest / shake-out', sub: 'Optional 15 min shake-out + 3 strides. Feet up.' },
    6: { kind: 'race', race: raceKey },
  };
}
/* The deload week differs from an ordinary week by one day: Saturday's 30 min
   arms session gives way to the benchmark. Everything else — the four 60 min
   sessions and the two runs — is untouched, and materializeTemplate() is
   already halving their sets, so this costs no training volume. Arms are the
   session to give up because they are the one whose muscles the three other
   upper days already hit, and because it is the slot that is already short. */
function deloadWeekLayout() {
  return Object.assign({}, HYPER_WEEK, {
    5: {
      kind: 'lift', tpl: 'hypBench',
      sub: 'Deload week — fresh enough to test. Same loads as last time; the reps are the score.',
    },
  });
}
function buildOffseason(raceISO, raceKey) {
  const weeks = [];
  for (let n = 1; n <= BLOCK_WEEKS; n++) {
    const monday = dadd(HYPER_START, (n - 1) * 7);
    const isRaceWeek = !!raceISO && raceISO >= monday && raceISO <= dadd(monday, 6);
    const isDeload = n % HYPER_MESO_WEEKS === 0;
    const base = isRaceWeek ? raceWeekLayout(raceKey) : (isDeload ? deloadWeekLayout() : HYPER_WEEK);
    /* The cardio days change every week (machine, reps, deload), so they
       come from cardioPlan() rather than the fixed layout. Race week keeps
       its own days. */
    let layout = isRaceWeek ? base : Object.assign({}, base, { 3: cardioPlan('easy', n), 6: cardioPlan('hiit', n) });
    /* Weeks before v80 keep Wednesday rest / Thursday Pull — the order they
       were lived in, so history and adherence read as they happened. */
    if (!isRaceWeek && monday < PULL_WEDNESDAY_FROM) layout = Object.assign({}, layout, { 2: layout[3], 3: layout[2] });
    weeks.push({
      phase: isRaceWeek ? 'Race week — 10 km, and a lighter week' : blockPhaseLabel(n),
      monday,
      days: Array.from({ length: 7 }, (_, i) => dayFromPlan(dadd(monday, i), layout[i] || { kind: 'rest', title: 'Rest' })),
    });
  }
  return weeks;
}

/* =====================================================================
   PLAN OVERRIDES — swapping two days of the same week
   =====================================================================
   The generated calendar (ST.program) is never edited in place: migrations
   rebuild it, and an edit would be lost. A swap is stored as
   ST.planOverrides[date] = dayPlan, applied on read by applyOverrides()
   (app.js planWeeks()/dayFor()), so every consumer sees the same moved
   day. All of this is pure so tools/test-progression.js can drive it. */
function applyOverrides(weeks, overrides) {
  if (!overrides || !Object.keys(overrides).length) return weeks;
  return weeks.map(w => ({ ...w, days: w.days.map(d => overrides[d.date] ? { ...overrides[d.date], date: d.date } : d) }));
}
/* A template is "lower-body" when at least half its real exercises are —
   the rules below care about leg fatigue before key runs, not upper work. */
function isLowerTpl(tplId) {
  const tpl = TEMPLATES[tplId]; if (!tpl) return false;
  const ids = tpl.items.map(i => i[0]).filter(id => EXERCISES[id]);
  const lower = ids.filter(id => EXERCISES[id].group === 'lower').length;
  return lower > 0 && lower * 2 >= ids.length;
}
/* The two overrides a swap produces: each day's plan moves to the other's
   date. Symmetric (swap(a,b) ≡ swap(b,a)) and self-inverse. */
function swapDays(dayA, dayB) {
  const strip = d => { const c = { ...d }; delete c.date; return c; };
  return { [dayA.date]: { ...strip(dayB), date: dayA.date }, [dayB.date]: { ...strip(dayA), date: dayB.date } };
}
/* Why a day can't be moved, or null. `logged(date)` is supplied by the app
   (a session, a run, or a routine already on that date). */
function swapLockReason(day, todayISO, logged) {
  if (!day) return 'not on the plan';
  if (day.kind === 'race') return 'race day stays put';
  if (day.date < todayISO) return 'already gone';
  if (logged && logged(day.date)) return 'already logged';
  return null;
}
/* Same plan? Field-wise, so key order and a differing `date` don't matter. */
function samePlan(a, b) {
  if (!a || !b) return a === b;
  for (const k of ['kind', 'tpl', 'title', 'sub', 'optional', 'mobility', 'moved']) if ((a[k] || null) !== (b[k] || null)) return false;
  if (JSON.stringify(a.cardio || null) !== JSON.stringify(b.cardio || null)) return false;
  return true;
}
/* Warnings — never blocks — for a week as it would look after a swap, from
   the rules WHY_SCHEDULE spells out: legs fresh for the key runs, no
   back-to-back lower days, an easy day between hard and long. */
function swapWarnings(days) {
  const out = [];
  const isRun = d => !!d && (d.kind === 'run' || d.kind === 'race');
  const rt = d => isRun(d) ? runType(d) : null;
  const lower = d => !!d && d.kind === 'lift' && isLowerTpl(d.tpl);
  for (let i = 0; i < days.length; i++) {
    const d = days[i], next = days[i + 1], next2 = days[i + 2];
    if (lower(d) && isRun(next) && (rt(next) === 'hard' || rt(next) === 'long' || rt(next) === 'race')) {
      out.push(`${d.title} lands the day before a ${rt(next)} run — fresh leg fatigue goes straight into a key run.`);
    } else if (lower(d) && isRun(next2) && rt(next2) === 'long') {
      out.push(`${d.title} sits within 48 h of the long run.`);
    }
    if (lower(d) && lower(next)) out.push(`Two lower-body days back to back (${d.title}, ${next.title}) — the second one will be compromised.`);
    /* v77: Sunday's intervals sit two days from each leg day on purpose [C3]. */
    const hiit = x => !!x && x.kind === 'cardio' && !!x.cardio && x.cardio.type === 'hiit';
    if (hiit(d) && lower(next)) out.push(`${d.title} lands the day before ${next.title} — hard intervals cost the leg session that follows them.`);
    if (lower(d) && hiit(next)) out.push(`${next.title} comes the day after ${d.title} — tired legs make for poor intervals.`);
    if (isRun(d) && rt(d) === 'hard' && isRun(next) && rt(next) === 'long') out.push('Hard run straight into the long run — no easy day between them.');
  }
  if (days.some(d => d && d.kind === 'race')) out.push('This is race week — the taper is deliberate. Move things only if life forces it.');
  return out;
}

/* The whole calendar, numbered continuously. ST.program stores the result
   (see the migrations in app.js), so any change here needs a migration
   that rebuilds it — sessions/runs/routines are keyed by date and survive. */
/* =====================================================================
   DATED EXCEPTIONS
   =====================================================================
   One-off changes to specific days, keyed by ISO date and applied as the last
   step of buildProgram(), so they override whatever block that date falls in.

   This is deliberately NOT the weekly layout. A "just this week" change made
   by editing HYPER_WEEK silently becomes the template for every week after
   it — which is how a temporary adjustment turns into a programme nobody
   chose. Entries here expire by being in the past: the plan reverts on its
   own the following Monday, with nothing to remember to undo.

   The app's own day-swap (planOverrides, v36) does the same job from the Plan
   tab and is the right tool when you have the phone in your hand. This exists
   because a change requested here has to reach the device through the code.
   ===================================================================== */
const DAY_OVERRIDES = {
  /* Week of 21 Sep 2026, on request: start the block on the Tuesday instead
     of the Monday, upper body on that first day, and no leg work this week.
     Wednesday's run, Friday's pull, Saturday's arms and Sunday's run are the
     week as generated. */
  '2026-09-21': { kind: 'rest', title: 'Rest — block starts tomorrow', sub: 'Pushed back a day on request. Nothing to log today.' },
  '2026-09-22': { kind: 'lift', tpl: 'hypPush' },
  /* Thursday is the block's only leg day, so skipping legs frees it rather
     than emptying it: it takes the Pull session that Monday's shift displaced.
     Four lifts this week, none of them legs. */
  '2026-09-24': { kind: 'lift', tpl: 'hypPull' },
  /* v77 moved the week to two leg days, starting Mon 28 Sep. This week was
     already half lived when it did, so its last two lifts stay the sessions
     the athlete was expecting — Upper on Friday, Arms & Core on Saturday —
     and the "no legs this week" request above still holds. */
  '2026-09-25': { kind: 'lift', tpl: 'hypUpper' },
  '2026-09-26': { kind: 'lift', tpl: 'hypArms' },
};
function applyDayOverrides(weeks) {
  const dates = Object.keys(DAY_OVERRIDES);
  if (!dates.length) return weeks;
  return weeks.map(w => ({
    ...w,
    days: w.days.map(d => (DAY_OVERRIDES[d.date] ? dayFromPlan(d.date, DAY_OVERRIDES[d.date]) : d)),
  }));
}
/* The calendar as it was before v81: the race block and the thirty-week
   hypertrophy block. Still built in full, because the weeks already lived
   come from it — and still exported, because the tests that pin that
   calendar down should keep pinning it down. */
function buildLegacyProgram() {
  const weeks = applyDayOverrides(
    buildRaceBlock().concat(buildOffseason(null, null))
  );
  weeks.forEach((w, i) => { w.num = i + 1; });
  return { startDate: PROGRAM_START, weeks };
}
/* v81: everything up to Sun 29 Nov 2026 is the legacy calendar exactly as
   it was lived; from Mon 30 Nov it is the physique programme. The one day
   changed in the past-facing half is that last Sunday (PHYS_BRIDGE). */
function buildProgram() {
  const lived = buildLegacyProgram().weeks.filter(w => w.days[0].date < PHYS_START).map(w => ({
    ...w, days: w.days.map(d => (d.date === PHYS_BRIDGE.date ? dayFromPlan(d.date, PHYS_BRIDGE.plan) : d)),
  }));
  const weeks = lived.concat(buildPhysique());
  weeks.forEach((w, i) => { w.num = i + 1; });
  return { startDate: PROGRAM_START, weeks };
}

/* =====================================================================
   PER-MUSCLE WEEKLY VOLUME (v42)
   =====================================================================
   The block prescribes from [H1] (weekly hard sets drive hypertrophy) and
   [H2] (≥2×/week per muscle), cites both, and until now gave no way to see
   whether a week actually delivered either. Progress had total tonnage and
   e1RM trajectories — both strength measures. This is the hypertrophy one.

   Counted from what was LOGGED, not from what was planned: a prescribed set
   that never happened is not volume. The convention is the one
   buildStretchRoutine() has always used — a completed set credits every
   muscle its exercise is tagged with, so a bench press counts once for chest
   and once for shoulders. That is why the pressing and pulling muscles read
   high in any such table, and the UI says so rather than quietly
   double-counting. Note the other half of that convention: MUSCLE_MAP tags
   DIRECT work only, so bench carries no triceps tag and rows carry no biceps
   tag — the arm numbers here understate what the arms actually did, which is
   the same caveat the block's own ≥13-set target carries.
   Pure: sessions and dates are arguments, never read from
   ST or the clock, so tools/test-progression.js can drive fixtures.
   ===================================================================== */
function setsByMuscle(sessions, fromISO, toISO) {
  const out = {};
  for (const s of sessions || []) {
    if (!s || s.status !== 'done' || s.date < fromISO || s.date > toISO) continue;
    for (const e of (s.exercises || [])) {
      const done = (e.sets || []).filter(x => x.done).length;
      if (!done) continue;
      for (const m of (MUSCLE_MAP[e.exId] || [])) out[m] = (out[m] || 0) + done;
    }
  }
  return out;
}
/* Same window, same credit rule, but kilograms moved — total tonnage hides
   whether chest specifically is doing more work than it was in October.
   Bodyweight and timed work carries no load, so it contributes sets but no
   tonnage; that is honest rather than a gap. */
function tonnageByMuscle(sessions, fromISO, toISO) {
  const out = {};
  for (const s of sessions || []) {
    if (!s || s.status !== 'done' || s.date < fromISO || s.date > toISO) continue;
    for (const e of (s.exercises || [])) {
      const ex = EXERCISES[e.exId];
      if (!ex || ex.mode !== 'reps') continue;
      let v = 0;
      for (const t of (e.sets || []).filter(x => x.done)) v += (t.weight || 0) * (t.reps || 0) * (ex.perSide ? 2 : 1);
      if (!v) continue;
      for (const m of (MUSCLE_MAP[e.exId] || [])) out[m] = (out[m] || 0) + v;
    }
  }
  return out;
}
/* What the plan asked for over the same window, so logged volume has
   something to be measured against. Materialised, so the ramp and the
   deload are included rather than the flat template numbers. */
function plannedSetsByMuscle(weeks, fromISO, toISO, mesoStartISO) {
  const out = {};
  for (const w of weeks || []) {
    for (const d of w.days) {
      if (d.kind !== 'lift' || d.date < fromISO || d.date > toISO) continue;
      const tpl = materializeTemplate(d.tpl, d.date, mesoStartISO);
      if (!tpl) continue;
      for (const [exId, sets] of tpl.items) for (const m of (MUSCLE_MAP[exId] || [])) out[m] = (out[m] || 0) + sets;
    }
  }
  return out;
}
/* =====================================================================
   BODYWEIGHT (v43)
   =====================================================================
   One number, weekly, and deliberately nothing else. No waist or other
   measurements — the user declined them, so there is no "measurements"
   section here implying more fields are coming. Nothing is derived from it
   either: no BMI, no body-fat estimate, no calorie maths, no judgement about
   whether the block is "working". The app cannot see what it would need to
   see to say any of that, and a training app quietly grading someone's body
   is not a feature.

   What it does do is smooth: a single morning's number is mostly water and
   dinner, so the series carries a trailing mean and the UI leads with that.
   ===================================================================== */
const WEIGHT_AVG_OVER = 4;   // entries, not days — weekly logging makes this about a month
function weightSeries(weights) {
  const w = weights || {};
  const dates = Object.keys(w).filter(d => typeof w[d] === 'number' && w[d] > 0).sort();
  return dates.map((d, i) => {
    const win = dates.slice(Math.max(0, i - WEIGHT_AVG_OVER + 1), i + 1).map(x => w[x]);
    return { date: d, kg: w[d], avg: win.reduce((a, b) => a + b, 0) / win.length };
  });
}
/* Whole days since the last entry, or null when there are none. Used only to
   decide whether to offer the prompt — never to score a streak or chase. */
function daysSinceWeight(weights, todayISO) {
  const s = weightSeries(weights);
  if (!s.length) return null;
  return Math.round((Date.parse(todayISO) - Date.parse(s[s.length - 1].date)) / 86400000);
}

/* =====================================================================
   STREAKS (v45)
   =====================================================================
   A streak counts days you trained, and a day the PLAN gave you off bridges
   it rather than breaking it. Before v45 only trained days bridged, and once
   the block gained a scheduled Saturday off (v39) a streak longer than six
   days became arithmetically impossible — it reset every week. A streak you
   cannot build is worse than none.
   A rest day bridges but does not count: the number is still days trained.
   A day you were meant to train and didn't still breaks it, which is the
   part that carries any meaning.
   Pure, so the rule is testable without app state: `trained` is a Set of ISO
   dates, `plannedOff(d)` answers whether the plan gave that day off.
   ===================================================================== */
/* GRACE (v71). A streak that snaps on the first missed day is the mechanic
   that makes people stop opening the app altogether: the run is over, so
   there is nothing left to protect, so why train today. One missed training
   day per STREAK_GRACE_DAYS is forgiven — the day still does not COUNT
   toward the number, it just does not end the run.

   Deliberately one, and deliberately rate-limited rather than a pool: two
   misses back to back need two graces inside a day of each other, the
   second is refused, and the streak ends. Missing a day is survivable;
   stopping is not, and a streak that survives anything measures nothing.

   `graceDays` is a parameter with no default so every existing caller keeps
   the old behaviour exactly, and the tests written against it stay valid. */
const STREAK_GRACE_DAYS = 14;
function streakCount(trained, plannedOff, todayISO, graceDays) {
  const alive = d => trained.has(d) || !!plannedOff(d);
  let d = todayISO;
  // Today not logged yet doesn't break it — the day isn't over.
  if (!alive(d)) d = dadd(d, -1);
  let n = 0, guard = 0, lastGrace = null;
  while (guard++ < 500) {
    if (alive(d)) { if (trained.has(d)) n++; d = dadd(d, -1); continue; }
    if (!graceDays || n === 0) break;          // nothing started yet is not a streak to save
    if (lastGrace && daysApart(d, lastGrace) < graceDays) break;
    lastGrace = d;                              // forgiven, but never counted
    d = dadd(d, -1);
  }
  return n;
}
function longestStreakCount(trained, plannedOff, todayISO, graceDays) {
  const all = [...trained].sort();
  if (!all.length) return 0;
  let best = 0, cur = 0, d = all[0], guard = 0, lastGrace = null;
  while (d <= todayISO && guard++ < 3000) {
    if (trained.has(d)) { cur++; if (cur > best) best = cur; }
    else if (!plannedOff(d)) {
      if (graceDays && cur > 0 && !(lastGrace && daysApart(d, lastGrace) < graceDays)) lastGrace = d;
      else { cur = 0; lastGrace = null; }
    }
    d = dadd(d, 1);
  }
  return best;
}
/* Whole days between two ISO dates, order-independent. UTC for the same
   reason weeksSince() uses it: a DST change inside the span otherwise makes
   fourteen days measure 13.96 and the grace refresh a day early. */
function daysApart(a, b) {
  const [ay, am, ad] = a.split('-').map(Number), [by, bm, bd] = b.split('-').map(Number);
  return Math.abs(Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86400000));
}

/* =====================================================================
   PROXIMITY TO FAILURE (v48)
   =====================================================================
   [H4] (Robinson 2024, proximity to failure × hypertrophy meta-regressions)
   is in this file's evidence base and drives every rpe target in EXERCISES,
   and until now the app never told the user whether they were getting there.
   Sets quietly drifting to RPE 6-7 is the most common reason a block that
   looks right on paper does not deliver, and it is invisible without this.

   Only sets on exercises that CARRY an rpe target count. Plyometrics, carries
   and planks are prescribed with rpe: null on purpose — they are not meant to
   be taken near failure, and counting them would drag the share down for
   doing exactly what the plan asked.
   ===================================================================== */
const HARD_SET_RPE = 8;
function hardSetShare(sessions, fromISO, toISO, minRpe) {
  const floor = minRpe || HARD_SET_RPE;
  let working = 0, hard = 0;
  for (const s of sessions || []) {
    if (!s || s.status !== 'done' || s.date < fromISO || s.date > toISO) continue;
    for (const e of (s.exercises || [])) {
      const ex = EXERCISES[e.exId];
      if (!ex || !ex.rpe) continue;
      for (const t of (e.sets || [])) {
        if (!t.done || t.rpe == null) continue;
        working++;
        if (t.rpe >= floor) hard++;
      }
    }
  }
  return { working, hard, share: working ? hard / working : null };
}

/* Mean readiness for finished sessions in a window — the soreness and fatigue
   self-reports the pre-session check already collects. The scales run 1-5 and
   HIGHER IS WORSE, which is the direction deloadRadar() reads them in, so the
   sum runs 2-10 with 10 the worst day you can report. Collected since the app
   began and spent only on same-day guidance until v50; shown against training
   load, it answers a question only the app can see.
   Null when nothing in the window carried a readiness check. */
function readinessMean(sessions, fromISO, toISO) {
  let n = 0, sum = 0;
  for (const s of sessions || []) {
    if (!s || s.status !== 'done' || s.date < fromISO || s.date > toISO) continue;
    const r = s.readiness;
    if (!r || r.sore == null || r.fat == null) continue;
    sum += r.sore + r.fat; n++;
  }
  return n ? sum / n : null;
}

/* =====================================================================
   RUN SCREENSHOT PARSING (v62)
   =====================================================================
   Turns the text an OCR pass pulls off a Runna run screen into a run record.
   Pure and heavily tested, because OCR output is the messiest input this app
   takes: line order is not guaranteed, labels and their values often land on
   separate lines (they are columns on screen), digits get mangled, and a
   wrong number saved silently is worse than no number at all.

   So: everything is matched on shape rather than position, every field is
   independent, and anything not confidently found comes back null for the
   form to leave at its default. Nothing here decides to save — it fills a
   sheet the user confirms.

   The ambiguity that matters is m:ss. "2:01:50" is a duration and "5:30 /km"
   is a pace, and both are colon-separated digits. Duration is taken from the
   h:mm:ss form first; a bare m:ss only counts as duration when it is not
   followed by a /km marker.
   ===================================================================== */
function parseRunScreenshot(text) {
  const t = String(text || '').replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  const out = { km: null, min: null, hr: null, cadence: null, elevM: null, date: null, paceSec: null };
  if (!t) return out;

  /* Pace first, so its digits can be excluded from the duration hunt. */
  /* The slash is required. Without it "22.11 km" reads as a pace of 22:11,
     because a tolerant separator that accepts "." for a misread ":" cannot
     tell a decimal distance from a colon. Every app that shows a pace shows
     the per-unit slash with it, so requiring it costs nothing. */
  const pace = t.match(/(\d{1,2})\s*[:.]\s*(\d{2})\s*\/\s*(?:km|k m)\b/i);
  if (pace && +pace[2] < 60) out.paceSec = (+pace[1]) * 60 + (+pace[2]);

  /* Duration: h:mm:ss anywhere, else a m:ss that is not a pace. */
  const hms = t.match(/\b(\d{1,2})\s*:\s*(\d{2})\s*:\s*(\d{2})\b/);
  if (hms) {
    out.min = (+hms[1]) * 60 + (+hms[2]) + (+hms[3]) / 60;
  } else {
    /* A bare m:ss. Two things to dodge: the pace (the lookahead) and the
       phone's status-bar clock, which OCR reads first and which looks exactly
       like a 6-to-23-minute run. The clock is only discarded when there is
       another candidate to prefer — a genuinely short run whose screenshot
       got cropped to just the duration should still parse. */
    const re = /\b(\d{1,3})\s*:\s*(\d{2})\b(?!\s*\/?\s*km)/gi;
    const cands = [];
    let m;
    while ((m = re.exec(t))) {
      const secs = +m[2];
      if (secs > 59) continue;
      const mins = (+m[1]) + secs / 60;
      if (mins >= 3 && mins <= 600) cands.push({ mins, i: m.index });
    }
    const later = cands.filter(c => c.i >= 8);
    const pick = (later.length ? later : cands)[0];
    if (pick) out.min = pick.mins;
  }
  if (out.min != null) out.min = Math.round(out.min * 100) / 100;

  /* Distance: a number followed by km, but not the "30" in "5:30 /km". */
  const dist = t.match(/(?<![:.\d])(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:km|k m)\b/i);
  if (dist) {
    const v = parseFloat(dist[1].replace(',', '.'));
    if (v > 0 && v < 500) out.km = v;
  }

  /* Elevation, HR and cadence are three stat tiles side by side, so on screen
     they are a row of labels above a row of values. OCR flattens that to
     "ELEVATION GAIN AVG HR CADENCE 219 166 164" — every label precedes every
     value, which makes "first number after the label" pick the elevation
     three times over. They have to be zipped by position instead: a run of
     consecutive labels claims the run of numbers that follows it, in order.
     Falls out correctly for a single label-then-value pair too. */
  const FIELD = [
    [/^elevation(\s+gain)?/i, 'elevM', 0, 9999],
    [/^(avg|average)\s*hr|^heart\s*rate/i, 'hr', 60, 235],
    [/^cadence/i, 'cadence', 100, 260],
    [/^calories/i, null, 0, 99999],          // parsed only so it cannot be mistaken for a stat
  ];
  const toks = [];
  for (let i = 0; i < t.length;) {
    const rest = t.slice(i);
    const lbl = FIELD.find(f => f[0].test(rest));
    if (lbl) { const m = rest.match(lbl[0]); toks.push({ label: lbl }); i += m[0].length; continue; }
    const num = rest.match(/^(\d{1,3}(?:,\d{3})*|\d+)(?![:.\d])/);
    if (num) { toks.push({ n: +num[1].replace(/,/g, '') }); i += num[0].length; continue; }
    i++;
  }
  let pending = [];
  for (const tok of toks) {
    if (tok.label) { pending.push(tok.label); continue; }
    if (!pending.length) continue;
    const f = pending.shift();
    if (f[1] && out[f[1]] == null && tok.n >= f[2] && tok.n <= f[3]) out[f[1]] = tok.n;
  }

  /* Date: "20 Sep 2026", with or without the time that follows it. */
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const d = t.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})\b/);
  if (d) {
    const mi = MON.indexOf(d[2].slice(0, 3).toLowerCase());
    const day = +d[1];
    if (mi >= 0 && day >= 1 && day <= 31) {
      out.date = d[3] + '-' + String(mi + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    }
  }

  /* Cross-check: distance, duration and pace are not independent. If all
     three were read and they disagree by more than 8%, one of them was
     misread — drop the pace rather than silently trust a bad set. */
  if (out.km && out.min && out.paceSec) {
    const implied = out.min * 60 / out.km;
    if (Math.abs(implied - out.paceSec) / out.paceSec > 0.08) out.paceSec = null;
  }
  return out;
}

/* The muscles this block is for, in the order the summer brief names them.
   Shown first so "is chest holding?" is answerable without scanning. */
/* v77: the athlete chose upper-body priority. Core left the list with the
   move from four ab days to two — it is trained, not prioritised. */
const PRIORITY_MUSCLES = ['chest', 'biceps', 'triceps'];

/* Which mesocycle-start date the accessory rotation counts from. The
   calendar's block start once the off-season is live; the legacy
   maintenance-mode start if that fallback was chosen instead. */
function mesoAnchor(maint) {
  return (maint && maint.active && maint.mesoStart) || HYPER_START;
}

/* The weekly mobility session: a full-body routine from the existing stretch
   library (no second library), every area covered, sized so each area gets a
   real dose — see [S3]/AREA_TARGET_SECS in areaStretchRoutine(). Pure. */
const MOBILITY_MINS = 25;
function mobilityRoutine(mins) {
  const budget = (mins || MOBILITY_MINS) * 60;
  const list = []; let total = 0;
  const used = new Set();
  const add = st => {
    const d = stretchDur(st);
    if (total + d > budget + 20) return false;
    list.push({ ...st }); total += d; used.add(st.id);
    return true;
  };
  // Round-robin over body areas rather than areaStretchRoutine()'s
  // "everything relevant, best match first": with every tag in play that
  // fills 25 minutes before it reaches the last areas (arms), which is the
  // opposite of full-body. One stretch per area per round, best match first,
  // rounds until the budget is spent — every area is covered by the end of
  // round one (~10 min), later rounds deepen the dose evenly.
  const perArea = STRETCH_AREAS.map(a => STRETCHES
    .map((st, i) => ({ st, score: st.muscles.filter(m => a.muscles.includes(m)).length, i }))
    .filter(x => x.score > 0)
    .sort((x, y) => y.score - x.score || x.i - y.i)
    .map(x => x.st));
  for (let round = 0; round < 4; round++) {
    let addedAny = false;
    for (const cands of perArea) {
      /* ...and not a near-twin of something already in, or round 2 pairs the
         wall bicep stretch with the doorway one. Same rule as stretchRoutine();
         it was missed here on the first pass and a test now covers both. */
      const st = cands.find(s => !used.has(s.id) && !list.some(done => sameFamily(done, s)));
      if (!st) continue;
      if (!add(st)) return { list, total };
      addedAny = true;
    }
    if (!addedAny) break;
  }
  return { list, total };
}

/* =====================================================================
   PROGRESSION ENGINE — RPE autoregulation × program phase
   =====================================================================
   Evidence base. Each rule below cites the number(s) it rests on, so a future
   change can be checked against the same literature rather than vibes.

   [1] Zourdos MC, Klemp A, Dolan C, et al. "Novel Resistance Training-Specific
       Rating of Perceived Exertion Scale Measuring Repetitions in Reserve."
       J Strength Cond Res. 2016;30(1):267-275.
       → RPE maps to reps-in-reserve (RPE 10 = failure, RPE 8 ≈ 2 RIR). The gap
         between logged RPE and target RPE is therefore a meaningful estimate of
         how much load was left on the table, and is what drives load changes here.
   [2] Helms ER, Cronin J, Storey A, Zourdos MC. "Application of the Repetitions
       in Reserve-Based Rating of Perceived Exertion Scale for Resistance
       Training." Strength Cond J. 2016;38(4):42-49.
       → autoregulation: set the next session's load from the last session's
         RPE/RIR rather than from a fixed percentage schedule, because readiness
         varies day to day. This engine is that idea, per exercise variant.
   [3] ACSM Position Stand. "Progression Models in Resistance Training for Healthy
       Adults." Med Sci Sports Exerc. 2009;41(3):687-708.
       → when the target reps are met with reps to spare, add roughly 2-10% load,
         at the smaller end for upper body / small muscle groups. Hence the
         asymmetric lower-vs-upper increment percentages below.
   [4] Bosquet L, Montpetit J, Arvisais D, Mujika I. "Effects of tapering on
       performance: a meta-analysis." Med Sci Sports Exerc. 2007;39(8):1358-1365.
       → the largest performance gains came from a ~2-week taper that cut TRAINING
         VOLUME by roughly 41-60% while HOLDING intensity and frequency. So in
         taper phases: volume is cut by the session templates, and the load is
         held — never increased, never trimmed unless something went wrong.
   [5] Balsalobre-Fernández C, Santos-Concejero J, Grivas GV. "Effects of Strength
       Training on Running Economy in Highly Trained Runners: A Systematic Review
       With Meta-Analysis." J Strength Cond Res. 2016;30(8):2361-2368.
   [6] Blagrove RC, Howatson G, Hayes PR. "Effects of Strength Training on the
       Physiological Determinants of Middle- and Long-Distance Running
       Performance: A Systematic Review." Sports Med. 2018;48(5):1117-1149.
       → [5][6] heavy, low-rep strength work plus plyometrics improves running
         economy; high-rep hypertrophy work is not the mechanism. Consequence for
         this engine: progression goes into LOAD, and reps are always handed back
         unchanged from the template. Adding reps would drift a runner's session
         toward hypertrophy and away from the adaptation being bought.
   [7] Rønnestad BR, Mujika I. "Optimizing strength training for running and
       cycling endurance performance: a review." Scand J Med Sci Sports.
       2014;24(4):603-612.
       → heavy strength training complements endurance training provided running
         stays the priority. Hence: when RPE runs over target, hold or back off
         rather than push through, and say so out loud.
   [8] Rhea MR, Ball SD, Phillips WT, Burkett LN. "A comparison of linear and
       daily undulating periodized programs with equated volume and intensity for
       strength." J Strength Cond Res. 2002;16(2):250-255.
       → PERIODISATION CHOICE: daily-undulating (DUP) beat linear at equated
         volume/intensity. This program is already undulating within the week —
         Monday Lower A is light/single-leg at 8-10 reps, Thursday Lower B is
         heavy at 4-6 reps; Upper A and Upper B likewise differ. So progression is
         applied PER EXERCISE VARIANT against that variant's own history (see
         exHistory in app.js): the light day never inherits the heavy day's jump,
         and each slot undulates on its own track. That is the DUP model, and it
         is what the existing schedule already implies — a linear model would have
         required flattening the week, which would cost the runner the light day
         that protects the Sunday long run.

   VOLUME periodisation lives in TEMPLATES (sets × reps per phase), per [4].
   LOAD  periodisation lives here.
   ===================================================================== */

function roundToStep(w, step) { return Math.max(0, Math.round(w / step) * step); }

/* Phase policy. rpeAdj shifts the exercise's target RPE band for the phase;
   allowUp gates load increases; upMult/maxUpPct scale and cap them; cutPct
   forces a reduction (deload). Labels are used verbatim in the reason text. */
const PHASE_POLICY = {
  // Week 1-2 anatomical adaptation: groove the movements, tendons and connective
  // tissue lag muscle in adapting, so target RPE drops a point and increments are
  // halved and capped at 3%. [3] (low end of the range), [6] (base before load).
  intro:    { label: 'intro week', rpeAdj: -1, allowUp: true, upMult: 0.5, maxUpPct: 3, atTargetHold: true },
  // Build: the real progressive-overload phase. [2] drives size of jump, [3] caps it.
  build:    { label: 'build', rpeAdj: 0, allowUp: true, upMult: 1, maxUpPct: 7, atTargetHold: false },
  // Peak load week: same rules, slightly more headroom — the last week that pushes.
  peak:     { label: 'peak week', rpeAdj: 0, allowUp: true, upMult: 1, maxUpPct: 8, atTargetHold: false },
  // Post-B-race rebuild: race is in the legs, so half-size jumps for a week. [7]
  rebuild:  { label: 'rebuild week', rpeAdj: -0.5, allowUp: true, upMult: 0.6, maxUpPct: 4, atTargetHold: false },
  // Taper: hold intensity, cut volume — load is frozen. [4]
  taper:    { label: 'taper', rpeAdj: -1, allowUp: false, hold: 'Taper: intensity held, volume cut by the plan — load stays put.' },
  // Race week: primer only. Nothing should feel like work. [4]
  raceweek: { label: 'race week', rpeAdj: -2, allowUp: false, hold: 'Race week: this is a primer, not a session — same load, feel crisp and stop early.' },
  // Deload / reduced day (readiness red-amber or post-race recovery week): cut. [7]
  deload:   { label: 'deload', rpeAdj: -1, allowUp: false, cutPct: 10, hold: 'Light day: load cut ~10% on top of the reduced volume.' },
  // Maintenance (post-block): holding strength is the goal, not adding to it. [7]
  maint:    { label: 'maintenance', rpeAdj: -0.5, allowUp: true, upMult: 0.5, maxUpPct: 4, atTargetHold: true },
  // Hypertrophy phase (post-block, chest/arms priority): unlike maint this is not
  // just holding on — it's an ongoing growth phase and should keep pushing at
  // target RPE rather than parking there. rpeAdj 0 (full target band, not maint's
  // -0.5) and atTargetHold: false (never converts an on-target hit into a hold)
  // are what make that real; upMult sits between build's 1.0 and maint's 0.5
  // because this phase has no fixed end date to peak toward.
  hypertrophy: { label: 'hypertrophy phase', rpeAdj: 0, allowUp: true, upMult: 0.75, maxUpPct: 6, atTargetHold: false },
  // Hypertrophy deload week: the PLAN halves the sets (buildSession), the load
  // stays where it was — a deload manages fatigue, it is not a growth tool
  // [H10 in the OFF-SEASON header], so nothing is cut twice and nothing is
  // pushed. Distinct from 'deload' above, which also cuts load 10%.
  hyperDeload: { label: 'deload week', rpeAdj: -1, allowUp: false, hold: 'Deload: sets halved by the plan, load stays put — come back fresh for the next block.' },
  // Run-build down week: running volume drops ~30%, lifting drops a day; the
  // loads themselves are held rather than cut — it is a running recovery
  // week, not a gym deload.
  down:     { label: 'down week', rpeAdj: -0.5, allowUp: false, hold: 'Down week: volume cut by the plan, load stays put — build again next week.' },
  // v81 physique programme. Loads there are set by physPrescription() (double
  // progression), not by this ladder; these two exist so everything that
  // looks a phase up by key — RPE bands, the hard-set share, an exercise
  // swapped in mid-session — finds a sane answer.
  phys:       { label: 'physique block', rpeAdj: 0, allowUp: true, upMult: 1, maxUpPct: 8, atTargetHold: false },
  physDeload: { label: 'recovery week', rpeAdj: -1, allowUp: false, hold: 'Recovery week: half the sets, same weights — nothing to prove this week.' },
};
function phasePolicy(key) { return PHASE_POLICY[key] || PHASE_POLICY.build; }

/* week.phase string (set by buildProgram) → policy key. Order matters: the
   more specific tests come first ('Hypertrophy — block 1 deload' must not
   fall through to 'hypertrophy'; 'Recovery week' is a deload, not a
   rebuild). */
function phaseKeyFromLabel(label) {
  const s = String(label || '').toLowerCase();
  if (/^physique/.test(s)) return 'phys';          // must lead: 'Rebuild' would otherwise match /build/
  if (/recovery week/.test(s)) return 'deload';
  if (/hypertrophy.*deload/.test(s)) return 'hyperDeload';
  if (/hypertrophy|transition/.test(s)) return 'hypertrophy';
  /* The summer block is a hypertrophy block that happens to end on a race,
     so its weeks load and deload like any other block week. These sit above
     the /race week/ rule deliberately: summer race week IS the third
     race week is a lighter week by layout rather than by policy, so treating
     it as a taper-style 'raceweek' would cut load twice. */
  if (/summer.*deload|block \d+ deload/.test(s)) return 'hyperDeload';
  if (/summer/.test(s)) return 'hypertrophy';
  if (/down week/.test(s)) return 'down';
  if (/race week/.test(s)) return 'raceweek';
  if (/taper/.test(s)) return 'taper';            // 'Taper' and 'Geelong taper'
  // 'Base/Build/Peak — strength maintenance': the run build's lifting holds,
  // it does not build — so this must win over the base/build/peak words.
  if (/maintenance/.test(s)) return 'maint';
  if (/base/.test(s)) return 'build';
  if (/recover|rebuild/.test(s)) return 'rebuild';
  if (/intro/.test(s)) return 'intro';
  if (/peak/.test(s)) return 'peak';
  if (/build/.test(s)) return 'build';
  return 'build';
}

const clampRPE = v => Math.max(5, Math.min(10, Math.round(v * 2) / 2));
/* Target RPE band for an exercise in a phase — the exercise's own band [1],
   shifted by the phase. Returns null for exercises that aren't RPE-driven
   (plyos, planks, carries: those are quality/technique work, not load work). */
function targetRPEForPhase(exId, phaseKey) {
  const ex = EXERCISES[exId];
  if (!ex || !ex.rpe) return null;
  const p = phasePolicy(phaseKey);
  return [clampRPE(ex.rpe[0] + p.rpeAdj), clampRPE(ex.rpe[1] + p.rpeAdj)];
}
const rpeBandTxt = t => (t[0] === t[1] ? String(t[0]) : `${t[0]}–${t[1]}`);
const rirBandTxt = t => (t[0] === t[1] ? String(10 - t[1]) : `${10 - t[1]}–${10 - t[0]}`);
function meanOf(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
/* mean RPE of the working sets of one past session for this exercise */
function sessionRPE(h) {
  if (!h) return null;
  const r = h.sets.filter(s => s.rpe != null && s.weight != null && s.reps > 0).map(s => s.rpe);
  return r.length ? meanOf(r) : null;
}

/* history: array of {date, sets:[{weight,reps,rpe,failed}], tplReps?} for one
   exercise variant, oldest→newest. `tplReps` on a history entry is the target
   that session was PRESCRIBED, which since v70 is not always this session's
   target — see the rep-style note further down.
   tplReps = the session's target reps for this exercise (per side where applicable).
   ctx     = { phase } — policy key from phaseKeyFromLabel (see progressionCtx in app.js).
   Returns { weight, reps, reason, warn, phase, target }. reps is always the
   template's reps: load progresses, rep schemes don't drift within a
   mesocycle. [5][6] */
function nextPrescription(exId, history, step, tplReps, ctx) {
  const ex = EXERCISES[exId];
  const phaseKey = (ctx && ctx.phase) || 'build';
  const pol = phasePolicy(phaseKey);
  const inc = step || WEIGHT_STEP_DEFAULT;
  const target = targetRPEForPhase(exId, phaseKey);
  const out = (weight, reason, warn) => ({ weight, reps: tplReps, reason, warn: warn || null, phase: phaseKey, target });

  /* Benchmark lifts (v70) never touch the RPE ladder. A test set is maximal
     by definition, so every signal the ladder reads — RPE 10, a failed set,
     reps short of the target — is the test working as designed, and putting
     it through the ladder would prescribe a back-off after every successful
     test. The load is deliberately frozen at whatever was used last time:
     holding the weight constant is the entire reason the rep count is
     comparable across tests. */
  if (ex && ex.test) {
    const prior = history.filter(h => (h.sets || []).some(x => x.reps > 0));
    if (!prior.length) {
      return out(null, ex.mode === 'bw'
        ? 'First benchmark — one strict set to failure. Whatever you get is the baseline.'
        : 'First benchmark — pick a weight you can manage for about eight hard reps. Every future test reuses it, so pick one you can load again.');
    }
    const lastTest = prior[prior.length - 1];
    const best = lastTest.sets.filter(x => x.reps > 0).reduce((a, b) => (b.reps > a.reps ? b : a));
    return out(best.weight, ex.mode === 'bw'
      ? 'Last test (' + fmtDate(lastTest.date) + '): ' + best.reps + ' reps. Beat it — same standard, strict reps only.'
      : 'Last test (' + fmtDate(lastTest.date) + '): ' + best.reps + ' reps at ' + best.weight + ' kg. Same weight, and the reps are the score.');
  }

  if (!history.length) {
    // First exposure: pick load by feel against the phase's RIR target, not by a
    // percentage of a 1RM we don't have. [1][2]
    return out(null, target
      ? `First time — start light: a weight you could stop ${rirBandTxt(target)} reps short of failure (RPE ${rpeBandTxt(target)}).`
      : 'First time — start light and learn the movement. Quality over load.');
  }
  const last = history[history.length - 1];
  const worked = last.sets.filter(s => s.weight != null && s.reps > 0);
  if (!worked.length) return out(null, 'No logged sets last time — set your weight.');
  const topW = Math.max(...worked.map(s => s.weight));
  const avgReps = meanOf(worked.map(s => s.reps));
  /* Judge last session against the target it was actually given, not against
     this one's. Since v70 the rep style turns over every mesocycle, so a lift
     prescribed six reps in a heavy block and nine in the volume block after
     it would otherwise read as having missed by three — and the engine would
     cut the load over a rep target the athlete was never asked to hit.
     History written before v70 carries no tplReps, in which case this is
     exactly the old behaviour. */
  const lastReps = (last.tplReps > 0 ? last.tplReps : tplReps);
  const repsMet = !lastReps || avgReps >= lastReps - 0.34;   // hit (or basically hit) every set
  if (!target) return out(topW, 'Same as last time — this one is about quality, not load.');
  const rpes = worked.filter(s => s.rpe != null).map(s => s.rpe);
  if (!rpes.length) return out(topW, 'No RPE logged last time — holding. Tap an RPE next time and this steers itself.');
  const avg = meanOf(rpes);
  const tgt = (target[0] + target[1]) / 2;
  const lower = ex.group === 'lower';
  const anyFail = worked.some(s => s.failed) || rpes.some(r => r >= 10);
  // Accumulated fatigue: this lift has now run over target two sessions straight.
  // Same signal the deload radar watches, but per-lift. [2][7]
  const prev = sessionRPE(history[history.length - 2]);
  const drifting = prev != null && prev > tgt + 0.5 && avg > tgt + 0.5;

  /* ---- 1. what does the RPE say to do? (phase-independent) ---- */
  let intent, reason, warn = null;
  const avgTxt = avg.toFixed(1).replace(/\.0$/, '');
  if (anyFail) {
    intent = 'down-hard';
    reason = `RPE 10 / failed set last time — backing off to get back inside RPE ${rpeBandTxt(target)}.`;
  } else if (!repsMet) {
    // Reps come before load: a missed rep target means the last load was already
    // too heavy for the prescribed scheme. [3]
    if (avg > tgt + 1) { intent = 'down'; reason = `Got ~${avgReps.toFixed(1)} of ${lastReps} reps at RPE ${avgTxt} — dropping the load so all ${tplReps} land.`; }
    else { intent = 'hold'; reason = `Got ~${avgReps.toFixed(1)} of ${lastReps} reps last time — same load until all ${tplReps} land.`; }
  } else if (avg <= tgt - 2) {
    // 2+ points under target ≈ 2+ more reps in reserve than intended [1] — the
    // load is clearly too light, take the bigger jump. [2][3]
    intent = 'up-big';
    reason = `All reps at RPE ${avgTxt} vs target ${rpeBandTxt(target)} — that's ${(tgt - avg).toFixed(1)} points of headroom, so a proper jump.`;
  } else if (avg < tgt - 0.5) {
    intent = 'up-mid';
    reason = `All reps, RPE ${avgTxt} just under target ${rpeBandTxt(target)} — stepping up.`;
  } else if (avg <= tgt + 0.5) {
    intent = 'up-small';
    reason = `All reps, RPE ${avgTxt} on target — smallest useful overload.`;
  } else if (avg <= tgt + 1) {
    intent = 'hold';
    reason = `RPE ${avgTxt} ran over target ${rpeBandTxt(target)} — same load, earn it back before adding.`;
  } else {
    intent = 'down';
    reason = `RPE ${avgTxt} well over target ${rpeBandTxt(target)} — easing the load.`;
  }
  if (drifting && (intent === 'hold' || intent === 'up-small')) {
    intent = 'down';
    reason = `RPE has run over target two sessions straight (${prev.toFixed(1)} then ${avgTxt}) — trimming the load.`;
  }
  if (drifting || anyFail || intent === 'down' || intent === 'down-hard') {
    warn = drifting
      ? 'Possible accumulated fatigue on this lift — if the running also feels heavy, take the light-day option.'
      : 'If this keeps happening, it\'s fatigue, not weakness — check the deload radar on Today.';
  }

  /* ---- 2. what does the phase allow? ---- */
  const wantsUp = intent.startsWith('up');
  if (wantsUp && !pol.allowUp) {
    intent = 'hold';
    reason = pol.hold;                       // taper / race week / deload wording
  } else if (wantsUp && pol.atTargetHold && intent === 'up-small') {
    intent = 'hold';
    reason = `RPE ${avgTxt} on target — ${pol.label}: holding here rather than nudging up.`;
  } else if (wantsUp) {
    reason += pol.upMult < 1 ? ` (${pol.label}: half-size jump)` : '';
  }
  if (pol.cutPct && intent === 'hold') { intent = 'deload-cut'; reason = pol.hold; }

  /* ---- 3. turn intent into a weight ---- */
  // Lower body carries bigger absolute loads and tolerates bigger jumps than
  // upper body / small muscle groups — the asymmetry is straight out of [3].
  const UP = { 'up-big': lower ? 0.06 : 0.04, 'up-mid': lower ? 0.03 : 0.02, 'up-small': 0 };
  const DOWN = { down: lower ? 0.05 : 0.035, 'down-hard': lower ? 0.07 : 0.05, 'deload-cut': (pol.cutPct || 10) / 100 };
  let w = topW;
  if (intent in UP) {
    const cap = Math.max(topW * pol.maxUpPct / 100, inc);          // cap, but never below one step
    const minSteps = intent === 'up-big' ? 2 : 1;
    w = topW + Math.min(Math.max(topW * UP[intent] * pol.upMult, inc * minSteps), cap);
  } else if (intent in DOWN) {
    w = Math.max(0, topW - Math.max(topW * DOWN[intent], inc));    // always at least one real step down
  }
  /* The rep target moved under this lift — a new mesocycle's rep style. The
     weight that was right for six reps is not the weight that is right for
     nine, and waiting for a failed set to discover that throws away the first
     session of every block. Rescale by the same Epley relation the e1RM chart
     uses, so the predicted hard set stays equally hard, and say so in the
     reason: an unexplained load change is how people stop trusting the
     number. Applied after the RPE decision rather than instead of it — the
     ladder's verdict on last session still stands, it is just carried across
     into the new rep range. */
  if (lastReps && tplReps && lastReps !== tplReps) {
    reason += ' Rep target moved ' + lastReps + '→' + tplReps + ' this block, so the load is scaled to match: '
      + (tplReps > lastReps ? 'more reps, lighter bar' : 'fewer reps, heavier bar') + ', same difficulty.';
    w = w * (1 + lastReps / 30) / (1 + tplReps / 30);
  }
  // Round to the user's increment, but never let rounding cancel the decision:
  // with a 1 kg step a 3% cut on a light lift must still move. [3]
  let weight = roundToStep(w, inc);
  if (w > topW && weight <= topW) weight = roundToStep(topW + inc, inc);
  if (w < topW && weight >= topW) weight = Math.max(0, roundToStep(topW - inc, inc));
  return out(weight, reason, warn);
}

/* Warm-up ramp for heavy lifts.
   Returns { steps: [...labels], note } or null when the lift needs no ramp.
   Structured rather than pre-joined because the session view renders each rung as
   its own tappable pill — a single joined string read as just another "N kg × R"
   sentence, indistinguishable from the working weight and from last session. */
function warmupPlan(exId, workWeight, step) {
  const ex = EXERCISES[exId];
  if (!ex.wu) return null;
  if (ex.wu === 'bw') return { steps: ['BW × 5', 'BW × 3'], note: 'slow, full range' };
  if (workWeight == null || workWeight <= 0) return { steps: [], note: 'Do 2–3 easy ramp sets before your first working set.' };
  const r = w => Math.max(0, Math.round(w / step) * step);
  if (workWeight <= 40) return ex.wu === 'bar' ? { steps: ['bar × 10'], note: null } : { steps: [], note: 'One easy set at half weight.' };
  const steps = [];
  if (ex.wu === 'bar') steps.push('bar × 10');
  for (const [pct, reps] of [[0.5, 5], [0.7, 3], [0.85, 1]]) {
    const w = r(workWeight * pct);
    if (w >= (ex.wu === 'bar' ? 25 : 10) && w < workWeight) steps.push(`${w} × ${reps}`);
  }
  if (!steps.length) return null;
  return { steps, note: null };
}

/* Standard Australian/metric plate set found at almost any commercial gym.
   Bar weight is a setting (ST.settings.barWeight) since 20 kg men's, 15 kg
   women's/technique and 10 kg training bars are all common — plates aren't. */
const PLATE_SET = [25, 20, 15, 10, 5, 2.5, 1.25];

/* Greedy per-side plate breakdown for a barbell working weight.
   Returns { perSide, plates, remainder, exact }: `plates` is the descending
   list of plates for ONE side, `remainder` is whatever's left over if the
   available set can't hit the target exactly (rounding elsewhere already
   keeps this rare, but a custom step or a thin plate set can still miss).
   Pure — no app state — so tools/test-progression.js can drive it directly. */
function platesPerSide(weight, bar, available) {
  const set = (available && available.length ? available : PLATE_SET).slice().sort((a, b) => b - a);
  const perSide = Math.max(0, (weight - bar) / 2);
  const plates = [];
  let remaining = Math.round(perSide * 100) / 100;
  for (const p of set) {
    while (remaining + 1e-6 >= p) { plates.push(p); remaining = Math.round((remaining - p) * 100) / 100; }
  }
  return { perSide, plates, remainder: Math.max(0, remaining), exact: remaining < 0.01 };
}

function e1rm(weight, reps, rpe) {
  if (!weight || !reps) return 0;
  const rir = rpe != null ? Math.max(0, 10 - rpe) : 0;
  const total = reps + rir;
  if (total > 12) return 0; // not meaningful past ~12 effective reps
  return weight * (1 + total / 30);
}

/* =====================================================================
   PHYSIQUE PROGRAM (v81) — the overhaul
   =====================================================================
   From Mon 30 Nov 2026 the calendar stops being the thirty-week hypertrophy
   block and becomes this. Everything logged before that date keeps its
   template ids, phases and history; nothing below rewrites the past.

   What the athlete asked for, in his words: aesthetics first (chest, arms,
   shoulders, a V-taper) while cutting; variety; "the things that drive the
   best outcomes"; a plan that visibly progresses; and to stay injury free —
   with a sore right lower back, a right groin that is sharp on adduction, a
   left shoulder operated on ~15 years ago with reduced range, and sleep
   broken by young children. No running, cardio for health only.

   What that turns into:

   1. THE SPLIT. Five lifting days, two easy-cardio days. Chest & Back twice,
      Shoulders & Arms twice, one Legs & Core day. Priority muscles get
      14-20 weekly sets across two exposures [P1]; legs hold at a maintenance
      dose while the back and groin settle, and climb back as they clear.
   2. INJURY-AWARE SELECTION. Every exercise carries a 0-2 risk rating for
      the back, the groin and the shoulder (PHYS_RISK). Each area has a status
      — protect / careful / clear — and a slot only resolves to an exercise
      the current status allows (physAllowed). Change the status and the
      exercises change with it; nothing has to be remembered mid-session.
   3. DOUBLE PROGRESSION ON REAL INCREMENTS. A rep range, not a rep target.
      Add reps at a weight until every set reaches the top of the range, then
      take the next weight the gym actually has and start again at the bottom
      (physPrescription). The old engine nudged load by 0.5-1 kg at fixed
      reps, which suits a barbell and a runner; a 46.5 kg leg extension or a
      30.5 kg dumbbell does not exist.
   4. BLOCKS WITH A CHARACTER. Four weeks each: Rebuild, Stretch, Density,
      Strength. The exercises, rep ranges, rests and set structure change at
      every boundary [P4]; inside a block the anchors stay put so the numbers
      mean something. Each block runs Calibrate → Build → Push → Peak, and
      the calibration week of the next block is the lighter week — there is
      no separate deload week to "waste" [P5].
   5. CARDIO FOR HEALTH. Easy, low-impact, measured in minutes per week.
      Concurrent cardio does not cost muscle [P6], and a walking programme
      roughly doubled the time before a back flared again in a large
      Australian trial [P7].

   Evidence base (verified against the journal record, Nov 2026):
   [P1] Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC. The
        resistance training dose-response: meta-regressions exploring the
        effects of weekly volume and frequency on muscle hypertrophy and
        strength gain. SportRxiv preprint, 2024 — more weekly sets grow more
        muscle with diminishing returns, and counting indirect sets as half
        a set fitted the data best. Earlier: Schoenfeld, Ogborn, Krieger,
        J Sports Sci 2017 [H1].
   [P2] Robinson ZP, Pelland JC, Remmert JF, et al. Exploring the
        dose-response relationship between estimated resistance training
        proximity to failure, strength gain, and muscle hypertrophy. Sports
        Med 2024;54(9):2209-31 — growth improves as sets finish closer to
        failure; strength does not need it. → 1-3 reps in reserve, the last
        week of a block harder than the first.
   [P3] Refalo MC, Trexler ET, Helms ER. Effect of dietary protein on
        fat-free mass in energy-restricted, resistance-trained individuals:
        an updated systematic review with meta-regression. Strength Cond J —
        roughly 1.9 g/kg/day and up preserved lean mass best in a deficit.
        → the 150-170 g/day protein line in WHY_PHYS.
   [P4] Kassiano W, Nunes JP, Costa B, et al. Does varying resistance
        exercises promote superior muscle hypertrophy and strength gains? A
        systematic review. J Strength Cond Res 2022;36(6):1753-62 —
        some systematic variation helps regional growth and strength;
        excessive, random rotation costs progress. → anchors fixed for a whole block,
        accessories rotate at the boundary, never mid-block.
   [P5] Coleman M, Burke R, Augustin F, et al. Gaining more from doing less?
        PeerJ 2024;12:e16777 [H10] — a deload week mid-programme did not
        help growth and cost a little strength. → no scheduled deload weeks;
        a recovery week is offered only when the data says so
        (physRecoverySignal).
   [P6] Schumann M, Feuerbacher JF, Sünkeler M, et al. Compatibility of
        concurrent aerobic and strength training for skeletal muscle size and
        function. Sports Med 2022;52(3):601-12 [H11].
   [P7] Pocovi NC, Lin C-WC, French SD, et al. Effectiveness and
        cost-effectiveness of an individualised, progressive walking and
        education intervention for the prevention of low back pain
        recurrence in Australia (WalkBack). Lancet 2024;404(10448):134-44 —
        median time to a recurrence 208 days with the walking programme
        against 112 without.
   [P8] Hölmich P, Uhrskou P, Ulnits L, et al. Effectiveness of active
        physical training as treatment for long-standing adductor-related
        groin pain in athletes. Lancet 1999;353(9151):439-43; and the
        Copenhagen adduction trials that followed (e.g. Phys Sportsmed
        2024;52(5):497-506) — adductor rehab starts with static squeezes
        against a ball and progresses to side-lying and Copenhagen loading. → the three-stage
        adductor slot on the leg day.
   [P9] Knowles OE, Drinkwater EJ, Urwin CS, Lamon S, Aisbett B. Inadequate
        sleep and muscle strength: implications for resistance training. J Sci
        Med Sport 2018;21(9):959-68; Lamon S, et al. Physiol Rep 2021;9(1):
        e14660 — one short night barely moves strength, several in a row
        drag multi-joint lifts down, and sleep loss blunts muscle protein
        synthesis. → a short night trims SETS, never load (physGuidance).
   [P10] Maeo 2021/2023 [H6][H7] and Kassiano 2023 [H8] — training at long
        muscle lengths. → the Stretch block's selection and its
        lengthened-partial finisher.
   ===================================================================== */
const PHYS_START = '2026-11-30';       // Monday. The first day of the new programme.
const PHYS_BLOCK_WEEKS = 4;
const PHYS_BLOCKS = 6;                 // what the roadmap shows at once: 24 weeks, to Sun 16 May 2027
/* The calendar itself runs a full year (13 blocks, to Sun 28 Nov 2027). The
   themes cycle by formula, so there is no reason for the app to dead-end in
   May with nothing on Today; six blocks is a horizon to plan against, not
   an expiry date. */
const PHYS_CAL_BLOCKS = 13;
const PHYS_AREAS = ['back', 'groin', 'shoulder'];
const PHYS_AREA_LABEL = { back: 'Lower back', groin: 'Groin / hip', shoulder: 'Left shoulder' };
const PHYS_LEVEL_LABEL = ['Clear', 'Careful', 'Protect'];

/* ---- new exercises ----
   The library was built for a runner and then for a barbell-led growth
   block. What it lacked for THIS programme was the supported, joint-friendly
   end of every pattern: machine and cable flyes, chest-supported and
   neutral-grip pulling, machine delts, a seated curl, and the rehab-grade
   hip work a sore back and groin need. Same shape as every other entry. */
const PHYS_EXERCISES = {
  pecdeck:      { name: 'Pec-Deck Fly', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['lowcablefly', 'machpress'], equip: ['machine'], cue: 'Handles at chest height. Squeeze the elbows together; open only as far as the shoulder stays comfortable.' },
  lowcablefly:  { name: 'Low-to-High Cable Fly', group: 'upper', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['pecdeck', 'incmach'], equip: ['cable'], cue: 'Pulleys low, scoop the hands up and in to eye level. Upper chest lifts it — not the front of the shoulder.' },
  sapulldown:   { name: 'Straight-Arm Pulldown', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['ngpulldown', 'incrow'], equip: ['cable'], cue: 'Arms long, sweep the bar to your thighs with the lats. Ribs down — no leaning back to finish.' },
  incrow:       { name: 'Incline-Bench DB Row', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], swaps: ['csrow', 'sealrow'], equip: ['dumbbell', 'bench'], cue: 'Chest on a 30–45° bench, row both dumbbells to your hips. The bench carries your back. Weight = per dumbbell.' },
  ngpulldown:   { name: 'Neutral-Grip Lat Pulldown', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'machine', swaps: ['latpull', 'pullup'], equip: ['machine'], cue: 'Palms facing each other, elbows down to your ribs. The kindest overhead position for a shoulder.' },
  sacablerow:   { name: 'Single-Arm Cable Row', group: 'upper', mode: 'reps', perSide: true, rest: 60, rpe: [8, 8], swaps: ['incrow', 'csrow'], equip: ['cable'], cue: 'Seated, free hand braced on your knee. Let the arm reach long, then drive the elbow past your ribs.' },
  machshoulder: { name: 'Machine Shoulder Press', group: 'upper', mode: 'reps', rest: 120, rpe: [8, 8], wu: 'machine', swaps: ['landmine', 'machlatraise'], equip: ['machine'], cue: 'Neutral grips if the machine has them. Press through the range the shoulder gives you — never force the top.' },
  machlatraise: { name: 'Machine Lateral Raise', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['cablelatraise', 'latraise'], equip: ['machine'], cue: 'Elbows on the pads, lift to shoulder height, slow on the way down. No shrugging.' },
  cablereardelt:{ name: 'Cable Rear-Delt Fly', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['revpec', 'facepull'], equip: ['cable'], cue: 'Cables crossed at shoulder height, hold the cable ends. Sweep the arms wide and back — hands travel out, not down.' },
  dbcurl:       { name: 'Seated DB Curl', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['cablecurl', 'preachercurl'], equip: ['dumbbell', 'bench'], cue: 'Back against an upright bench, palms up, elbows still. Sitting takes the lower back out of it. Weight = per dumbbell.' },
  revcurl:      { name: 'Reverse EZ-Bar Curl', group: 'upper', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['hammercurl', 'cablecurl'], equip: ['barbell'], cue: 'Overhand grip, elbows pinned, light and strict. This one is forearms and the muscle under the biceps.' },
  machdip:      { name: 'Machine Dip', group: 'upper', mode: 'reps', rest: 90, rpe: [8, 8], wu: 'machine', swaps: ['pushdown', 'skullcrusher'], equip: ['machine'], cue: 'Elbows tucked, press to lockout. Let the handles rise only until your upper arms are level — no deeper.' },
  slegext:      { name: 'Single-Leg Extension', group: 'lower', mode: 'reps', perSide: true, rest: 60, rpe: [8, 9], swaps: ['legext'], equip: ['machine'], cue: 'One leg at a time, two-second squeeze at the top, three seconds down. Weaker leg first.' },
  lyingcurl:    { name: 'Lying Leg Curl', group: 'lower', mode: 'reps', rest: 75, rpe: [8, 9], swaps: ['legcurl'], equip: ['machine'], cue: 'Hips pressed into the pad the whole rep — if they lift, the weight is too heavy.' },
  gbridge:      { name: 'Glute Bridge (pause)', group: 'lower', mode: 'reps', rest: 60, rpe: [8, 9], swaps: ['slhipthrust', 'hipabd'], equip: ['dumbbell'], cue: 'On the floor, both feet down, a dumbbell or plate on your hips. Lift, squeeze for two seconds, lower slowly. Weight 0 = bodyweight.' },
  hipabd:       { name: 'Hip Abduction Machine', group: 'lower', mode: 'reps', rest: 45, rpe: [8, 9], swaps: ['sideplank'], equip: ['machine'], cue: 'Sit tall, push the knees apart — only as wide as the groin is comfortable — pause a second, return slowly.' },
  addsqueeze:   { name: 'Adductor Squeeze Hold', group: 'lower', mode: 'time', rest: 30, rpe: null, swaps: ['hipabd'], equip: [], cue: 'On your back, knees bent, a ball or rolled towel between them. Squeeze at about half effort and hold. Pain stays at 2 out of 10 or under.' },
  copenshort:   { name: 'Short-Lever Copenhagen', group: 'lower', mode: 'time', perSide: true, rest: 45, rpe: null, swaps: ['addsqueeze', 'sideplank'], equip: ['bench'], cue: 'Side plank with the top KNEE on the bench, not the foot. Hips up, hold. Seconds per side.' },
  deadbug:      { name: 'Dead Bug', group: 'upper', mode: 'bw', perSide: true, rest: 45, rpe: null, swaps: ['plank', 'pallof'], equip: [], cue: 'Lower back flat on the floor. Lower the opposite arm and leg slowly; stop the moment the back wants to arch.' },
  plank:        { name: 'Front Plank', group: 'upper', mode: 'time', rest: 45, rpe: null, swaps: ['deadbug', 'pallof'], equip: [], cue: 'Elbows under shoulders, squeeze the glutes, pull elbows toward toes. Hard and short beats long and saggy.' },
};
const PHYS_INSIGHTS = {
  pecdeck:      { why: 'A fly on rails: the chest works through its full squeeze while the machine keeps the shoulder on a fixed, repeatable path.', deep: 'Presses share their work with the triceps and front delts; a fly is the chest on its own. The pec-deck does it with the arms supported, so you choose exactly how far back the handles travel — which is what an operated shoulder needs — and the resistance does not vanish at the top the way a dumbbell fly does. Stop the stretch a little before the shoulder complains and take the reps close to failure.' },
  lowcablefly:  { why: 'Lifting the arms up and in is the upper chest\'s own job — this is the fill-in under the collarbone that makes a chest look full in a T-shirt.', deep: 'The clavicular fibres of the pec run upward toward the collarbone, so a fly that travels from the hips to eye level lines the pull up with them. Starting low also means the arms never open far behind the body, which makes it far easier on the front of the shoulder than a mid-height cable fly. Light, strict and slow on the way down.' },
  sapulldown:   { why: 'Lats without the biceps — the arms stay straight, so the muscle that gives your back its width cannot hand the work off.', deep: 'Every row and pulldown is limited by the elbow flexors as much as the lats. Keeping the arms long takes them out and loads the lat from a deep overhead stretch down to the hip. It pairs well after pulldowns for exactly that reason, and standing tall with the ribs down keeps the lower back out of it.' },
  incrow:       { why: 'A heavy row with your chest on the bench — the upper back does all of it and the lower back does none.', deep: 'A bent-over row is limited by how long the lower back can hold the position, which is the last thing to ask of it right now. Lying chest-down on an incline removes that limit entirely: the mid-back, rear delts and lats take the whole load and the spine is simply resting. Let the shoulder blades spread at the bottom and squeeze them together at the top.' },
  ngpulldown:   { why: 'The width builder in the grip a shoulder likes best — palms facing in keeps the joint in its roomiest position overhead.', deep: 'A wide overhand grip puts the shoulder into its tightest corner at the top of every rep. Turning the palms to face each other opens that space up, which is why it tends to be the comfortable grip for a shoulder with less range, and it loses nothing for the lats. Full stretch at the top, elbows to the ribs, no leaning back to steal the last few centimetres.' },
  sacablerow:   { why: 'One side at a time, with a long reach at the start — the lat gets a stretch a two-handed row never reaches.', deep: 'Working one arm lets the shoulder blade travel all the way forward before each rep, so the lat is loaded from a longer position, and it shows up a weaker side that a bar would hide. Bracing the free hand on your knee keeps the torso still so the back muscles, not a twist, move the weight.' },
  machshoulder: { why: 'Overhead pressing with the path fixed and the back supported — front and side delts loaded hard without asking the shoulder for range it does not have.', deep: 'A barbell overhead press demands full shoulder flexion and a braced lower back. The machine removes both demands: the seat supports the spine and you can stop the handles wherever the shoulder stops being comfortable. That is still plenty to grow the delts, and it is the pressing slot to drop first if the shoulder is having a bad day.' },
  machlatraise: { why: 'Side delts are what make shoulders look wide, and the machine keeps tension on them through the whole lift.', deep: 'With dumbbells the bottom third of a lateral raise is almost free. Pads on the elbows fix that, and they take the grip and the wrist out of it so the delt is the only thing that can fail. Width across the shoulders is most of a V-taper, so this slot shows up three times a week.' },
  cablereardelt:{ why: 'Rear delts round off the shoulder from the side and the back, and a crossed cable keeps them loaded from the first centimetre.', deep: 'The back of the shoulder is the part pressing never trains and rowing only half trains. Crossing the cables gives a long, constant pull across the body and out wide. It is also the work that balances all the pressing for the shoulder joint itself — worth more than its size suggests on a shoulder that has been operated on.' },
  dbcurl:       { why: 'A plain, heavy curl with nowhere to cheat — and sitting down means the lower back has no part in it.', deep: 'Standing barbell curls drift into a lean-back as the set gets hard, which is free load on a sore back. Sitting against an upright bench removes the option. Palms up the whole way, elbows still, full stretch at the bottom. This is the curl the numbers get tracked on while the barbell is off the menu.' },
  revcurl:      { why: 'Forearms and the brachialis — the muscle under the biceps that pushes it up and makes the whole upper arm thicker.', deep: 'Turning the palms down takes the biceps out of its strongest position and hands the work to the brachialis and the forearm extensors. Bigger forearms are most of what a rolled sleeve shows, and no other lift here trains them directly. Light, strict, and slow down.' },
  machdip:      { why: 'The heaviest triceps work available without hanging your shoulders off a pair of bars.', deep: 'A bodyweight dip takes the shoulder into deep extension under load, which is exactly the position an operated shoulder dislikes. The machine lets you set the top of the range, stay upright and push real weight through the triceps to lockout. Elbows tucked; stop the handles when your upper arms are level.' },
  slegext:      { why: 'Quads one at a time with a pause at the top — real quad work that puts nothing through the spine or the groin.', deep: 'While squats and presses are off the menu, the extension is how the quads keep their size. One leg at a time with a two-second squeeze makes a modest weight hard, finds the weaker side, and keeps the hips completely still. Lean back a little to lengthen the muscle that crosses the hip.' },
  lyingcurl:    { why: 'Hamstrings from a different hip angle to the seated curl — a second look at the same muscle.', deep: 'The seated curl trains the hamstrings at long length and stays the main one. Lying flat shortens them at the hip and shifts the emphasis toward the outer hamstring and the end of the range. Keep the hips down: once they lift, the lower back is arching to help.' },
  gbridge:      { why: 'Glutes loaded with the spine resting on the floor — the hip-extension work a sore back can do today, and the first rung back toward hinging.', deep: 'Hip thrusts, back extensions and deadlifts all train the glutes by extending the hip; this is the same job with the lower back fully supported and both feet down, so nothing twists. The two-second squeeze at the top is what makes a light load count. When the back steps down a status, the 45° back extension and then the RDL take this slot over.' },
  hipabd:       { why: 'The muscles on the outside of the hip hold the pelvis level — strong ones take work off the lower back with every step.', deep: 'Strengthening the outer hip is a standard part of rehab when a lower back or hip is sore on one side, and it is very trainable. This is the simplest way to load it with no balance or spinal demand. Pause at the widest point and control the return.' },
  addsqueeze:   { why: 'Stage one of rebuilding the groin: a gentle hold the adductors can tolerate, which calms the pain and starts the strength coming back.', deep: 'Adductor rehab has a well-tested order: pain-free isometric squeezes first, then side-lying lifts and short-lever Copenhagens, then full loading [P8]. A hold at about half effort is usually comfortable even when moving the leg in is sharp. If two out of ten becomes five, ease off the squeeze; if it stays sharp, leave it out and show your physio.' },
  copenshort:   { why: 'Stage two for the groin: the Copenhagen with the lever shortened, so the adductors load properly but at a fraction of the full version.', deep: 'Supporting the top leg at the knee rather than the ankle shortens the lever and takes a lot of the demand off the adductors. It is the bridge between squeeze holds and the full Copenhagen, one of the best-studied exercises for building adductor strength [P8]. Move on only when this is pain-free for thirty seconds a side.' },
  deadbug:      { why: 'Abs that hold the spine still while the arms and legs move — the kind of core strength a sore back actually uses.', deep: 'Crunches bend the spine under load; this trains the abs to stop it moving at all, which is their job in every lift and in daily life. Keeping the lower back flat on the floor while a leg lowers is harder than it looks. Slow reps, and the set ends when the back starts to arch.' },
  plank:        { why: 'A hard brace through the whole trunk with the spine in neutral — abs without bending the back.', deep: 'Done lazily a plank is a rest. Done with the glutes squeezed and the elbows pulled toward the toes it becomes a maximal brace that few people can hold for forty seconds. That is the version to do: shorter and harder, never sagging at the hips.' },
};
const PHYS_HOWTO = {
  pecdeck:      { steps: ['Set the seat so the handles line up with the middle of your chest.', 'Sit tall, shoulder blades back against the pad, slight bend in the elbows.', 'Bring the handles together in front of your chest and squeeze for a beat.', 'Open slowly, only as far as the shoulder stays comfortable — set the start pin forward if it reaches too far back.'] },
  lowcablefly:  { steps: ['Set both pulleys at the lowest notch and take a handle in each hand.', 'Step forward into a split stance, arms down and slightly out, palms forward.', 'Scoop both hands up and together until they meet at eye level.', 'Lower slowly along the same arc. Keep the weight light enough that the chest, not the shoulder, is doing it.'] },
  sapulldown:   { steps: ['Set a pulley high with a straight bar or rope. Stand a step back, hinge forward a few degrees.', 'Arms straight out in front, hands just above head height — feel the lats stretch.', 'Keeping the elbows locked soft, sweep the bar down in an arc to your thighs.', 'Return slowly to the stretch. If your ribs flare or you lean back, it is too heavy.'] },
  incrow:       { steps: ['Set a bench to 30–45° and lie chest-down on it, a dumbbell in each hand.', 'Let the arms hang straight and the shoulder blades spread.', 'Row both dumbbells toward your hips, elbows close to your sides.', 'Squeeze the shoulder blades together, then lower all the way. Your chest never leaves the bench.'] },
  ngpulldown:   { steps: ['Clip on a neutral-grip (palms-facing) handle and lock your thighs under the pad.', 'Start with the arms fully stretched, chest lifted slightly.', 'Pull the handle to your upper chest, driving the elbows down toward your ribs.', 'Let it rise under control to a full stretch. Stay upright — no swinging back.'] },
  sacablerow:   { steps: ['Sit at a low cable with a single handle, feet braced, free hand on your knee.', 'Let the working arm reach forward until the shoulder blade slides round your ribs.', 'Pull the elbow back past your side without twisting your torso.', 'Return to the long reach every rep. All reps one side, then swap.'] },
  machshoulder: { steps: ['Set the seat so the handles start level with your ears or just below.', 'Back flat against the pad, feet planted, neutral grips if there are any.', 'Press up until your arms are nearly straight — stop short of any pinch in the shoulder.', 'Lower slowly to the start. If the bottom position pinches, raise the seat a notch.'] },
  machlatraise: { steps: ['Sit facing the pad, forearms or elbows against the arm pads.', 'Keep your shoulders down away from your ears.', 'Raise the elbows out to the sides until they are level with your shoulders.', 'Lower over three seconds. No bouncing out of the bottom.'] },
  cablereardelt:{ steps: ['Set two pulleys at shoulder height. Take the left cable in your right hand and the right cable in your left.', 'Step back so the cables cross in front of you, arms straight out ahead.', 'Sweep both arms out wide and slightly back, like opening a pair of doors.', 'Return slowly until your hands cross again. Shoulders stay down the whole time.'] },
  dbcurl:       { steps: ['Sit on a bench set upright, back against the pad, a dumbbell in each hand, palms forward.', 'Curl both dumbbells up without letting the elbows drift forward.', 'Squeeze at the top for a beat.', 'Lower over three seconds to a full stretch. No rocking — that is what the bench is for.'] },
  revcurl:      { steps: ['Take an EZ bar with an overhand grip on the angled parts, hands shoulder-width.', 'Stand tall, elbows pinned to your sides.', 'Curl the bar up, keeping the wrists straight.', 'Lower slowly. Start lighter than you think — the forearms give out long before the biceps.'] },
  machdip:      { steps: ['Sit in the machine, belt or pads snug, hands on the handles beside your hips.', 'Tuck your elbows in and keep your chest up.', 'Press the handles down until your arms are straight.', 'Let them rise until your upper arms are about level with the floor, then press again.'] },
  slegext:      { steps: ['Set the machine as for a normal leg extension, then work one leg.', 'Extend to a full lockout and hold the squeeze for two seconds.', 'Lower over three seconds.', 'Finish all the reps on the weaker leg first, then match them on the other.'] },
  lyingcurl:    { steps: ['Lie face down, knees just off the end of the bench, pad on the back of your ankles.', 'Press your hips into the bench and keep them there.', 'Curl your heels toward your backside as far as the machine allows.', 'Lower slowly to nearly straight. No hip lift, no jerk at the start.'] },
  gbridge:      { steps: ['Lie on your back, knees bent, feet flat and hip-width, a dumbbell or plate resting across your hips.', 'Flatten your ribs down, then lift your hips until knees, hips and shoulders line up.', 'Squeeze your glutes hard for two seconds — the lift comes from the hips, not from arching the back.', 'Lower slowly. Start with bodyweight if the back is at all unsure.'] },
  hipabd:       { steps: ['Sit tall in the machine with the pads on the outside of your knees.', 'Push your knees apart, stopping short of any pull in the groin.', 'Pause for a second at the widest point.', 'Return slowly without letting the weight stack touch down.'] },
  addsqueeze:   { steps: ['Lie on your back, knees bent, feet flat. Put a ball, foam roller or rolled towel between your knees.', 'Squeeze it at about half effort — firm, not maximal.', 'Hold for the time, breathing normally.', 'Pain should stay at 2 out of 10 or less. If it rises, squeeze less hard; if it is sharp, stop.'] },
  copenshort:   { steps: ['Lie on your side, forearm on the floor, elbow under your shoulder.', 'Rest the inside of your top KNEE on a bench, bottom leg underneath.', 'Lift your hips so your body is a straight line and hold.', 'Stop if the groin becomes sharp. Same time on the other side.'] },
  deadbug:      { steps: ['Lie on your back, arms straight up, hips and knees bent to 90°.', 'Press your lower back into the floor and keep it there.', 'Slowly lower one arm overhead and the opposite leg toward the floor.', 'Return and swap sides. The rep count is per side.'] },
  plank:        { steps: ['Forearms on the floor, elbows under shoulders, legs straight.', 'Squeeze your glutes and tuck your tailbone slightly.', 'Pull your elbows toward your toes without moving them — everything tightens.', 'Hold for the time. End the set the moment your hips sag.'] },
};
/* Two exercises that were swap-only until now and so never owed anyone
   steps. The leg day can schedule both. */
Object.assign(PHYS_HOWTO, {
  adductor:  { steps: ['Sit tall in the machine with the pads on the inside of your knees, set to a start position that is a stretch but not a strain.', 'Squeeze your knees together under control.', 'Pause for a second with the pads touching.', 'Let them open slowly over three seconds. Never let the stack drop you into the stretch.'] },
  sideplank: { steps: ['Lie on your side, forearm on the floor, elbow under your shoulder, legs straight and stacked.', 'Lift your hips until your body is one straight line.', 'Raise the top leg a little and hold it there.', 'Hold for the time, hips high. Same on the other side.'] },
});
const PHYS_MUSCLES = {
  pecdeck: ['chest'], lowcablefly: ['chest'], sapulldown: ['back'], incrow: ['back'], ngpulldown: ['back'], sacablerow: ['back'],
  machshoulder: ['shoulders'], machlatraise: ['shoulders'], cablereardelt: ['shoulders', 'back'],
  dbcurl: ['biceps'], revcurl: ['biceps'], machdip: ['triceps', 'chest'],
  slegext: ['quads'], lyingcurl: ['hams'], gbridge: ['glutes'], hipabd: ['glutes'], addsqueeze: ['adductors'], copenshort: ['adductors', 'core'],
  deadbug: ['core'], plank: ['core'],
};
Object.assign(EXERCISES, PHYS_EXERCISES);
Object.assign(INSIGHTS, PHYS_INSIGHTS);
Object.assign(HOWTO, PHYS_HOWTO);
Object.assign(MUSCLE_MAP, PHYS_MUSCLES);
for (const id in PHYS_HOWTO) if (EXERCISES[id]) Object.assign(EXERCISES[id], PHYS_INSIGHTS[id] || {}, PHYS_HOWTO[id]);

/* ---- joint risk ----
   [back, groin, shoulder], each 0-2:
     0  loads the area little or not at all — fine even when it is flared
     1  loads it moderately, or in a supported / self-limiting way — fine
        once it is settling
     2  loads it hard or at end range — only when it is clear
   A status of Protect (2) allows only 0s, Careful (1) allows 0-1, Clear (0)
   allows everything: an exercise is allowed when risk <= 2 - status.
   These are programming judgements, not diagnoses. The ones that came from
   this athlete's own log rather than first principles: cable flyes hurt the
   left shoulder (28 Sep) while the pec-deck did not; squats produced the
   groin soreness (13 Oct) and the back pain (10-24 Nov); the RDL produced
   back pain (13 Nov). Anything not listed is treated as 0 — and a test
   asserts that nothing a pool can schedule is left unlisted. */
const PHYS_RISK = {
  // chest
  bench: [0, 0, 1], dbbench: [0, 0, 1], machpress: [0, 0, 0], incline: [0, 0, 1], incmach: [0, 0, 0], pushup: [0, 0, 1],
  pecdeck: [0, 0, 1], lowcablefly: [0, 0, 1], cableflye: [0, 0, 2], dbflye: [0, 0, 2], pullover: [0, 0, 2], dip: [0, 0, 2],
  closegrip: [0, 0, 1], diamondpu: [0, 0, 1], machdip: [0, 0, 1],
  // back
  pullup: [0, 0, 1], latpull: [0, 0, 1], ngpulldown: [0, 0, 1], assistpull: [0, 0, 1], sapulldown: [0, 0, 1],
  csrow: [0, 0, 0], sealrow: [0, 0, 0], incrow: [0, 0, 0], cablerow: [1, 0, 0], sacablerow: [1, 0, 0], dbrow: [1, 0, 0],
  tbarrow: [2, 0, 0], pendlayrow: [2, 0, 0],
  // shoulders
  ohp: [2, 0, 2], dbshoulder: [1, 0, 1], machshoulder: [0, 0, 1], landmine: [1, 0, 0],
  latraise: [0, 0, 0], cablelatraise: [0, 0, 0], machlatraise: [0, 0, 0], uprightrow: [0, 0, 2],
  reardelt: [1, 0, 0], revpec: [0, 0, 0], facepull: [0, 0, 0], cablereardelt: [0, 0, 0], bandpull: [0, 0, 0],
  // arms
  bbcurl: [1, 0, 0], dragcurl: [1, 0, 0], revcurl: [0, 0, 0], hammercurl: [0, 0, 0], dbcurl: [0, 0, 0], inclinecurl: [0, 0, 1],
  bayesiancurl: [0, 0, 1], preachercurl: [0, 0, 0], spidercurl: [0, 0, 0], cablecurl: [0, 0, 0], concurl: [0, 0, 0],
  pushdown: [0, 0, 0], overheadext: [0, 0, 1], ropeext: [0, 0, 1], skullcrusher: [0, 0, 0], kickback: [1, 0, 0],
  // legs
  squat: [2, 2, 0], frontsquat: [2, 1, 0], hacksquat: [1, 0, 0], legpress: [1, 0, 0], slpress: [1, 0, 0], gobletsquat: [1, 0, 0],
  sissysquat: [0, 0, 0], bss: [1, 1, 0], revlunge: [1, 1, 0], walkinglunge: [1, 1, 0], stepup: [1, 0, 0],
  legext: [0, 0, 0], slegext: [0, 0, 0], legcurl: [0, 0, 0], lyingcurl: [1, 0, 0],
  rdl: [2, 0, 0], trapbar: [2, 0, 0], goodmorning: [2, 0, 0], slrdl: [2, 0, 0], bstance: [2, 0, 0], cableslrdl: [2, 0, 0],
  backext: [1, 0, 0], pullthrough: [1, 0, 0], hipthrust: [1, 0, 0], glutebridge: [1, 0, 0], slhipthrust: [0, 1, 0], gbridge: [0, 0, 0],
  hipabd: [0, 0, 0], adductor: [0, 2, 0], copen: [0, 2, 0], copenshort: [0, 1, 0], addsqueeze: [0, 0, 0], sideplank: [0, 0, 0],
  calfstand: [1, 0, 0], smithcalf: [1, 0, 0], donkeycalf: [1, 0, 0], slcalf: [0, 0, 0], lpcalf: [0, 0, 0], calfseat: [0, 0, 0],
  slcalfseat: [0, 0, 0], bkcalfpress: [0, 0, 0], seatedcalfdb: [0, 0, 0],
  // trunk
  deadbug: [0, 0, 0], plank: [0, 0, 0], pallof: [0, 0, 0], bandpallof: [0, 0, 0], cablechop: [1, 0, 0], cablecrunch: [1, 0, 0],
  reversecrunch: [1, 0, 0], hangraise: [1, 0, 1], declinesitup: [2, 0, 0], abwheel: [2, 0, 1], carry: [1, 0, 0], safarmer: [1, 0, 0],
  // jumps and tests
  boxjump: [2, 2, 0], broadjump: [2, 2, 0], depthdrop: [2, 2, 0], benchmax: [0, 0, 1], chinmax: [0, 0, 1], abmax: [1, 0, 1],
};
function physRisk(exId) { return PHYS_RISK[exId] || [0, 0, 0]; }
/* inj: { back, groin, shoulder } each 0 (clear) … 2 (protect). Missing = 0. */
function physInj(inj) {
  const o = {};
  for (const a of PHYS_AREAS) o[a] = Math.max(0, Math.min(2, Math.round((inj && inj[a]) || 0)));
  return o;
}
function physAllowed(exId, inj) {
  const r = physRisk(exId), s = physInj(inj);
  return PHYS_AREAS.every((a, i) => r[i] <= 2 - s[a]);
}
/* The areas whose current status rules an exercise out. */
function physBlockedBy(exId, inj) {
  const r = physRisk(exId), s = physInj(inj);
  return PHYS_AREAS.filter((a, i) => r[i] > 2 - s[a]);
}
/* Which flagged areas an exercise leans on at all — used to keep the
   end-of-set intensity techniques off anything near a sore joint. */
function physTouches(exId, inj) {
  const r = physRisk(exId), s = physInj(inj);
  return PHYS_AREAS.filter((a, i) => r[i] > 0 && s[a] > 0);
}

/* ---- block themes ----
   One weekly skeleton, four characters. A theme decides which member of
   each slot's pool leads, the rep ranges, the rest, which pairs run as
   supersets and what the last set of an accessory looks like. None of it
   is claimed to grow more muscle than the others: rep ranges from 5 to 20+
   grow about the same when sets end near failure [H3], supersets save time
   without costing growth, and the techniques are a way to get close to
   failure quickly. What the rotation buys is that it does not feel like
   the same month four times — which is the complaint this exists to fix —
   while each block still biases selection toward something real: support
   while joints settle, long muscle lengths [P10], work per minute, load. */
const PHYS_THEMES = [
  { key: 'rebuild', name: 'Rebuild', tag: 'Supported positions · slow lowering · supersets throughout',
    blurb: 'Machines, cables and chest-supported work, three seconds down on every rep. Everything runs as supersets, so a session is about 40 minutes.',
    why: 'Chest, back, delts and arms keep growing while the back and groin settle — nothing in this block loads the spine.',
    ranges: { comp: [8, 12], iso: [10, 15], core: [10, 15] }, rest: { comp: 105, iso: 60, core: 40 }, pairRest: { comp: 75, iso: 45 }, pairs: ['A', 'B', 'C', 'D'], tech: 'tempo' },
  { key: 'stretch', name: 'Stretch', tag: 'Long muscle lengths · lengthened partials',
    blurb: 'The exercise that loads each muscle at its longest leads every slot. From week 2 the last set of each accessory ends with half-reps in the stretched half. Everything is paired, so a session is about 40 minutes.',
    why: 'Training a muscle at long length grows it at least as well as full range, and for several muscles better. New exercises, same weekly shape.',
    ranges: { comp: [8, 12], iso: [10, 15], core: [10, 15] }, rest: { comp: 105, iso: 60, core: 40 }, pairRest: { comp: 75, iso: 45 }, pairs: ['A', 'B', 'C', 'D'], tech: 'lp' },
  { key: 'density', name: 'Density', tag: 'Supersets everywhere · myo-reps · 45 minutes',
    blurb: 'Every pair is a superset and the rests come down. From week 2 the last set of each accessory is a myo-rep set. Higher reps, lighter weights, a lot of work per minute.',
    why: 'Same weekly sets in less time, and a rest for the joints after the heavier blocks. High reps taken close to failure grow as well as low ones.',
    ranges: { comp: [10, 15], iso: [12, 20], core: [12, 20] }, rest: { comp: 90, iso: 60, core: 40 }, pairRest: { comp: 60, iso: 40 }, pairs: ['A', 'B', 'C', 'D'], tech: 'myo' },
  { key: 'strength', name: 'Strength', tag: 'Heavier compounds · alternating sets · rep-PR week',
    blurb: 'Compounds drop to 5–8 reps, accessories to 8–12. The main lifts alternate — a press, then a pull, then two full minutes — so every muscle gets a long rest without a long session. Week 4 ends each main lift with an all-out set.',
    why: 'Heavier loading for the same muscle, a different feel under the bar, and a clear set of numbers to beat at the end.',
    ranges: { comp: [5, 8], iso: [8, 12], core: [8, 12] }, rest: { comp: 120, iso: 75, core: 45 }, pairRest: { comp: 90, iso: 60 }, pairs: ['A', 'B', 'C', 'D'], tech: null },
];
const PHYS_PAIR_GAP = 15;   // seconds between the two halves of a superset — walking distance, not a rest
/* The four weeks of a block. `rir` is reps left in the tank, [fewest, most].
   Week 1 is deliberately the easy one: the exercises are new, so the job is
   finding the weights, and it doubles as the lighter week after the last
   block's peak [P5]. */
const PHYS_ARC = [
  { key: 'calibrate', name: 'Calibrate', rir: [2, 3], note: 'The one lighter week of the block: new lifts find their weights, familiar ones match last time with 2–3 reps in hand. One more rep every session from next week.' },
  { key: 'build', name: 'Build', rir: [1, 2], note: 'Beat last week: a rep here, the next weight there. Stop with 1–2 reps left.' },
  { key: 'push', name: 'Push', rir: [1, 2], note: 'One more set on the priority lifts. Still 1–2 reps left on each set.' },
  { key: 'peak', name: 'Peak', rir: [0, 1], note: 'The hard week. The last set of every exercise goes to the limit — then the exercises change.' },
];
const PHYS_TECH = {
  tempo: { name: 'Slow lowering', every: true, text: 'Three seconds down on every rep.' },
  lp:    { name: 'Lengthened partials', text: 'Last set: when you cannot finish another full rep, keep going with 4–6 half-reps in the stretched half of the movement.' },
  myo:   { name: 'Myo-reps', text: 'Last set: after your final rep, rest 15 seconds and do 3–5 more reps. Repeat until you have done three mini-sets or cannot get 3.' },
  amrap: { name: 'Rep-out', text: 'Last set: as many clean reps as you can. This is the number the next block has to beat.' },
};
/* Exercises where half-reps in the stretched half are safe and worth doing. */
const PHYS_LP = new Set(['latpull', 'ngpulldown', 'csrow', 'incrow', 'sealrow', 'sacablerow', 'sapulldown', 'legcurl', 'lyingcurl', 'legext', 'slegext',
  'calfseat', 'lpcalf', 'slcalf', 'calfstand', 'preachercurl', 'inclinecurl', 'bayesiancurl', 'dbcurl', 'cablecurl', 'overheadext', 'ropeext',
  'skullcrusher', 'latraise', 'cablelatraise', 'machlatraise', 'pecdeck', 'lowcablefly', 'cableflye', 'revpec', 'cablereardelt']);
/* Rep (or seconds) ranges that belong to the exercise rather than the theme. */
const PHYS_FIXED_RANGE = {
  plank: [30, 60], sideplank: [20, 40], copen: [20, 40], copenshort: [15, 30], addsqueeze: [20, 30],
  deadbug: [8, 12], slhipthrust: [10, 15], gbridge: [10, 15], hipabd: [12, 20], adductor: [12, 15], pallof: [10, 15],
  calfseat: [10, 15], lpcalf: [10, 15], slcalf: [10, 15], calfstand: [8, 12],
};
function physRange(exId, kind, theme) {
  if (PHYS_FIXED_RANGE[exId]) return PHYS_FIXED_RANGE[exId].slice();
  const r = (theme || PHYS_THEMES[0]).ranges;
  return (r[kind] || r.iso).slice();
}

/* ---- the week ----
   Each slot names a job, not an exercise. `pool` is the ordered candidates
   per theme: the first one the current injury status allows is used, the
   rest are what the swap sheet and the block picker offer. `ss` is the
   superset letter, `pri` adds a set in weeks 3-4, `anchor` marks the lifts
   the scoreboard follows. Order inside a session is priority order, so a
   time cap takes work off the end. */
const physPool = (rebuild, stretch, density, strength) => ({ rebuild, stretch, density, strength });
const PHYS_SESSIONS = {
  physCBA: { title: 'Chest & Back A', short: 'Chest & Back A', note: 'An incline press and pull-ups lead; a second press and row, then a fly and a lat isolation.', focus: 'upper', slots: [
    { k: 'press1', cat: 'Incline press', kind: 'comp', sets: 3, ss: 'A', pri: true, anchor: true, pool: physPool(['incline', 'incmach', 'machpress'], ['incline', 'incmach', 'machpress'], ['incmach', 'incline', 'machpress'], ['bench', 'dbbench', 'machpress']) },
    { k: 'pull1', cat: 'Vertical pull', kind: 'comp', sets: 3, ss: 'A', pri: true, anchor: true, pool: physPool(['pullup', 'ngpulldown', 'latpull', 'csrow'], ['ngpulldown', 'pullup', 'latpull', 'sealrow'], ['latpull', 'ngpulldown', 'incrow'], ['pullup', 'latpull', 'csrow']) },
    { k: 'press2', cat: 'Flat press', kind: 'comp', sets: 3, ss: 'B', pool: physPool(['machpress', 'dbbench', 'incmach'], ['machpress', 'incmach', 'dbbench'], ['machpress', 'pushup', 'incmach'], ['machpress', 'dbbench', 'incmach']) },
    { k: 'row1', cat: 'Row', kind: 'comp', sets: 3, ss: 'B', pool: physPool(['csrow', 'sealrow', 'incrow'], ['sealrow', 'incrow', 'csrow'], ['csrow', 'incrow', 'sealrow'], ['tbarrow', 'csrow', 'sealrow']) },
    { k: 'fly1', cat: 'Chest fly', kind: 'iso', sets: 2, ss: 'C', pri: true, pool: physPool(['pecdeck', 'lowcablefly'], ['cableflye', 'pecdeck', 'lowcablefly'], ['pecdeck', 'lowcablefly'], ['pecdeck', 'lowcablefly']) },
    { k: 'lats1', cat: 'Lat isolation', kind: 'iso', sets: 2, ss: 'C', pri: true, pool: physPool(['sapulldown', 'incrow'], ['pullover', 'sapulldown', 'incrow'], ['sapulldown', 'incrow'], ['sapulldown', 'incrow']) },
    { k: 'rear1', cat: 'Rear delts', kind: 'iso', sets: 2, ss: null, pool: physPool(['facepull', 'cablereardelt', 'revpec'], ['cablereardelt', 'facepull', 'revpec'], ['revpec', 'facepull'], ['facepull', 'revpec']) },
  ] },
  physSA: { title: 'Shoulders & Arms', short: 'Shoulders & Arms', note: 'A shoulder press, side and rear delts, then two curls and two triceps lifts.', focus: 'upper', slots: [
    { k: 'ohp', cat: 'Shoulder press', kind: 'comp', sets: 3, ss: null, anchor: true, pool: physPool(['machshoulder', 'landmine', 'dbshoulder', 'machlatraise'], ['dbshoulder', 'machshoulder', 'landmine', 'machlatraise'], ['machshoulder', 'landmine', 'machlatraise'], ['dbshoulder', 'machshoulder', 'landmine', 'machlatraise']) },
    { k: 'side1', cat: 'Side delts', kind: 'iso', sets: 3, ss: 'B', pri: true, pool: physPool(['cablelatraise', 'latraise', 'machlatraise'], ['cablelatraise', 'latraise', 'machlatraise'], ['machlatraise', 'latraise', 'cablelatraise'], ['latraise', 'cablelatraise', 'machlatraise']) },
    { k: 'rear2', cat: 'Rear delts', kind: 'iso', sets: 3, ss: 'B', pool: physPool(['revpec', 'cablereardelt', 'facepull'], ['cablereardelt', 'revpec', 'facepull'], ['revpec', 'facepull', 'cablereardelt'], ['revpec', 'cablereardelt', 'facepull']) },
    { k: 'bi1', cat: 'Biceps · main', kind: 'iso', sets: 3, ss: 'C', pri: true, anchor: true, pool: physPool(['preachercurl', 'dbcurl', 'cablecurl'], ['inclinecurl', 'preachercurl', 'dbcurl'], ['cablecurl', 'dbcurl', 'preachercurl'], ['preachercurl', 'dbcurl', 'cablecurl']) },
    { k: 'tri1', cat: 'Triceps · overhead', kind: 'iso', sets: 3, ss: 'C', pri: true, anchor: true, pool: physPool(['ropeext', 'overheadext', 'skullcrusher', 'pushdown'], ['overheadext', 'ropeext', 'skullcrusher', 'pushdown'], ['pushdown', 'ropeext', 'skullcrusher'], ['skullcrusher', 'ropeext', 'pushdown']) },
    { k: 'bi2', cat: 'Biceps · second', kind: 'iso', sets: 2, ss: 'D', pool: physPool(['hammercurl', 'concurl', 'cablecurl'], ['spidercurl', 'hammercurl', 'concurl'], ['hammercurl', 'concurl', 'dbcurl'], ['hammercurl', 'cablecurl', 'concurl']) },
    { k: 'tri2', cat: 'Triceps · second', kind: 'iso', sets: 2, ss: 'D', pool: physPool(['pushdown', 'skullcrusher', 'kickback'], ['skullcrusher', 'pushdown', 'kickback'], ['kickback', 'skullcrusher', 'pushdown'], ['pushdown', 'ropeext', 'kickback']) },
  ] },
  physLegs: { title: 'Legs & Core', short: 'Legs & Core', note: 'Quads, hamstrings, hips and calves, plus the outer-hip and groin rebuild work and the trunk.', focus: 'legs', slots: [
    { k: 'quad1', cat: 'Quads · main', kind: 'comp', sets: 3, ss: 'A', anchor: true, pool: physPool(['legpress', 'hacksquat', 'legext'], ['hacksquat', 'legpress', 'legext'], ['legpress', 'gobletsquat', 'legext'], ['squat', 'hacksquat', 'legpress', 'legext']) },
    { k: 'quad2', cat: 'Quads · isolation', kind: 'iso', sets: 3, ss: 'B', pool: physPool(['legext', 'slegext'], ['legext', 'slegext'], ['legext', 'slegext'], ['legext', 'slegext']) },
    { k: 'ham1', cat: 'Hamstring curl', kind: 'iso', sets: 3, ss: 'B', keep: true, pool: physPool(['legcurl', 'lyingcurl'], ['legcurl', 'lyingcurl'], ['legcurl', 'lyingcurl'], ['legcurl', 'lyingcurl']) },
    { k: 'hinge', cat: 'Hips · hinge', kind: 'comp', sets: 3, ss: 'A', pool: physPool(['backext', 'hipthrust', 'gbridge'], ['rdl', 'backext', 'gbridge'], ['hipthrust', 'pullthrough', 'slhipthrust', 'gbridge'], ['rdl', 'hipthrust', 'gbridge']) },
    { k: 'calf', cat: 'Calves', kind: 'iso', sets: 3, ss: 'C', keep: true, pool: physPool(['calfseat', 'lpcalf', 'slcalf'], ['lpcalf', 'slcalf', 'calfseat'], ['calfseat', 'slcalf', 'lpcalf'], ['calfstand', 'lpcalf', 'calfseat']) },
    { k: 'abd', cat: 'Outer hip', kind: 'rehab', sets: 2, ss: 'C', pool: physPool(['hipabd', 'sideplank'], ['hipabd', 'sideplank'], ['hipabd', 'sideplank'], ['hipabd', 'sideplank']) },
    { k: 'add', cat: 'Groin rebuild', kind: 'rehab', sets: 3, ss: 'D', pool: physPool(['adductor', 'copenshort', 'addsqueeze'], ['copen', 'copenshort', 'addsqueeze'], ['adductor', 'copenshort', 'addsqueeze'], ['copen', 'copenshort', 'addsqueeze']) },
    { k: 'core1', cat: 'Trunk', kind: 'core', sets: 2, ss: 'D', pool: physPool(['pallof', 'deadbug', 'plank'], ['cablecrunch', 'deadbug', 'plank'], ['reversecrunch', 'plank', 'deadbug'], ['cablecrunch', 'pallof', 'plank']) },
  ] },
  physCBB: { title: 'Chest & Back B', short: 'Chest & Back B', note: 'A flat press and pulldowns lead; upper chest, a second row, side delts and abs.', focus: 'upper', slots: [
    { k: 'press3', cat: 'Flat press', kind: 'comp', sets: 3, ss: 'A', pri: true, anchor: true, pool: physPool(['dbbench', 'machpress', 'incmach'], ['dbbench', 'machpress', 'incmach'], ['dbbench', 'incmach', 'machpress'], ['incline', 'incmach', 'machpress']) },
    { k: 'pull2', cat: 'Lat pulldown', kind: 'comp', sets: 3, ss: 'A', pri: true, anchor: true, pool: physPool(['latpull', 'ngpulldown', 'incrow'], ['latpull', 'ngpulldown', 'incrow'], ['ngpulldown', 'latpull', 'sealrow'], ['latpull', 'ngpulldown', 'sealrow']) },
    { k: 'press4', cat: 'Upper-chest press', kind: 'comp', sets: 3, ss: 'B', pool: physPool(['incmach', 'pushup', 'machpress'], ['pushup', 'incmach', 'machpress'], ['pushup', 'incmach', 'machpress'], ['incmach', 'dbbench', 'machpress']) },
    { k: 'row2', cat: 'Row', kind: 'comp', sets: 3, ss: 'B', pool: physPool(['incrow', 'sealrow', 'csrow'], ['sacablerow', 'incrow', 'sealrow'], ['cablerow', 'incrow', 'sealrow'], ['dbrow', 'sealrow', 'incrow']) },
    { k: 'fly2', cat: 'Chest fly', kind: 'iso', sets: 2, ss: 'C', pri: true, pool: physPool(['lowcablefly', 'pecdeck'], ['lowcablefly', 'pecdeck'], ['lowcablefly', 'pecdeck'], ['lowcablefly', 'pecdeck']) },
    { k: 'side2', cat: 'Side delts', kind: 'iso', sets: 3, ss: 'C', pool: physPool(['latraise', 'machlatraise', 'cablelatraise'], ['latraise', 'machlatraise', 'cablelatraise'], ['cablelatraise', 'latraise', 'machlatraise'], ['machlatraise', 'latraise', 'cablelatraise']) },
    { k: 'abs1', cat: 'Abs', kind: 'core', sets: 2, ss: 'D', pool: physPool(['deadbug', 'plank', 'pallof'], ['reversecrunch', 'deadbug', 'plank'], ['cablecrunch', 'plank', 'deadbug'], ['hangraise', 'cablecrunch', 'plank']) },
  ] },
  physAS: { title: 'Arms & Delts', short: 'Arms & Delts', note: 'The pump day: curls and triceps lead, then side and rear delts, forearms and abs.', focus: 'upper', slots: [
    { k: 'bi3', cat: 'Biceps · main', kind: 'iso', sets: 3, ss: 'A', pri: true, anchor: true, pool: physPool(['bbcurl', 'dbcurl', 'cablecurl'], ['bayesiancurl', 'dbcurl', 'cablecurl'], ['spidercurl', 'cablecurl', 'dbcurl'], ['bbcurl', 'dbcurl', 'cablecurl']) },
    { k: 'tri3', cat: 'Triceps · main', kind: 'iso', sets: 3, ss: 'A', pri: true, anchor: true, pool: physPool(['skullcrusher', 'machdip', 'pushdown'], ['ropeext', 'skullcrusher', 'pushdown'], ['ropeext', 'skullcrusher', 'pushdown'], ['closegrip', 'machdip', 'skullcrusher', 'pushdown']) },
    { k: 'side3', cat: 'Side delts', kind: 'iso', sets: 3, ss: 'B', pri: true, pool: physPool(['machlatraise', 'cablelatraise', 'latraise'], ['machlatraise', 'latraise', 'cablelatraise'], ['latraise', 'machlatraise', 'cablelatraise'], ['cablelatraise', 'latraise', 'machlatraise']) },
    { k: 'rear3', cat: 'Rear delts', kind: 'iso', sets: 3, ss: 'B', pool: physPool(['cablereardelt', 'facepull', 'revpec'], ['revpec', 'facepull', 'cablereardelt'], ['facepull', 'cablereardelt', 'revpec'], ['facepull', 'revpec', 'cablereardelt']) },
    { k: 'bi4', cat: 'Biceps · second', kind: 'iso', sets: 2, ss: 'C', pool: physPool(['cablecurl', 'hammercurl', 'concurl'], ['preachercurl', 'spidercurl', 'cablecurl'], ['hammercurl', 'dbcurl', 'concurl'], ['hammercurl', 'cablecurl', 'concurl']) },
    { k: 'tri4', cat: 'Triceps · second', kind: 'iso', sets: 2, ss: 'C', pool: physPool(['machdip', 'pushdown', 'kickback'], ['pushdown', 'machdip', 'kickback'], ['pushdown', 'kickback', 'machdip'], ['ropeext', 'pushdown', 'kickback']) },
    { k: 'fore', cat: 'Forearms', kind: 'iso', sets: 2, ss: 'D', pool: physPool(['revcurl', 'hammercurl', 'concurl'], ['revcurl', 'hammercurl', 'concurl'], ['revcurl', 'hammercurl', 'concurl'], ['revcurl', 'hammercurl', 'concurl']) },
    { k: 'abs2', cat: 'Abs', kind: 'core', sets: 2, ss: 'D', pool: physPool(['plank', 'pallof', 'deadbug'], ['cablecrunch', 'plank', 'deadbug'], ['reversecrunch', 'deadbug', 'plank'], ['cablecrunch', 'pallof', 'plank']) },
  ] },
};
const PHYS_ORDER = ['physCBA', 'physSA', 'physLegs', 'physCBB', 'physAS'];
/* Mon … Sun. Legs sit between the two pairs of upper days; the two days off
   the weights are the cardio days. */
const PHYS_LAYOUT = ['physCBA', 'physSA', 'physLegs', 'z2', 'physCBB', 'physAS', 'walk'];
/* Everything a slot could ever resolve to, this theme's order first. */
function physSlotOptions(slot, themeKey) {
  const out = [];
  const add = id => { if (!out.includes(id)) out.push(id); };
  if (themeKey && slot.pool[themeKey]) slot.pool[themeKey].forEach(add);
  for (const t of PHYS_THEMES) (slot.pool[t.key] || []).forEach(add);
  return out;
}

/* Where a date sits in the programme. Null before it starts; it does not end
   — the themes simply keep cycling — so a session opened after the calendar
   runs out still materialises. */
function physWhere(dateISO) {
  if (!dateISO || dateISO < PHYS_START) return null;
  const wk = weeksSince(PHYS_START, dateISO);
  const block = Math.floor(wk / PHYS_BLOCK_WEEKS);
  const week = (wk % PHYS_BLOCK_WEEKS) + 1;
  const start = dadd(PHYS_START, block * PHYS_BLOCK_WEEKS * 7);
  return {
    n: wk + 1, block, week, cycle: Math.floor(block / PHYS_THEMES.length),
    theme: PHYS_THEMES[block % PHYS_THEMES.length], arc: PHYS_ARC[week - 1],
    start, end: dadd(start, PHYS_BLOCK_WEEKS * 7 - 1),
  };
}
function physPhaseLabel(w) { return `Physique — block ${w.block + 1} · ${w.theme.name} · week ${w.week}`; }
function isPhysTpl(tplId) { return !!PHYS_SESSIONS[tplId]; }

/* Turn a session's slots into real exercises for a date.
   picks: { [block]: { 'tplId.slot': exId } } — the athlete's own choice for
          this block. Honoured only while the status allows it.
   opts:  { injuries, recover, noTech }
   Returns the shape every template has — { title, est, items } — where each
   item is [exId, sets, bottomOfRange, meta]. The fourth element carries
   what the legacy three never needed: the range, the superset letter, the
   rest, the technique and what else the slot could have been. */
function materializePhys(tplId, dateISO, picks, opts) {
  const sess = PHYS_SESSIONS[tplId];
  if (!sess) return null;
  opts = opts || {};
  const inj = physInj(opts.injuries);
  const w = physWhere(dateISO) || physWhere(PHYS_START);
  const theme = w.theme;
  const blockPicks = (picks && picks[w.block]) || {};
  const used = new Set();
  const items = [], dropped = [];
  for (const sl of sess.slots) {
    const themed = sl.pool[theme.key] || [];
    const all = physSlotOptions(sl, theme.key);
    const ok = id => physAllowed(id, inj) && !used.has(id) && !!EXERCISES[id];
    let cands = themed.filter(ok), fellBack = false;
    if (!cands.length) { cands = all.filter(ok); fellBack = true; }
    if (!cands.length) { dropped.push(sl.cat); continue; }
    const pick = blockPicks[tplId + '.' + sl.k];
    const first = themed[0];
    const exId = (pick && all.includes(pick) && ok(pick)) ? pick : (fellBack ? cands[0] : cands[w.cycle % cands.length]);
    used.add(exId);
    const ex = EXERCISES[exId];
    const range = physRange(exId, sl.kind, theme);
    let sets = sl.sets + (w.week >= 3 && sl.pri ? 1 : 0);
    if (opts.recover) sets = Math.max(1, Math.ceil(sets / 2));
    const loadable = ex.mode === 'reps';
    let tech = null;
    if (!opts.recover && !opts.noTech) {
      if (w.week === PHYS_BLOCK_WEEKS && sl.anchor && loadable) tech = 'amrap';
      else if (theme.tech === 'tempo' && loadable) tech = 'tempo';
      else if (theme.tech === 'lp' && w.week >= 2 && sl.kind === 'iso' && PHYS_LP.has(exId) && !physTouches(exId, inj).length) tech = 'lp';
      else if (theme.tech === 'myo' && w.week >= 2 && sl.kind === 'iso' && loadable) tech = 'myo';
    } else if (theme.tech === 'tempo' && loadable) tech = 'tempo';
    items.push([exId, sets, range[0], {
      slot: tplId + '.' + sl.k, cat: sl.cat, kind: sl.kind, range, ss: theme.pairs.includes(sl.ss) ? sl.ss : null,
      rest: (theme.rest[sl.kind] || (sl.kind === 'rehab' ? 45 : theme.rest.iso)), solo: (theme.rest[sl.kind] || (sl.kind === 'rehab' ? 45 : theme.rest.iso)),
      tech, anchor: !!sl.anchor, pri: !!sl.pri, base: opts.recover ? sets : sl.sets, keep: !!sl.keep,
      /* `sub` says why this is not the block's first choice, when it is not —
         the session view shows it, so a protected joint never reads as the
         app picking a lesser exercise for no reason. */
      sub: (exId !== first && pick !== exId) ? physBlockedBy(first, inj) : [],
      first, options: all,
    }]);
  }
  /* A superset needs both halves. If a slot was dropped, or a cap later
     removes one, the survivor is a straight set. */
  const count = {};
  for (const it of items) if (it[3].ss) count[it[3].ss] = (count[it[3].ss] || 0) + 1;
  for (const it of items) {
    if (it[3].ss && count[it[3].ss] !== 2) it[3].ss = null;
    /* The pair's rest is set by its bigger half: two compounds alternating
       need longer than a curl and a pushdown. */
    if (it[3].ss) it[3].rest = theme.pairRest[items.some(o => o[3].ss === it[3].ss && o[3].kind === 'comp') ? 'comp' : 'iso'];
  }
  /* The 40-minute cap (Dan, 28 Nov: "about 45 minutes max — it tends to
     feel like a drag"). Lifting stops at 40 so the 5-minute warm-up still
     lands inside 45. When a session runs over, sets come off where they cost
     least: the last non-priority accessory first (never below two sets),
     then the extra week-3/4 set on priority lifts. The main lifts and the
     groin and hip rehab are never touched. */
  physCapItems(items, PHYS_MAX_MINS);
  return {
    title: sess.title, est: physEstMins(items), items, style: null, dropped,
    phys: { block: w.block, week: w.week, theme: theme.key, themeName: theme.name, arc: w.arc.key, arcName: w.arc.name, rir: w.arc.rir.slice(), recover: !!opts.recover },
  };
}
/* Minutes for a materialised session. A straight set costs its work plus its
   rest; a superset pays one rest for the pair plus the walk between. */
const PHYS_SET_SECS = 40, PHYS_SETUP_SECS = 75, PHYS_RAMP_SECS = 120;
const PHYS_MAX_MINS = 40;
function physCapItems(items, cap) {
  const passes = [
    it => !it[3].anchor && !it[3].pri && !it[3].keep && it[3].kind !== 'rehab' && it[1] > 2,    // plain accessories, down to two sets (calves are the only calf work of the week: kept)
    it => !it[3].anchor && it[3].pri && it[1] > it[3].base,                       // the week-3/4 bonus set on priority accessories
    it => it[3].anchor && it[1] > it[3].base,                                     // the bonus set on the main lifts, last of all
    it => it[3].kind === 'rehab' && it[1] > 2,                                   // only reached once the joints are clear and the work is insurance, not rehab
  ];
  for (const ok of passes) {
    let guard = 60;
    while (physEstMins(items) > cap && guard--) {
      let hit = null;
      for (let i = items.length - 1; i >= 0 && !hit; i--) if (ok(items[i])) hit = items[i];
      if (!hit) break;
      hit[1] -= 1;
    }
  }
  return items;
}
function physEstMins(items) {
  let secs = 0, ramped = false;
  for (const [exId, sets, , m] of items) {
    const ex = EXERCISES[exId] || {};
    const hold = ex.mode === 'time' ? ((m && m.range ? m.range[1] : 30) * (ex.perSide ? 2 : 1)) : PHYS_SET_SECS;
    const rest = m && m.ss ? (m.rest / 2 + PHYS_PAIR_GAP) : (m ? m.rest : (ex.rest || 60));
    /* Ramp-up sets for the first compound only: by the second the joints
       and the muscles are warm, and one light set is all it takes. */
    const ramp = ex.wu && m && m.kind === 'comp' ? (ramped ? PHYS_RAMP_SECS / 3 : PHYS_RAMP_SECS) : 0;
    if (ramp) ramped = true;
    secs += PHYS_SETUP_SECS + ramp + sets * (hold + rest);
  }
  return Math.max(1, Math.round(secs / 60));
}
/* Static `items` for the TEMPLATES registry — block 1, nothing flagged — so
   every legacy reader that looks a template up by id (titles, estimates,
   isLowerTpl, the catalogue) finds the usual shape. Anything that needs the
   real session goes through materializeTemplate(). */
for (const id of PHYS_ORDER) {
  const m = materializePhys(id, PHYS_START, null, null);
  TEMPLATES[id] = { title: PHYS_SESSIONS[id].title, phys: true, est: m.est, items: m.items.map(i => [i[0], i[1], i[2]]) };
}

/* =====================================================================
   DOUBLE PROGRESSION
   =====================================================================
   The rule, in one line: add reps until the first set reaches the top of
   the range with every set still inside it, then add weight and start
   again at the bottom.

   Why the FIRST set and not every set. Sets taken a rep or two from
   failure fall away — 12, 10, 9 is what an honest three sets looks like —
   so "every set at the top" can only be met by coasting the first one,
   which is the opposite of what [P2] asks for. In a nine-week simulation
   of a lifter adding a rep a week that rule never moved a single weight.
   First set at the top, last set no lower than the bottom, is the version
   that is both honest effort and reachable about once a block.

   Why this replaced the RPE ladder for these sessions. nextPrescription()
   holds the reps fixed and moves the load by a percentage, rounded to a
   0.5-1 kg step. That is right for a barbell in a strength phase. It is
   wrong for most of what a physique programme uses: dumbbells jump 2-2.5 kg,
   machine stacks 5, and "add 0.5 kg to the lateral raise" is an instruction
   nobody can carry out. With a range, most weeks progress is a rep — always
   available — and the load only moves when a whole increment has been
   earned. RPE is still logged and still read: it says how hard the reps
   were, it no longer decides the weight.

   incr: the gym's real jumps, { barbell, dumbbell, dumbbellLight, machine,
   cable, plate } in kg — ST.settings.incr over PHYS_INC.
   history: [{ date, sets:[{weight,reps,rpe,failed}], range?, tplReps? }]
   o: { range:[lo,hi], sets, arc, recover, incr, date, wasBlocked } — date is
      the session's own date and wasBlocked whether a joint kept the lift off
      the plan since it was last done; both only feed physLayoff()
   Returns { weight, reps, targets, reason, warn, phase, target, range, move }
   where `targets` is the rep goal per set, `target` is the RPE band for the
   week, and `move` is 'up' | 'down' | 'same' | 'new' | 'rescale' | 'return'. */
const PHYS_INC = { barbell: 2.5, dumbbell: 2.5, dumbbellLight: 1, machine: 5, cable: 2.5, plate: 2.5 };
/* When the next weight is a big step. A 2.5 kg dumbbell jump from 30 kg is
   8%; the same jump on a 7.5 kg face pull is a third. So before a jump of
   more than 12% the reps have to go two past the top of the range, and
   before one of more than 25%, five past — and after any such jump the
   first sessions at the new weight are EXPECTED to land under the range.
   That is not a miss, and the engine must not answer it by dropping the
   weight again (see the `justJumped` rule in physPrescription). */
const PHYS_BIG_JUMP = 0.12, PHYS_HUGE_JUMP = 0.25;
/* HOW MANY REPS BEFORE THE JUMP (audited 28 Nov). The question the rule has
   to answer is not "is the jump big?" but "after it, will the first set
   still land in the range?". Epley (the relation the rescale and the charts
   already use) answers it directly: from weight w at n reps, the same
   effort at w2 gives about 30·(w·(1+n/30)/w2 − 1) reps. So the reps needed
   on the first set at w to land on the bottom of the range at w2 are
   30·(w2/w)·(1 + lo/30) − 30, never fewer than the top of the range, and at
   most five past it. Past that cap the step is simply too coarse for the
   lift (a 5 kg pin on a 10 kg raise is +50%); the first sessions then land
   under the range by design and the hold-and-climb rule takes over.
   The old rule (+2 past the top over a 12% jump, +5 over 25%) left curls,
   raises, pushdowns and face pulls 3–5 reps under a 12–15 range after
   almost every jump. */
const PHYS_MAX_OVER = 5;
function physJumpNeed(w, w2, lo, hi) {
  const repsAt = (n, a, b) => 30 * (a * (1 + n / 30) / b - 1);
  if (!(w > 0) || !(w2 > w)) return { need: hi, expect: hi };
  const n = Math.ceil(30 * (w2 / w) * (1 + lo / 30) - 30 - 0.5);   // within half a rep of the range counts as in it
  const need = Math.max(hi, Math.min(hi + PHYS_MAX_OVER, n));
  return { need, expect: Math.round(repsAt(need, w, w2)) };
}
function physOvershoot(inc, weight, lo, hi) {
  if (lo != null && hi != null) return physJumpNeed(weight, physStepUp(weight, inc), lo, hi).need - hi;
  if (!(weight > 0)) return 0;
  const j = inc / weight;
  return j > PHYS_HUGE_JUMP ? 5 : j > PHYS_BIG_JUMP ? 2 : 0;
}
function physInc(exId, weight, incr) {
  const I = Object.assign({}, PHYS_INC, incr || {});
  const eq = (EXERCISES[exId] || {}).equip || [];
  if (eq.includes('barbell')) return I.barbell;
  if (eq.includes('machine')) return I.machine;
  if (eq.includes('cable')) return I.cable;
  if (eq.includes('dumbbell')) return weight != null && weight < 10 ? Math.min(I.dumbbell, I.dumbbellLight) : I.dumbbell;
  return I.plate;
}
/* COMING BACK TO A LIFT A JOINT KEPT OFF THE MENU. The leg press, the RDL,
   the squat: when the back or groin steps down a status they return, and
   they must not return where they stopped — the last logged session of a
   lift like that may be the one that hurt. So after six weeks or more away
   it comes in below its old number and climbs: 85% for a lift rated 1 on
   the back or groin, 70% for anything rated 2 on any joint. Double
   progression then brings it back a step at a time, which is the graded
   return a physio would ask for anyway.
   Deliberately NOT applied to lifts rated 0: an exercise that was simply
   rotated out for a block was not rested — the muscle was trained every
   week by its neighbours — and knocking 15% off it would undo the block. */
/* Six weeks, not four: a lift that sat out ONE block comes back 28-35 days
   after its last session, and that is rotation, not a lay-off. */
const PHYS_LAYOFF_DAYS = 42;
/* wasBlocked: whether the joint status actually ruled this exercise out at
   some point since it was last done. The app knows (it keeps the status
   history) and passes true or false; false means the lift was only rotated
   out and no haircut applies, however long ago. Left undefined — a caller
   with no history, the tests — the rating alone decides. */
function physLayoff(exId, lastISO, nowISO, wasBlocked) {
  if (wasBlocked === false) return null;
  if (!lastISO || !nowISO || !/^\d{4}-\d\d-\d\d$/.test(lastISO) || !/^\d{4}-\d\d-\d\d$/.test(nowISO)) return null;
  const gap = Math.round((Date.UTC(+nowISO.slice(0, 4), +nowISO.slice(5, 7) - 1, +nowISO.slice(8, 10)) - Date.UTC(+lastISO.slice(0, 4), +lastISO.slice(5, 7) - 1, +lastISO.slice(8, 10))) / 86400000);
  if (gap < PHYS_LAYOFF_DAYS) return null;
  const r = physRisk(exId);
  const lvl = Math.max(r[0], r[1], r[2] >= 2 ? 2 : 0);
  if (!lvl) return null;
  return { weeks: Math.round(gap / 7), factor: lvl >= 2 ? 0.7 : 0.85 };
}
/* log: [{ date, inj }] — the joint status each time it changed, oldest
   first. True when any status in force from sinceISO onward ruled exId
   out. The status in force AT sinceISO is the last one logged on or before
   it — or the first one ever logged, since before the log began the joints
   were, if anything, worse. Pure. */
function physWasBlocked(exId, log, sinceISO) {
  const L = (log || []).filter(e => e && e.date && e.inj).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!L.length) return false;
  let start = 0;
  for (let i = 0; i < L.length; i++) if (L[i].date <= sinceISO) start = i;
  for (let i = start; i < L.length; i++) if (!physAllowed(exId, L[i].inj)) return true;
  return false;
}
/* The next weight up or down ON THE GRID. A logged weight can be off it —
   46.5 kg on a 5 kg stack is in this athlete's history — so the step lands
   on the nearest grid point in that direction rather than adding a whole
   increment to a number the equipment does not have: 46.5 → 50, not 51.5. */
function physStepUp(w, inc) { const g = Math.floor((w + inc) / inc + 1e-9) * inc; return Math.round((g > w ? g : w + inc) * 100) / 100; }
function physStepDown(w, inc) { const g = Math.ceil((w - inc) / inc - 1e-9) * inc; return Math.max(0, Math.round((g < w ? g : w - inc) * 100) / 100); }
function physPrescription(exId, history, o) {
  const ex = EXERCISES[exId] || {};
  o = o || {};
  const lo = o.range[0], hi = o.range[1];
  const nSets = Math.max(1, o.sets || 3);
  const arc = PHYS_ARC.find(a => a.key === o.arc) || PHYS_ARC[1];
  const rir = o.recover ? [3, 4] : arc.rir;
  const target = ex.rpe ? [10 - rir[1], 10 - rir[0]] : null;
  const loaded = ex.mode === 'reps' || ex.mode === 'carry';
  const unit = ex.mode === 'time' ? ' s' : '';
  const mid = lo + Math.round((hi - lo) / 2);
  const phase = o.recover ? 'physDeload' : 'phys';
  let layoff = null;   // set once the last session is known; applied to whatever the rules below decide
  const out = (weight, targets, reason, move, warn) => {
    if (layoff && weight != null && weight > 0 && move !== 'new') {
      const inc0 = physInc(exId, weight, o.incr);
      const w = Math.max(inc0, roundToStep(weight * layoff.factor, inc0));
      if (w < weight) {
        const tg = targets.map(() => mid);
        return { weight: w, reps: tg[0], targets: tg, phase, target, range: [lo, hi], move: 'return', warn: null,
          reason: `${layoff.weeks} weeks since you last did this, and it was off the plan for a joint — so it comes back at ${w} kg, about ${Math.round(layoff.factor * 100)}% of where it would have been, and climbs from there. Any pain, stop and swap it. ${o.recover ? 'Recovery week — stop well short.' : 'Stop with 2–3 reps left today.'}` };
      }
    }
    return { weight, reps: targets[0], targets, reason, warn: warn || null, phase, target, range: [lo, hi], move };
  };
  const fill = v => Array.from({ length: nSets }, () => v);
  const effort = o.recover ? 'Recovery week — stop well short.' : `Stop with ${rir[0] === rir[1] ? rir[0] : rir[0] + '–' + rir[1]} rep${rir[1] === 1 ? '' : 's'} left.`;

  const prior = (history || []).filter(h => (h.sets || []).some(s => s.reps > 0));
  if (!prior.length) {
    const firstGo = Math.max(lo, hi - 2);
    return out(null, fill(loaded ? firstGo : mid), loaded
      ? `First time. Pick a weight you could do about ${hi} times and stop at ${firstGo} — today is for finding it.`
      : ex.mode === 'time' ? `First time. Hold for ${lo}–${hi} seconds with good form; stop when it slips.`
      : `First time. Aim for ${lo}–${hi} clean reps and stop a couple short.`, 'new');
  }
  const last = prior[prior.length - 1];
  layoff = physLayoff(exId, last.date, o.date, o.wasBlocked);
  const worked = last.sets.filter(s => s.reps > 0);
  const topW = loaded ? Math.max(...worked.map(s => s.weight || 0)) : 0;
  const atTop = loaded ? worked.filter(s => (s.weight || 0) === topW) : worked;
  const reps = atTop.map(s => s.reps);
  const inc = physInc(exId, topW, o.incr);
  const lastRange = Array.isArray(last.range) ? last.range : (last.tplReps > 0 && (last.tplReps < lo || last.tplReps > hi) ? [last.tplReps, last.tplReps] : null);
  const moved = lastRange && (lastRange[0] !== lo || lastRange[1] !== hi);

  if (o.recover) {
    return out(loaded ? topW : null, fill(lo), `Recovery week: ${loaded ? 'same weight, ' : ''}half the sets, ${lo}${unit} and done. Nothing to prove this week.`, 'same');
  }
  /* The range moved under the lift — a new block. Carry the strength across
     by the same Epley relation the charts use, so the first set of the new
     range is about as hard as the last set of the old one was, and say so:
     an unexplained change of weight is how people stop trusting the number. */
  if (moved && loaded && topW > 0) {
    const rpes = atTop.filter(s => s.rpe != null).map(s => s.rpe);
    const rirLast = rpes.length ? Math.max(0, 10 - meanOf(rpes)) : 2;
    const best = Math.max(...reps);
    const e1 = topW * (1 + Math.min(best + rirLast, 25) / 30);
    let wNew = roundToStep(e1 / (1 + (mid + rir[1]) / 30), inc);
    if (wNew <= 0) wNew = inc;
    return out(wNew, fill(mid), `New block, new range (${lastRange[0] === lastRange[1] ? lastRange[0] : lastRange[0] + '–' + lastRange[1]} → ${lo}–${hi}). Weight rescaled from ${topW} kg so it is about as hard as before — adjust on the first set if it is not. ${effort}`, 'rescale');
  }
  if (moved && !loaded) return out(null, fill(mid), `New range this block: ${lo}–${hi}${unit}. ${effort}`, 'rescale');

  const nextW = loaded ? physStepUp(topW, inc) : null;
  const jump = loaded && topW > 0 ? physJumpNeed(topW, nextW, lo, hi) : { need: hi, expect: lo };
  const over = jump.need - hi;
  const bigJump = over > 0;
  const need = jump.need;
  const prevS = prior[prior.length - 2];
  const prevTop = prevS && loaded ? Math.max(...prevS.sets.filter(x => x.reps > 0).map(x => x.weight || 0)) : null;
  const justJumped = loaded && prevTop != null && prevTop < topW;
  const enough = reps.length >= Math.min(2, nSets);
  /* `allTop` is the name the rest of this function grew up with; since the
     first-set rule it means "ready to move up". For a hold or a bodyweight
     move there is no weight to move, so there it still means every set. */
  const allTop = enough && (loaded ? (reps[0] >= need && reps.every(r => r >= lo)) : reps.every(r => r >= need));
  const txt = reps.join(' · ');
  const at = loaded ? (topW > 0 ? ' at ' + topW + ' kg' : ' at bodyweight') : unit;
  if (allTop && loaded) {
    /* Every set at the top AND it was easy (RPE 7 or under on average): the
       weight is clearly too light — typical of a lift coming back from a
       lay-off — so take two steps rather than spend a month on one a week.
       Never when a single step is already a big one. */
    const rp = atTop.filter(x => x.rpe != null).map(x => x.rpe);
    /* Two steps only if Epley says the first set would still land in the
       range at the second step, counting the reps that were left in the
       tank (10 − RPE) and leaving the ones this week asks for. */
    const w2s = physStepUp(physStepUp(topW, inc), inc);
    const inTank = rp.length ? 10 - meanOf(rp) : 0;
    const e1 = topW * (1 + Math.min(reps[0] + inTank, 30) / 30);
    const at2 = 30 * (e1 / w2s - 1) - rir[0];
    const easy = !over && rp.length === atTop.length && rp.length > 0 && meanOf(rp) <= 7 && at2 >= lo;
    if (easy) {
      const w2 = physStepUp(physStepUp(topW, inc), inc);
      return out(w2, fill(lo), `${need} on the first set${at}, every set in the range, and it was easy (RPE ${meanOf(rp).toFixed(1).replace(/\.0$/, '')}) — two steps up, to ${w2} kg. Get ${lo} or more on each set. ${effort}`, 'up');
    }
    const w = nextW;
    return out(w, fill(Math.max(1, Math.min(lo, jump.expect))), jump.expect < lo
      ? `${reps[0]} on the first set${at} with every set in the range — up to ${w} kg. That is a big step for this lift: expect about ${Math.max(1, jump.expect)} on the first set and build back up into the range; that is the plan, not a miss. ${effort}`
      : `${reps[0]} on the first set${at} with every set in the range — up to ${w} kg. Expect about ${jump.expect} on the first set; ${lo} or more on each set and build back up. ${effort}`, 'up');
  }
  if (allTop) {
    return out(null, fill(hi), ex.mode === 'time'
      ? `Top of the range on every set (${txt} s). Hold ${hi} s again and make it harder: longer lever, slower breathing, more squeeze.`
      : `Top of the range on every set (${txt}). Match it with a three-second lowering, or hold a plate or dumbbell to add load.`, 'same');
  }
  if (justJumped && reps.length && reps[0] < lo) {
    /* New weight last time and under the range, as expected. Hold and add
       reps — dropping back would just repeat the jump for ever. */
    const tg = [];
    for (let i = 0; i < nSets; i++) tg.push((reps[Math.min(i, reps.length - 1)] || 1) + (i === 0 ? 1 : 0));
    return out(topW, tg, `New weight last time: ${txt}${at}. Stay here and add a rep — it climbs back into the ${lo}–${hi} range from below. ${effort}`, 'same');
  }
  /* Still under the range a session or more after a jump, but the reps are
     going UP: that is the climb back working. Hold. */
  const sumN = (a, n) => a.slice(0, n).reduce((x, y) => x + y, 0);
  const prevAtTop = prevS && prevTop === topW ? prevS.sets.filter(x => x.reps > 0 && (x.weight || 0) === topW).map(x => x.reps) : null;
  const climbing = !!prevAtTop && prevAtTop.length > 0 && sumN(reps, Math.min(reps.length, prevAtTop.length)) > sumN(prevAtTop, Math.min(reps.length, prevAtTop.length));
  if (loaded && topW > 0 && reps.length && reps[0] < lo - 1 && climbing) {
    const tg = [];
    for (let i = 0; i < nSets; i++) tg.push((reps[Math.min(i, reps.length - 1)] || 1) + (i === 0 ? 1 : 0));
    return out(topW, tg, `Under the range but climbing: ${txt}${at}. Stay here and add a rep. ${effort}`, 'same');
  }
  if (loaded && topW > 0 && reps.length && reps[0] < lo - 1) {
    const w = physStepDown(topW, inc);
    return out(w, fill(lo), `Only ${reps[0]} on the first set at ${topW} kg — under the ${lo}–${hi} range. Down to ${w} kg to get the reps. ${effort}`, 'down');
  }
  /* Same weight, beat the reps. Loaded lifts: one more on the first set until
     it reaches the top; once it has, any set under the bottom of the range
     is asked to reach it — that is all that stands between here and the
     next weight. Holds and bodyweight: one more on the first set not yet at
     the top. A set that did not exist last time takes the last set's number. */
  const targets = [];
  for (let i = 0; i < nSets; i++) targets.push(Math.min(need, reps[Math.min(i, reps.length - 1)] != null ? reps[Math.min(i, reps.length - 1)] : lo));
  /* Week 1 of a block asks for one more rep like any other week — unless the
     last time was in the previous block, i.e. the peak week taken to
     failure. Matching that with 2–3 reps in hand is already a step up in
     quality, and the only planned week that is not "one more rep". */
  const wNow = o.date ? physWhere(o.date) : null;
  const calibrating = arc.key === 'calibrate' && !!wNow && last.date < wNow.start;
  const bump = ex.mode === 'time' ? 5 : 1;   // a hold progresses in fives, not single seconds
  if (!calibrating) {
    if (loaded && targets[0] >= need) { for (let i = 1; i < targets.length; i++) if (targets[i] < lo) targets[i] = lo; }
    else {
      const i = loaded ? 0 : targets.findIndex(r => r < need);
      if (i !== -1 && targets[i] < need) targets[i] = Math.min(need, targets[i] + bump);
    }
  }
  let warn = null;
  const prev = prior[prior.length - 2];
  if (prev && loaded) {
    const pTop = Math.max(...prev.sets.filter(s => s.reps > 0).map(s => s.weight || 0));
    const pReps = prev.sets.filter(s => s.reps > 0 && (s.weight || 0) === pTop).map(s => s.reps);
    const n = Math.min(pReps.length, reps.length);
    const sum = a => a.slice(0, n).reduce((x, y) => x + y, 0);
    if (n && pTop === topW && sum(reps) <= sum(pReps) - 2) warn = 'Reps dipped against the time before at this weight. Usually a short night, not lost strength — if it keeps happening the app will suggest a recovery week.';
  }
  const goal = bigJump
    ? `${need} on the first set with every set at ${lo} or more moves the weight up (${over} past the top, because the next step is a big one for this lift)`
    : `${hi} on the first set with every set at ${lo} or more moves the weight up`;
  const beat = ex.mode === 'time' ? `Add five seconds to a set — ${hi} s on every set is the top of the range.`
    : !loaded ? `Beat it by a rep anywhere — ${hi} on every set is the top of the range.`
    : `Beat it by a rep — ${goal}.`;
  return out(loaded ? topW : null, targets, calibrating
    ? `Last time ${txt}${at} — the hardest week of the last block, taken to the limit. Match it with ${rir[0]}–${rir[1]} reps in hand: same reps, less strain, which is progress too. Next week it is one more rep again.`
    : `Last time ${txt}${at}. ${beat} ${effort}`, calibrating ? 'match' : 'same', warn);
}

/* =====================================================================
   TODAY'S GUIDANCE — sleep, energy and the three joints
   =====================================================================
   The old readiness check asked for soreness and fatigue out of five and
   answered "you're recovered, push today" on almost every day it was asked,
   including the fortnight this athlete's HRV sat a fifth under baseline and
   his back went. It was reading the wrong things.

   What actually changes a session for him is how much he slept [P9] and
   whether one of three joints is complaining. So the check-in asks those,
   and each answer maps to something concrete:

     sleep under 5 h      → about 60% of the sets, same weights, no finishers
     sleep 5-6 h          → one set off every exercise, same weights
     flat energy          → at least the one-set trim
     a joint that is sore → that joint is treated as Protect for today, so
                            the session is rebuilt around it before it starts
     a joint that hurts   → as above, and the session that loads it most is
                            the one to move

   Weights are never cut for tiredness. One bad night barely moves strength;
   it is volume that recovery cannot pay for [P9].

   ci: { sleep 0-3, energy 0-2, back 0-3, groin 0-3, shoulder 0-3 } | null
   ctx: { injuries, focus:'upper'|'legs', hrvDip }
   Pure. Returns { level, headline, points, downgrade, noTech, inj, move }. */
const PHYS_SLEEP = ['Under 5 h', '5–6 h', '6–7 h', '7 h +'];
const PHYS_ENERGY = ['Flat', 'OK', 'Good'];
const PHYS_PAIN = ['None', 'Niggle', 'Sore', 'Painful'];
function physGuidance(ci, ctx) {
  ctx = ctx || {};
  const base = physInj(ctx.injuries);
  const inj = Object.assign({}, base);
  const points = [];
  let downgrade = false, noTech = false, level = 'green', move = null;
  if (!ci) {
    return { level: 'green', headline: 'No check-in today — running the session as planned.', points: [], downgrade: false, noTech: false, inj, move: null };
  }
  if (ci.sleep === 0) {
    downgrade = 'red'; noTech = true; level = 'red';
    points.push('Under 5 hours: the short version today — about 60% of the sets at your normal weights, no finishers. Turning up is the win, and it is enough to hold everything you have.');
  } else if (ci.sleep === 1) {
    downgrade = 'light'; noTech = true; level = 'amber';
    points.push('5–6 hours: same weights, one set less on each exercise, no finishers. One short night barely changes what you can lift; it is the extra sets you cannot recover from.');
  }
  if (ci.energy === 0) {
    if (!downgrade) { downgrade = 'light'; noTech = true; points.push('Flat today: same weights, one set less on each exercise. Stop every set with two reps left.'); }
    else if (downgrade === 'light' && ci.sleep === 1) { downgrade = 'red'; points[points.length - 1] = 'Short sleep and flat: the short version today — about 60% of the sets at your normal weights, nothing near failure.'; }
    if (level === 'green') level = 'amber'; else level = 'red';
  }
  if (ctx.hrvDip && !downgrade) {
    downgrade = 'light'; noTech = true; if (level === 'green') level = 'amber';
    points.push('HRV has sat under your baseline three mornings running: one set less on each exercise today.');
  }
  /* Joints. A painful one is always said. Sore ones are said ONCE, together,
     and how depends on whether today changes because of them: raised for
     the day (exercises swapped), already protected and loaded by this
     session (take care), or simply not in play today (one quiet line, and
     the day stays green). */
  const list = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const loadsToday = a => (a === 'shoulder' ? ctx.focus === 'upper' : ctx.focus === 'legs');
  const sore = [];
  let swapped = false;
  for (const a of PHYS_AREAS) {
    const v = ci[a] || 0;
    const name = PHYS_AREA_LABEL[a];
    if (v >= 3) {
      inj[a] = 2; level = 'red';
      if (loadsToday(a)) move = a;
      points.push(loadsToday(a)
        ? `${name} is painful, and this is the session that loads it most. Better to swap today with the easy cardio day in the Plan tab — or do the protected version below and stop any exercise that brings the pain on.`
        : `${name} is painful. Today's session barely touches it and anything that could has been swapped out — stop any exercise that brings the pain on. Sharp or worsening pain is one for your physio.`);
    } else if (v === 2) {
      sore.push({ a, name, raised: base[a] < 2 });
      inj[a] = 2;
    } else if (v === 1 && base[a] === 0) {
      inj[a] = 1; swapped = true;
      points.push(`${name} has a niggle: the hardest exercises on it are swapped out for today.`);
    }
  }
  if (sore.length) {
    const cap = list(sore.map((x, i) => (i ? x.name.toLowerCase() : x.name)));
    const them = sore.length > 1 ? 'them' : 'it';
    if (sore.some(x => x.raised && loadsToday(x.a))) {
      swapped = true;
      if (level === 'green') level = 'amber';
      points.push(`${cap} sore: today's exercises are swapped to the versions that leave ${them} alone.`);
    } else if (sore.some(x => loadsToday(x.a))) {
      if (level === 'green') level = 'amber';
      points.push(`${cap} sore — already on Protect, so this session is built around ${them}. Stop any exercise that brings the pain on.`);
    } else {
      points.push(`${cap} sore: nothing in today's session loads ${them}.`);
    }
  }
  const headline = level === 'green'
    ? (ctx.recover ? 'Good to go. Recovery week — easy sets, nothing to prove.'
      : ctx.arc === 'calibrate' ? 'Good to go. First week of the block — match last time with 2–3 reps in hand; next week it is one more rep again.'
      : 'Good to go. Chase the rep targets — one more than last time is a win.')
    : level === 'amber' ? (downgrade || swapped ? 'Adjusted for today.' : 'Good to go — with care.') : (downgrade ? 'The short version today.' : 'Protect today.');
  return { level, headline, points, downgrade, noTech, inj, move };
}

/* =====================================================================
   RECOVERY WEEK — offered, never scheduled
   =====================================================================
   The "deload radar" could not be explained in a sentence, so nobody could
   tell whether to believe it. This can. A recovery week is suggested when
   two of these three are true:

     1. LIFTS  — reps fell at the same weight on three or more exercises
                 across the last two sessions.
     2. SLEEP  — four or more of the last seven check-ins were under 6 hours.
     3. BODY   — energy was flat on three of the last five check-ins, or HRV
                 has been under baseline three mornings running.

   Accepting it halves the sets for seven days and holds every weight. The
   calendar does not move. There are no scheduled deload weeks [P5]: the
   first week of each block is the lighter one, and a missed session is
   already a rest.

   sessions: done sessions, any order. checkins: { date: ci }. Pure. */
function physRecoverySignal(sessions, checkins, todayISO, hrvDip) {
  const reasons = [];
  const done = (sessions || []).filter(s => s && s.status === 'done' && s.date <= todayISO).sort((a, b) => (a.date < b.date ? -1 : 1));
  const byEx = {};
  for (const s of done) for (const e of (s.exercises || [])) {
    const sets = (e.sets || []).filter(x => x.done && x.reps > 0);
    if (!sets.length) continue;
    const top = Math.max(...sets.map(x => x.weight || 0));
    (byEx[e.exId] = byEx[e.exId] || []).push({ date: s.date, top, reps: sets.filter(x => (x.weight || 0) === top).map(x => x.reps), recover: s.phase === 'physDeload' || !!s.downgraded });
  }
  const lastTwo = done.filter(s => !s.downgraded && s.phase !== 'physDeload').slice(-2).map(s => s.date);
  let compared = 0, fell = 0;
  for (const id in byEx) {
    const h = byEx[id].filter(x => !x.recover);
    for (let i = 1; i < h.length; i++) {
      if (!lastTwo.includes(h[i].date) || h[i].top !== h[i - 1].top) continue;
      const n = Math.min(h[i].reps.length, h[i - 1].reps.length);
      if (!n) continue;
      const sum = a => a.slice(0, n).reduce((x, y) => x + y, 0);
      compared++;
      if (sum(h[i].reps) <= sum(h[i - 1].reps) - 2) fell++;
    }
  }
  if (fell >= 3) reasons.push(`reps fell at the same weight on ${fell} exercises across your last two sessions`);
  const cis = Object.keys(checkins || {}).filter(d => d <= todayISO && d > dadd(todayISO, -7)).sort().map(d => checkins[d]);
  const short = cis.filter(c => c && c.sleep != null && c.sleep <= 1).length;
  if (short >= 4) reasons.push(`${short} of your last ${cis.length} check-ins were under 6 hours' sleep`);
  const last5 = Object.keys(checkins || {}).filter(d => d <= todayISO).sort().slice(-5).map(d => checkins[d]);
  const flat = last5.filter(c => c && c.energy === 0).length;
  if (flat >= 3) reasons.push(`energy was flat on ${flat} of your last ${last5.length} check-ins`);
  else if (hrvDip) reasons.push('HRV has been under your baseline three mornings running');
  return { suggest: reasons.length >= 2, reasons, compared, fell };
}

/* =====================================================================
   THE RETURN LADDER — when a joint's status should change
   =====================================================================
   Protect → Careful → Clear, one step at a time, on the athlete's say-so.
   The app only notices: two quiet weeks is the cue to step down and unlock
   the next tier of exercises; two sore check-ins in a week is the cue to
   step back up. It never changes a status by itself.

   Quiet means: at least six check-ins in the last fourteen days, the first
   of them ten or more days ago, none of them above "niggle" (for Protect →
   Careful) or above "none" (for Careful → Clear). Six good days in a row
   is not two quiet weeks.

   PHYS_FLOOR: the shoulder was operated on and has less range than it
   used to; that is its normal, not a flare that will pass. The app never
   offers to mark it Clear — which would put dips, upright rows and deep
   flyes back on the plan — though the athlete can still set it by hand.
   Pure. Returns { area, from, to, why } or null. */
const PHYS_FLOOR = { back: 0, groin: 0, shoulder: 1 };
function physLadder(area, level, checkins, todayISO) {
  const days = Object.keys(checkins || {}).filter(d => d <= todayISO && d > dadd(todayISO, -14)).sort();
  const vals = days.map(d => (checkins[d] || {})[area]).filter(v => v != null);
  const week = Object.keys(checkins || {}).filter(d => d <= todayISO && d > dadd(todayISO, -7)).map(d => (checkins[d] || {})[area] || 0);
  const sore = week.filter(v => v >= 2).length;
  if (level < 2 && sore >= 2) return { area, from: level, to: level + 1, why: `${PHYS_AREA_LABEL[area]} has been sore on ${sore} check-ins this week.` };
  const have = days.filter(d => (checkins[d] || {})[area] != null);
  const spanOK = have.length > 0 && have[0] <= dadd(todayISO, -10);
  if (level > (PHYS_FLOOR[area] || 0) && vals.length >= 6 && spanOK) {
    const cap = level === 2 ? 1 : 0;
    if (vals.every(v => v <= cap)) return { area, from: level, to: level - 1, why: `${PHYS_AREA_LABEL[area]} has been ${cap ? 'no worse than a niggle' : 'completely quiet'} for two weeks (${vals.length} check-ins).` };
  }
  return null;
}
/* What a change of status puts on or takes off the menu, by name — so the
   offer to step down says what it unlocks. */
function physUnlocks(area, from, to) {
  const i = PHYS_AREAS.indexOf(area);
  const seen = new Set(), out = [];
  for (const id of PHYS_ORDER) for (const sl of PHYS_SESSIONS[id].slots) for (const ex of physSlotOptions(sl)) {
    if (seen.has(ex) || !EXERCISES[ex]) continue;
    seen.add(ex);
    const r = physRisk(ex)[i];
    const was = r <= 2 - from, now = r <= 2 - to;
    if (was !== now) out.push(EXERCISES[ex].name);
  }
  return out;
}

/* =====================================================================
   ROUTINES — written, not assembled
   =====================================================================
   prepRoutine() and stretchRoutine() build a routine from muscle tags, and
   for a runner's body that was fine. Here it produced arm circles and ankle
   rocks before a pressing day for someone whose actual limits are a tight
   right hip, a sore lower back and a stiff operated shoulder.

   So these are fixed lists, each written for one job:
     reset    — the hip and back routine: the hard-ball work the physio
                prescribed, then hip range, then the two trunk drills with
                the best record for a sore lower back. Daily, 4 or 8 min.
     prep     — before lifting. Movements only, nothing held [warm-up refs
                1-3 above]: the shoulder prep an operated shoulder needs
                before pressing, or the hip prep before legs.
     cool     — after lifting. Holds, 30-45 s: the stretches that open what
                the session shortened, plus the hips every time.
     mobility — the longer session on the cardio days.
   Items carry the STRETCHES shape so the one routine player runs them.
   `when` gates an item on the joint status: 'groinOK' items — the adductor
   rock-backs and the 90-90 hip rotations — are skipped while the groin is
   on Protect, because an angry adductor is not stretched or wound into
   end-range rotation; 'backOK' items wait for the back to leave Protect. */
const physMove = (id, name, hold, perSide, instr, why, extra) => Object.assign({ id, name, hold, perSide: !!perSide, instr, why, setup: 6 }, extra || {});
const PHYS_MOVES = {
  ballGlute:  physMove('ph-ball-glute', 'Ball: outer glute', 40, true, 'Lean your outer buttock — just behind and below the hip bone — onto a hard ball against a wall or the floor. Find the tender spot, breathe out, make small slow circles. Firm, not sharp: about 5 out of 10.', 'This is the work your physio prescribed. The muscles on the outside of the hip hold the pelvis level; tight ones are a common companion of a sore lower back on the same side.'),
  ballPiri:   physMove('ph-ball-piri', 'Ball: deep glute, figure-4', 40, true, 'Sit on the ball under one buttock and cross that ankle over the other knee. Lean toward the crossed side until you find the spot, then rock slowly. Ease off if anything shoots down the leg.', 'The deep rotators under the glute are the usual home of "tight hip" on the side a back is sore.'),
  ballTfl:    physMove('ph-ball-tfl', 'Ball: front of the hip', 35, true, 'Lie face down with the ball just below and outside the front hip bone, where a front pocket would be. Rest your weight on it and breathe. Small movements only.', 'The front-outside hip muscle shortens with sitting and pulls the pelvis forward, which the lower back then has to answer for.'),
  ballQl:     physMove('ph-ball-ql', 'Ball: side of the low back', 30, true, 'Stand side-on to a wall with the ball between the wall and the soft part of your side, between ribs and pelvis — never on the spine. Lean in gently and bend your knees to roll a few centimetres.', 'One-sided low-back soreness often sits in this muscle. Gentle pressure only; it responds to patience, not force.'),
  hipFlexDyn: physMove('ph-hipflex-dyn', 'Half-kneeling hip opener', 30, true, 'Kneel on one knee, other foot in front. Tuck your tailbone under and squeeze the glute of the kneeling leg, then ease your hips forward and back. Slow pulses, no arching. Back off if it brings on the groin pain.', 'Opens the front of the hip so the lower back does not have to arch to make up for it.'),
  nineNinety: physMove('ph-9090', '90-90 hip switches', 40, false, 'Sit with both knees bent to 90°, one leg in front and one out to the side. Rotate both knees over to the other side and back, chest tall. Use your hands behind you if you need them.', 'Hip rotation is the range a tight hip loses first, and the range the lower back twists to replace.', { when: 'groinOK' }),
  catCamel:   physMove('ph-catcamel', 'Cat-camel', 30, false, 'On hands and knees. Round your back gently up, then let it sink — slow, small, pain-free. This is motion, not a stretch: do not push into either end.', 'The gentlest way to get a stiff lower back moving before it is asked to do anything.'),
  birdDog:    physMove('ph-birddog', 'Bird dog', 30, true, 'On hands and knees. Reach one arm forward and the opposite leg back until they are level, hold two breaths, lower. Hips stay square — imagine a glass of water on your lower back.', 'Trains the muscles along the spine and the glutes to hold the back still while the limbs move, at very low load.'),
  sidePlankK: physMove('ph-sideplank-knee', 'Side plank from the knees', 25, true, 'On your side, forearm down, knees bent. Lift your hips so shoulders, hips and knees make a straight line. Hold, breathing normally.', 'The side of the trunk and the outer hip together — the support a one-sided sore back is usually missing.'),
  gluteBridge:physMove('ph-bridge', 'Glute bridge, 2-second squeeze', 40, false, 'On your back, knees bent, feet flat. Lift your hips, squeeze your glutes hard for two seconds, lower slowly. Ribs down — the lift comes from the hips, not from arching.', 'Switches the glutes on so they, not the lower back, extend the hip in the session that follows.'),
  addIso:     physMove('ph-add-iso', 'Gentle adductor squeeze', 30, false, 'On your back, knees bent, a ball or rolled towel between them. Squeeze at about half effort and hold, breathing normally. Stay at 2 out of 10 pain or less.', 'A pain-free hold wakes the adductors up and usually quietens a sore groin for the session.'),
  ankleRock:  physMove('ph-ankle', 'Ankle rocks', 25, true, 'Foot flat, drive the knee forward over the toes and back, heel down the whole time.', 'Ankle range decides how well the knee and hip can share the work on any leg exercise.'),
  boxSquat:   physMove('ph-boxsquat', 'Sit-to-stand', 35, false, 'Stand in front of a bench. Sit back to it slowly, touch, stand up tall. Only as deep as is completely comfortable for the back and groin.', 'Rehearses the leg pattern at bodyweight and tells you, before any load, how the back and hip are today.', { when: 'backOK' }),
  openBook:   physMove('ph-openbook', 'Open-book rotations', 30, true, 'Lie on your side, knees bent, arms straight out in front. Sweep the top arm up and over to open your chest toward the ceiling, following your hand with your eyes. Back and forth.', 'The upper back has to rotate and extend for the shoulder to move well; when it will not, the shoulder joint makes up the difference.'),
  bandEr:     physMove('ph-band-er', 'Band external rotation', 30, true, 'Elbow tucked into your side and bent to 90°, band or light cable in hand. Rotate the forearm outward like opening a door, pause, return slowly. About 12–15.', 'The small muscles at the back of the shoulder keep the ball centred in the socket while you press. The most important half-minute here for an operated shoulder.'),
  pullApart:  physMove('ph-pullapart', 'Band pull-aparts', 30, false, 'Band at chest height, arms straight. Pull it apart to your chest, squeeze the shoulder blades, return slowly. No band: use the lightest setting on a cable or reverse pec-deck.', 'Warms the rear delts and mid-back that steady every press and pull.'),
  wallSlide:  physMove('ph-wallslide', 'Wall slides', 30, false, 'Back to a wall, arms in a goalpost shape. Slide them up as far as they go while keeping contact, then down. The left will stop sooner — let it. Never force the top.', 'Takes the shoulder through the overhead range it has today, which is the range the session should use.'),
  scapPush:   physMove('ph-scappush', 'Scap push-ups', 25, false, 'Hands on a bench or the floor, arms locked. Let your chest sink between the shoulder blades, then push the floor away. Elbows stay straight throughout.', 'Wakes up the muscle that holds the shoulder blade to the ribs — the platform every press pushes from.'),
  latHang:    physMove('ph-lat-prayer', 'Bench lat stretch', 40, false, 'Kneel in front of a bench, elbows on it, hands together. Sink your chest toward the floor and let your head drop between your arms.', 'Long lats pull the shoulder forward and down. This is the overhead-range stretch that is easiest on the joint itself.'),
  doorPec:    physMove('ph-door-pec', 'Doorway chest stretch', 35, true, 'Forearm on a door frame with the elbow a little BELOW shoulder height. Step through gently until the chest opens. Lower the elbow further on the left if it pinches.', 'A tight chest drags the shoulder forward. Keeping the elbow low stretches the pec without levering the front of the joint.'),
  crossBody:  physMove('ph-crossbody', 'Cross-body shoulder stretch', 30, true, 'Bring one arm across your chest and hug it in with the other. Keep the shoulder down, away from your ear.', 'The back of the shoulder is often what stiffens after surgery; this is the stretch for it.'),
  childSide:  physMove('ph-child-side', 'Child\'s pose with a side reach', 40, true, 'Kneel and sit back toward your heels, arms long in front. Walk both hands to one side until the opposite flank and low back stretch. Breathe into that side.', 'Reaches the lat and the side of the lower back in one position — the long line that tightens on the sore side.'),
  tExt:       physMove('ph-t-ext', 'Upper-back extension over a bench', 40, false, 'Sit on the floor with your shoulder blades against the edge of a bench, hands behind your head. Lean back over the edge, breathe out, come up. Hips stay down.', 'Undoes the rounded position pressing and curling leave you in.'),
  bicepWall:  physMove('ph-bicep-wall', 'Biceps wall stretch', 30, true, 'Stand side-on to a wall, palm flat against it behind you at hip height, thumb down. Turn your body slowly away. Keep it gentle on the left.', 'Lengthens the biceps and the front of the shoulder after curls.'),
  triOver:    physMove('ph-tri-over', 'Overhead triceps stretch', 30, true, 'Reach one arm up and bend the elbow so the hand drops behind your head. Ease the elbow back with the other hand, only as far as the shoulder allows.', 'The long head of the triceps crosses the shoulder; this is the only position that stretches it.'),
  couch:      physMove('ph-couch', 'Couch stretch', 45, true, 'Kneel with your back foot up on a bench behind you. Tuck your tailbone under, squeeze that glute and stand the front leg tall. Strong one — ease in, and back off if the groin objects.', 'The deepest hip-flexor and quad stretch there is. A short front of the hip is a common reason a lower back arches and aches.'),
  fig4:       physMove('ph-fig4', 'Figure-4 glute stretch', 45, true, 'Lie on your back. Cross one ankle over the other knee, reach through and pull the bottom thigh toward your chest.', 'The stretch for the same deep hip muscles the ball works on.'),
  nineLean:   physMove('ph-9090-lean', '90-90 forward lean', 40, true, 'Sit in the 90-90 position, front shin across you. Keep your back long and hinge forward over the front shin until the outer hip stretches.', 'Hip rotation, held — the range that takes the twist off the lower back.', { when: 'groinOK' }),
  hamLying:   physMove('ph-ham', 'Lying hamstring stretch', 40, true, 'On your back, lift one leg with your hands behind the thigh. Keep the knee slightly soft and draw the leg toward you. Lower back stays on the floor.', 'Done lying down, so the hamstring lengthens without the lower back rounding to fake it.'),
  calfWall:   physMove('ph-calf', 'Calf stretch', 30, true, 'Hands on a wall, one foot back, heel down, knee straight. Lean in until the calf pulls.', 'Calves are trained every leg day and stretched by nothing else.'),
  frog:       physMove('ph-frog', 'Adductor rock-backs', 35, false, 'On hands and knees, knees a little wider than hips. Rock your hips slowly back toward your heels and forward again. Stay well inside any stretch that feels sharp.', 'Restores inner-thigh length once the groin is past the sore stage. Rocking, not holding, keeps it gentle.', { when: 'groinOK' }),
};
/* Movements rather than holds — the routine player says GO for these and
   HOLD IT for the rest. */
for (const k of ['ballGlute', 'ballPiri', 'ballTfl', 'ballQl', 'hipFlexDyn', 'nineNinety', 'catCamel', 'birdDog', 'gluteBridge', 'ankleRock', 'boxSquat', 'openBook', 'bandEr', 'pullApart', 'wallSlide', 'scapPush', 'frog']) PHYS_MOVES[k].go = true;
const PM = PHYS_MOVES;
const PHYS_ROUTINES = {
  /* Four minutes, because the version that gets done daily is the short
     one: the two ball spots and the hip opener. The full one adds the side
     of the back, hip rotation and the two trunk drills. */
  resetShort: [PM.ballGlute, PM.ballPiri, PM.hipFlexDyn],
  resetFull:  [PM.ballGlute, PM.ballPiri, PM.hipFlexDyn, PM.ballQl, PM.nineNinety, PM.catCamel, PM.birdDog],
  prepUpper:  [PM.catCamel, PM.openBook, PM.bandEr, PM.pullApart, PM.wallSlide, PM.scapPush],
  prepLegs:   [PM.catCamel, PM.gluteBridge, PM.birdDog, PM.sidePlankK, PM.addIso, PM.ankleRock, PM.boxSquat],
  coolChest:  [PM.doorPec, PM.crossBody, PM.latHang, PM.tExt, PM.childSide, PM.fig4],
  coolArms:   [PM.crossBody, PM.bicepWall, PM.triOver, PM.latHang, PM.tExt, PM.fig4],
  coolLegs:   [PM.couch, PM.fig4, PM.nineLean, PM.hamLying, PM.childSide, PM.calfWall, PM.frog],
  mobility:   [PM.ballGlute, PM.ballPiri, PM.ballTfl, PM.couch, PM.nineLean, PM.childSide, PM.openBook, PM.doorPec, PM.crossBody, PM.birdDog],
};
const PHYS_PREP = { physCBA: 'prepUpper', physSA: 'prepUpper', physCBB: 'prepUpper', physAS: 'prepUpper', physLegs: 'prepLegs' };
const PHYS_COOL = { physCBA: 'coolChest', physCBB: 'coolChest', physSA: 'coolArms', physAS: 'coolArms', physLegs: 'coolLegs' };
/* A routine by key, filtered for the joint status and trimmed to a budget.
   mins is a ceiling: items are taken in written order (which is priority
   order) until the next one would not fit. Returns { list, total }. */
function physRoutine(key, inj, mins) {
  const s = physInj(inj);
  const src = (PHYS_ROUTINES[key] || []).filter(it => !(it.when === 'groinOK' && s.groin >= 2) && !(it.when === 'backOK' && s.back >= 2));
  const budget = mins ? mins * 60 + 20 : Infinity;
  const list = []; let total = 0;
  for (const it of src) {
    const d = stretchDur(it);
    if (total + d > budget) continue;
    list.push({ ...it }); total += d;
  }
  return { list, total };
}

/* =====================================================================
   CARDIO — minutes a week, easy, low impact
   =====================================================================
   Thursday is the steady session, Sunday a longer walk or a second one.
   Both are easy on purpose: this is for the heart, for the deficit and —
   the walking especially — for the back [P7], and none of it should cost
   the lifting [P6]. The weekly target counts every logged minute, on any
   day, including a pram walk. No rower while the back is flagged: it is a
   loaded hinge, repeated a few hundred times. */
const PHYS_Z2_TARGET = [90, 120, 150];   // minutes a week by block; the third holds from then on
function physZ2Target(dateISO) {
  const w = physWhere(dateISO);
  return PHYS_Z2_TARGET[Math.min(w ? w.block : 0, PHYS_Z2_TARGET.length - 1)];
}
function physCardioDay(kind, w) {
  if (kind === 'z2') {
    const mins = w.block === 0 ? 30 : 40;
    return {
      kind: 'cardio', mobility: true,
      title: 'Easy run + hip & back reset',
      sub: `${mins} min easy run at ${HR_EASY} — you can talk in full sentences; slower than feels necessary. Soft surface or treadmill if the back is grumbling. Then the mobility session.`,
      cardio: { type: 'easy', machine: 'Run (or bike / incline walk)', mins, main: `${mins} min easy`, target: `${HR_EASY} · full sentences` },
    };
  }
  /* The short hard session, run (Dan, 28 Nov: "I can do a short hard
     session with my back the way it is" — then "I want to run instead of
     bike"). A ladder that gets a little harder every week: more reps, then
     longer reps, up to the classic 4 × 4 min (Helgerud 2007), after which
     the pace goes up 0.2 km/h a week. Starting at 2-minute reps, not 4,
     because fast running is what loads the adductors hardest and the groin
     is the joint to bring along slowly. */
  const n = w.block * PHYS_BLOCK_WEEKS + (w.week - 1);
  /* Every eight weeks, starting in week 2, Sunday is the run check instead:
     12 minutes as far as you can (Cooper's test). Distance converts to an
     estimated VO2max, so heart fitness gets a number to beat like the lifts
     do. Never in a block's last week — that one is for the lifts. */
  if (physRunTestWeek(n)) {
    return {
      kind: 'cardio', mobility: true,
      title: 'Run check: 12-minute test + reset',
      sub: '10 min easy jog with three 20-second pick-ups, then 12 minutes as far as you can on the treadmill at 1% incline — settle into a hard, even pace and give everything in the last two. Log the distance. Then walk it off and do the mobility session. Back or groin painful today? Skip the test and do an easy run; the next check is in eight weeks.',
      cardio: { type: 'test', machine: 'Run · treadmill 1%', mins: 30, main: '12 min as far as you can', target: 'Even and hard; last 2 min all out', unit: 'km' },
    };
  }
  const [reps, len, rec] = PHYS_RUN_LADDER[Math.min(n, PHYS_RUN_LADDER.length - 1)];
  const atTop = n >= PHYS_RUN_LADDER.length - 1;
  const mins = 10 + reps * len + (reps - 1) * rec;
  const pace = n === 0
    ? 'First time: a pace you could hold for about 10 minutes flat out, no faster.'
    : atTop
      ? 'Same reps as last week, 0.2 km/h faster — if last week\'s final rep was a real fight, keep the pace instead.'
      : 'Same pace as last week; the reps are what got longer.';
  return {
    kind: 'cardio', mobility: true,
    title: 'Run intervals + reset',
    sub: `10 min easy jog, then ${reps} × ${len} min hard (${HR_HARD}) with ${rec} min walk or jog between, then cool down. Treadmill at 1% incline: even pace, no sprinting. ${pace} Stop the session if the groin pulls.`,
    cardio: { type: 'hiit', machine: 'Run · treadmill 1%', mins, main: `${reps} × ${len} min hard · ${rec} min easy`, target: `${HR_HARD} · a few words at a time`, unit: 'km/h' },
  };
}
function physRunTestWeek(n) { return n % 8 === 1; }
/* Cooper (1968): VO2max ≈ (metres in 12 min − 504.9) / 44.73. A treadmill
   at 1% incline is the usual stand-in for running outside. */
function cooperVO2(km) { return km > 0 ? Math.round(((km * 1000 - 504.9) / 44.73) * 10) / 10 : null; }
const PHYS_RUN_LADDER = [
  [4, 2, 2], [5, 2, 2], [4, 3, 2], [5, 3, 2],      // block 1: more reps, then longer reps
  [4, 4, 3],                                       // block 2 on: the 4 × 4, then the pace climbs each week
];
/* Minutes of logged cardio in the Mon–Sun week containing dateISO. */
function physCardioMins(cardio, dateISO) {
  const dow = new Date(dateISO + 'T12:00').getDay();
  const mon = dadd(dateISO, -((dow + 6) % 7));
  let m = 0;
  for (let i = 0; i < 7; i++) { const c = (cardio || {})[dadd(mon, i)]; if (c && !c.skipped && c.min > 0) m += c.min; }
  return m;
}

/* The bridge day. The new programme starts on a Monday; the Sunday before
   it was, on the old calendar, hard rower intervals — and a hinge session
   had been moved onto it. Neither belongs on a sore back the day before a
   new block. */
const PHYS_BRIDGE = {
  date: '2026-11-29',
  /* Dan, 28 Nov: "so I can start on Sunday". The first run back: short,
     easy, and only a taste — the lifting starts the next morning. */
  plan: { kind: 'cardio', mobility: true, optional: true, title: 'First run back + hip & back reset',
    sub: 'Day one. 20–25 min easy run — properly easy, you can talk the whole way; walk a minute whenever you like. Then the mobility session. No intervals, no hinging: the lifting starts tomorrow.',
    cardio: { type: 'easy', machine: 'Run (or walk)', mins: 25, main: '20–25 min easy run', target: 'Easy — conversational' } },
};

function buildPhysique() {
  const weeks = [];
  for (let n = 0; n < PHYS_CAL_BLOCKS * PHYS_BLOCK_WEEKS; n++) {
    const monday = dadd(PHYS_START, n * 7);
    const w = physWhere(monday);
    weeks.push({
      phase: physPhaseLabel(w), monday,
      days: PHYS_LAYOUT.map((k, i) => dayFromPlan(dadd(monday, i), PHYS_SESSIONS[k] ? { kind: 'lift', tpl: k } : physCardioDay(k, w))),
    });
  }
  return weeks;
}

/* ---- weekly sets per muscle: what the week is meant to deliver ----
   Bands on MUSCLE_MAP's own convention (a set credits every muscle its
   exercise is tagged with; arms are direct work only), so they can be read
   straight against setsByMuscle(). Chest, back, shoulders and arms are the
   priority; legs are deliberately at a holding dose for now [P1]. */
const PHYS_TARGETS = {
  chest: [14, 22], back: [14, 24], shoulders: [20, 34], biceps: [10, 16], triceps: [10, 16],
  quads: [5, 10], hams: [3, 8], glutes: [3, 8], calves: [3, 6], core: [6, 12],
};
const PHYS_PRIORITY = ['chest', 'back', 'shoulders', 'biceps', 'triceps'];

const WHY_PHYS = `**How this plan works**

**The goal.** Look bigger through the chest, shoulders and arms with a narrower waist — while the back and groin heal and with the sleep you are actually getting.

**The week** — five lifts of about 40 minutes (45 with the warm-up), one easy cardio day, one short hard one.
• **Mon — Chest & Back A.** Incline press and pull-ups lead, then a second press and row, a fly and a lat isolation.
• **Tue — Shoulders & Arms.** A shoulder press, side and rear delts, two curls and two triceps lifts.
• **Wed — Legs & Core.** Machines only while the back is on Protect, plus the outer-hip and groin rebuild work.
• **Thu — Easy run + mobility.** 30–40 easy minutes, then the hip and back routine.
• **Fri — Chest & Back B.** A different press and pulldown, upper-chest work, side delts, abs.
• **Sat — Arms & Delts.** The pump day: curls, triceps, side and rear delts, forearms, abs.
• **Sun — Run intervals + mobility.** 25–40 minutes. It starts at 4 × 2 min hard and gets a little harder every week — more reps, then longer ones, up to 4 × 4 min — then 0.2 km/h faster each week. The session that moves heart fitness. Walks on any day count towards the weekly minutes.

**Why it is shaped like this**
• **Volume where you want the size.** Chest gets 16–20 sets a week, back 14–17 plus rear delts, side delts 9–11, biceps 12–14 and triceps 10–12 direct sets, across two or three days. More weekly sets grow more muscle, with diminishing returns — this sits in the productive middle. (Pelland 2024; Schoenfeld 2017)
• **Legs on hold, not abandoned.** A much smaller dose than it takes to build is enough to keep the muscle while the back and groin settle. It climbs back as each joint clears.
• **Effort, not exhaustion.** Most sets stop 1–2 reps short of failure; only the last week of a block goes all the way. Closer to failure grows a little more, but costs recovery you do not have spare. (Robinson 2024)
• **Variety with a purpose.** New exercises, rep ranges and set styles every four weeks — Rebuild, Stretch, Density, Strength. Inside a block the main lifts stay put, because changing exercises too often is the one kind of variety that costs progress. (Kassiano 2022)
• **No wasted weeks.** A planned deload did not help growth when it was tested and cost a little strength (Coleman 2024). Week 1 of each block is the lighter week; a recovery week is offered only when your own numbers ask for it.

**How you progress**
Every exercise has a rep range. Add reps until the first set reaches the top with every set still inside the range, then the weight goes up by the next step your gym actually has and you start again at the bottom. Most weeks the win is one more rep. Week 4 of each block ends the main lifts with an all-out set — that is the number the next block has to beat.

**Your back, groin and shoulder**
Each has a status — Protect, Careful or Clear — in Settings. Every exercise is rated for what it asks of each one, and the plan only gives you what the current status allows. Two quiet weeks of check-ins and the app offers the next step; a sore day and that day's session is rebuilt around it before you start.
• **Back:** the daily hip and back reset is your physio's ball work plus hip range and two trunk drills. In a large Australian trial a walking programme roughly doubled the time before a back flared again. (WalkBack, Lancet 2024)
• **Groin:** pain-free squeeze holds first, then a short-lever Copenhagen, then full loading — the staged approach adductor rehab has used since Hölmich 1999. Sharp pain on bringing the leg in deserves a look from your physio if they have not seen it yet.
• **Shoulder:** pressing starts on machines and dumbbells with a neutral grip; dips, upright rows and deep flyes stay off until it is marked Clear.

**Sleep and the check-in**
A short night barely changes what you can lift, but several in a row drag the big lifts down, and lost sleep blunts muscle-building after training (Knowles 2018; Lamon 2021). So a bad night takes sets off the session and leaves the weights alone. HRV is optional now: it is a fair recovery marker, but sleep and the three joints are what actually change your session.

**Recovery weeks**
There is no deload radar any more. A recovery week is offered when two of these three are true: your reps fell at the same weight on three or more exercises across your last two sessions; four of your last seven check-ins were under six hours' sleep; energy was flat on three of your last five check-ins, or HRV has been under your baseline three mornings running. Say yes and the next seven days run at half the sets with every weight unchanged. Say no and it stays quiet for a week.

**Cardio**
One easy run (Thursday) and one short hard one (Sunday intervals), building from 90 to 150 minutes a week with walks counted — the health guidelines start at 150. The easy minutes are for your heart, your back and the cut; the intervals are the most time-efficient way to raise heart fitness (VO₂max), one of the strongest predictors of long-term health. Easy cardio does not cost muscle (Schumann 2022). If the back or groin is sore on the day, do the same session on the bike — the heart cannot tell the difference.

**The cut**
Slow is the only version that works alongside building: a small deficit, and protein around 150–170 g a day (about 2 g per kg). That is the range that best protected muscle in a deficit when the studies were pooled (Refalo, Trexler & Helms). After a bad night, eat at maintenance rather than stacking a deficit on top of no sleep. This is general guidance, not medical advice.`;

/* =====================================================================
   THE CREATURE (v82) — XP, levels and something for them to build
   =====================================================================
   Dan, 29 Nov 2026: "I want XP and levels but I want it to contribute to
   something" — and picked a character that evolves. So XP is never a score
   on its own: it grows a creature (Ember, renamable) whose STAGE comes from
   lifetime XP and whose LOOK comes from four stats over the last 28 days.

   Rules this rests on, and why:
   • XP is earned for showing up, not for volume. A finished lift is worth
     the same however many tonnes it moved, so the only way to farm it is to
     train on the days the plan says. PR XP is capped per session (prCap) for
     the same reason: a session should never be steered towards PRs for points.
   • A short session (under 60% of its sets) still earns half. Something beats
     nothing, and the all-or-nothing skip is the habit this is meant to break.
   • Nothing ever takes XP away. The stage never goes backwards. Only the
     stats — which describe the last four weeks, not a lifetime — can fade,
     and a week off only puts the creature to sleep. Coming back pays a
     revival bonus instead of a penalty.
   • The stats are plain measures the rest of the app already uses (best
     estimated 1RM, weekly sets against PHYS_TARGETS, cardio minutes against
     PHYS_Z2_TARGET, planned days done), so every number on the creature
     screen can be checked somewhere else in the app.
   Pure: the app builds the day list and stat inputs from ST and passes
   them in. Tested in tools/test-creature.js. */
const CREATURE_HATCH = '2026-11-29';   // the first run back (PHYS_BRIDGE) — it hatches with the new programme
const CREATURE_XP = {
  lift: 100, liftShort: 50, shortShare: 0.6,
  cardio: 60, cardioHr: 20,
  mobility: 30, reset: 10, checkin: 5,
  pr: 25, prCap: 4,
  revival: 50, revivalGap: 7,
};
const CREATURE_LEVEL_BASE = 500, CREATURE_LEVEL_GROWTH = 1.15, CREATURE_MAX_LEVEL = 60;
const CREATURE_STAGES = [
  { id: 'hatchling', from: 1, name: 'Hatchling' },
  { id: 'juvenile', from: 5, name: 'Juvenile' },
  { id: 'evolved', from: 10, name: 'Evolved' },
  { id: 'adult', from: 15, name: 'Adult' },
  { id: 'final', from: 20, name: 'Final form' },
];
const CREATURE_BRANCHES = {
  titan: { name: 'Titan', line: 'Heavy and armoured — strength and size lead.' },
  strider: { name: 'Strider', line: 'Lean and fast, with an ember trail — the engine leads.' },
  hybrid: { name: 'Hybrid', line: 'Balanced, with a crystal crest — the rarest form. Every stat within 15 points.' },
};
const CREATURE_HYBRID_SPREAD = 15;
const CREATURE_WINDOW_DAYS = 28;

/* XP to go from `level` to the next one, rounded to 5 so the numbers read cleanly. */
function creatureLevelCost(level) {
  return Math.round(CREATURE_LEVEL_BASE * Math.pow(CREATURE_LEVEL_GROWTH, level - 1) / 5) * 5;
}
/* Lifetime XP needed to REACH a level (level 1 = 0). */
function creatureXpFor(level) {
  let t = 0;
  for (let l = 1; l < level; l++) t += creatureLevelCost(l);
  return t;
}
function creatureLevel(xp) {
  let level = 1, left = Math.max(0, xp || 0);
  while (level < CREATURE_MAX_LEVEL && left >= creatureLevelCost(level)) { left -= creatureLevelCost(level); level++; }
  const need = level < CREATURE_MAX_LEVEL ? creatureLevelCost(level) : 0;
  return { level, into: left, need, total: Math.max(0, xp || 0) };
}
function creatureStage(level) {
  let st = CREATURE_STAGES[0];
  for (const s of CREATURE_STAGES) if (level >= s.from) st = s;
  return st;
}
function creatureNextStage(level) { return CREATURE_STAGES.find(s => s.from > level) || null; }

/* XP for one day. `day` = { date, lift?: { done, planned, prs }, cardio?: { hr },
   mobility?, reset?, checkin? }. Returns the parts so the screen can say
   exactly where every point came from. */
function creatureDayXp(day) {
  const X = CREATURE_XP, parts = [];
  if (day.lift) {
    const share = day.lift.planned > 0 ? day.lift.done / day.lift.planned : 1;
    parts.push(share < X.shortShare ? ['Short lift', X.liftShort] : ['Lift', X.lift]);
    const prs = Math.min(X.prCap, day.lift.prs || 0);
    if (prs) parts.push([prs === 1 ? 'PR' : prs + ' PRs', prs * X.pr]);
  }
  if (day.cardio) {
    parts.push(['Cardio', X.cardio]);
    if (day.cardio.hr) parts.push(['Heart rate logged', X.cardioHr]);
  }
  if (day.mobility) parts.push(['Mobility', X.mobility]);
  else if (day.reset) parts.push(['Hip & back reset', X.reset]);
  if (day.checkin) parts.push(['Check-in', X.checkin]);
  return parts;
}
/* A "training" day for mood and revival: a lift, cardio or the mobility
   session. A check-in or the two-minute reset alone does not wake it up. */
function creatureTrained(day) { return !!(day.lift || day.cardio || day.mobility); }

/* The whole history: days sorted ascending. Revival: the first training day
   after more than revivalGap days without one (and only once there was one
   before it — the very first session is not a comeback). */
function creatureXp(days) {
  const sorted = (days || []).slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const events = [];
  let xp = 0, lastTrained = null;
  for (const d of sorted) {
    const parts = creatureDayXp(d);
    if (creatureTrained(d)) {
      if (lastTrained && daysApart(d.date, lastTrained) > CREATURE_XP.revivalGap) parts.push(['Comeback', CREATURE_XP.revival]);
      lastTrained = d.date;
    }
    const gain = parts.reduce((a, p) => a + p[1], 0);
    if (!gain) continue;
    xp += gain;
    events.push({ date: d.date, xp: gain, total: xp, parts });
  }
  return { xp, events, lastTrained };
}
/* The date lifetime XP first reached `level`, or null. */
function creatureReachedOn(events, level) {
  const need = creatureXpFor(level);
  const e = (events || []).find(ev => ev.total >= need);
  return e ? e.date : null;
}

/* Four stats, 0–100, or null when there is nothing to measure yet.
   in = {
     lifts: { up, flat, down },          // exercises' best e1RM, last 28 days vs the 28 before
     sets: { muscle: weekly average },   // PHYS_PRIORITY muscles
     cardioMins, cardioTarget,           // over the window, and the target for it
     done, planned,                      // planned lift + cardio days done
   } */
function creatureStats(inp) {
  const pct = v => Math.max(0, Math.min(100, Math.round(v * 100)));
  const L = inp.lifts || {}, n = (L.up || 0) + (L.flat || 0) + (L.down || 0);
  const strength = n ? pct(((L.up || 0) + 0.5 * (L.flat || 0)) / n) : null;
  const sets = inp.sets || {};
  const anySets = PHYS_PRIORITY.some(m => sets[m] > 0);
  const size = anySets ? pct(PHYS_PRIORITY.reduce((a, m) => a + Math.min(1, (sets[m] || 0) / PHYS_TARGETS[m][0]), 0) / PHYS_PRIORITY.length) : null;
  const engine = inp.cardioTarget > 0 && (inp.cardioMins > 0 || inp.planned > 0) ? pct(Math.min(1, (inp.cardioMins || 0) / inp.cardioTarget)) : null;
  const discipline = inp.planned > 0 ? pct(Math.min(1, (inp.done || 0) / inp.planned)) : null;
  return { strength, size, engine, discipline };
}
/* Which way it evolves at level 10. Discipline is left out: it is how the
   creature gets anywhere at all, not a direction. */
function creatureBranch(stats) {
  const s = (stats && stats.strength) || 0, z = (stats && stats.size) || 0, e = (stats && stats.engine) || 0;
  if (Math.max(s, z, e) - Math.min(s, z, e) <= CREATURE_HYBRID_SPREAD) return 'hybrid';
  return Math.max(s, z) >= e ? 'titan' : 'strider';
}
function creatureMood(lastTrained, todayISO) {
  if (!lastTrained) return 'egg';
  const d = daysApart(todayISO, lastTrained);
  return d <= 3 ? 'energetic' : d <= 7 ? 'relaxed' : 'asleep';
}
/* Weeks to the next stage at the recent pace (XP in the last 28 days). */
function creatureWeeksTo(level, xp, recentXp) {
  const next = creatureNextStage(level);
  if (!next) return null;
  const left = creatureXpFor(next.from) - xp;
  const perWeek = (recentXp || 0) / (CREATURE_WINDOW_DAYS / 7);
  return perWeek > 0 ? Math.max(1, Math.ceil(left / perWeek)) : null;
}

/* Node test hook — `module` is undefined in the browser, so this is a no-op there
   and program.js stays a plain classic script. See tools/test-progression.js. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    EXERCISES, TEMPLATES, STRETCHES, MUSCLE_MAP, RACES, PHASE_POLICY, INSIGHTS, HOWTO, HYPER_RAMP, hyperWeekInBlock,
    WEIGHT_STEP_DEFAULT, WEIGHT_STEP_CHOICES, STRETCH_SETUP_SECS,
    nextPrescription, roundToStep, phaseKeyFromLabel, targetRPEForPhase,
    stretchRoutine, stretchDur, STRETCH_ESSENTIALS, TRAINED_SHARE,
    STRETCH_AREAS, areaStretchRoutine, AREA_TARGET_SECS, sorePattern, volumeShiftNote,
    warmupPlan, e1rm, buildProgram, buildRaceBlock, buildOffseason, PLATE_SET, platesPerSide,
    HYPER_START, HYPER_WEEK, PULL_WEDNESDAY_FROM, hyperPhaseLabel, mesoAnchor, rampAnchor, DAY_OVERRIDES,
    BLOCK_WEEKS, blockPhaseLabel, raceWeekLayout,
    setsByMuscle, tonnageByMuscle, plannedSetsByMuscle, PRIORITY_MUSCLES,
    weightSeries, daysSinceWeight, WEIGHT_AVG_OVER, streakCount, longestStreakCount, hardSetShare, HARD_SET_RPE, readinessMean, parseRunScreenshot,
    applyOverrides, isLowerTpl, swapDays, swapLockReason, samePlan, swapWarnings,
    mobilityRoutine, MOBILITY_MINS,
    HYPER_MESO_WEEKS, HYPER_POOLS, HYPER_ORDER, weeksSince, hyperExId, materializeTemplate, dadd, dstr,
    REP_STYLES, repStyleFor, styledReps, mesoIndex, deloadWeekLayout,
    fitToMinutes, itemSecs, TIME_CAPS, SET_WORK_SECS, EX_SETUP_SECS, WARMUP_RAMP_SECS, CAP_MIN_SETS,
    missedLifts, rescueTarget, rescueWeek, RESCUE_LOOKBACK_DAYS, STREAK_GRACE_DAYS, daysApart,
    PREPS, PREP_INSIGHTS, PREP_SETUP_SECS, PREP_TIER_ORDER, RUN_LOADS, RUN_PREP_MINS,
    prepRoutine, plannedLoads, runLoads, runType, runPrepMins,
    PHYS_START, PHYS_BLOCK_WEEKS, PHYS_BLOCKS, PHYS_CAL_BLOCKS, PHYS_AREAS, PHYS_AREA_LABEL, PHYS_LEVEL_LABEL, PHYS_EXERCISES, PHYS_INSIGHTS, PHYS_HOWTO, PHYS_RISK,
    PHYS_THEMES, PHYS_ARC, PHYS_TECH, PHYS_LP, PHYS_FIXED_RANGE, PHYS_SESSIONS, PHYS_ORDER, PHYS_LAYOUT, PHYS_INC, PHYS_BIG_JUMP, PHYS_PAIR_GAP,
    PHYS_SLEEP, PHYS_ENERGY, PHYS_PAIN, PHYS_MOVES, PHYS_ROUTINES, PHYS_PREP, PHYS_COOL, PHYS_Z2_TARGET, PHYS_BRIDGE, PHYS_TARGETS, PHYS_PRIORITY, WHY_PHYS,
    physRunTestWeek, cooperVO2, physRisk, physInj, physAllowed, physBlockedBy, physTouches, physRange, physSlotOptions, physWhere, physPhaseLabel, isPhysTpl, materializePhys, physEstMins,
    physInc, physStepUp, physStepDown, physPrescription, PHYS_FLOOR, PHYS_LAYOFF_DAYS, physLayoff, physWasBlocked, physGuidance, physRecoverySignal, physLadder, physUnlocks, physRoutine, physZ2Target, physCardioDay, physCardioMins,
    buildPhysique, buildLegacyProgram,
    CREATURE_HATCH, CREATURE_XP, CREATURE_LEVEL_BASE, CREATURE_LEVEL_GROWTH, CREATURE_MAX_LEVEL, CREATURE_STAGES, CREATURE_BRANCHES, CREATURE_HYBRID_SPREAD, CREATURE_WINDOW_DAYS,
    creatureLevelCost, creatureXpFor, creatureLevel, creatureStage, creatureNextStage, creatureDayXp, creatureTrained, creatureXp, creatureReachedOn, creatureStats, creatureBranch, creatureMood, creatureWeeksTo,
    CARDIO_HR, CARDIO_MAX_MINS, CARDIO_WARMUP_MINS, CARDIO_COOLDOWN_MINS, CARDIO_EASY, SUNDAY_MACHINES, SUNDAY_PLAN, OUTPUT_STEP, sundayEntry, machineMins, hiitTarget, fmtDur, cardioPlan, hiitMins, hiitHardMins,
  };
}
