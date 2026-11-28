# The physique programme (v81)

From **Mon 30 Nov 2026** the calendar stops being the thirty-week hypertrophy
block and becomes this. Everything logged before that date keeps its template
ids, phases and history. Nothing here rewrites the past.

## What was asked for (28 Nov 2026)

- Aesthetics first: chest, arms, shoulders, a V-taper — while cutting.
- Variety, and "the things that drive the best outcomes".
- A plan that visibly progresses, and staying injury free.
- Current problems: right lower back (persistently sore; physio prescribed
  hard-ball release), right groin (sharp on adduction), left shoulder
  (operated ~15 years ago, reduced range, occasionally sore).
- Sleep broken by young children; eating irregular.
- No running. Cardio for health only.
- App: keep a morning check-in but on the metrics that matter; make readiness
  guidance relevant; drop weekly summaries; the deload radar was never
  understood; warm-ups were not relevant; better stretches.

## What it is

| | |
|---|---|
| **Week** | Mon Chest & Back A · Tue Shoulders & Arms · Wed Legs & Core · Thu Zone 2 + mobility · Fri Chest & Back B · Sat Arms & Delts · Sun bike intervals + mobility (was a long walk — changed 28 Nov at Dan's request) (optional) |
| **Blocks** | Four weeks each: Rebuild → Stretch → Density → Strength, then round again with the next exercise in each pool. The calendar runs a year (13 blocks); the roadmap shows six at a time. Exercises, rep ranges, rests and set structure change at each boundary. |
| **Inside a block** | Calibrate → Build → Push → Peak. Week 1 is the lighter week (new exercises, 2–3 reps in reserve); weeks 3–4 add a set to the priority lifts; week 4 ends the main lifts with a rep-out. No scheduled deload weeks. |
| **Volume** | ~100 sets a week rising to ~114. Chest 16–20, back 14–17 (+ rear delts), side delts 9–11, biceps 12–14, triceps 10–12 direct. Legs at a holding dose while the back and groin settle. |
| **Joints** | Each of back / groin / shoulder has a status: Protect (2), Careful (1), Clear (0). Every exercise is rated 0–2 per joint (`PHYS_RISK`); a slot resolves only to an exercise the status allows. |
| **Progression** | Double progression on real increments: add reps until the first set reaches the top of the range with every set inside it, then the next weight the gym actually has. |
| **Check-in** | Sleep, energy, the three joints. HRV optional. A short night trims sets (never load); a sore joint is treated as Protect for the day. |
| **Routines** | Written, not assembled: a daily hip & back reset (the physio's ball work first), a shoulder-prep warm-up, a hip-prep warm-up, three cool-downs, a mobility session. |
| **Cardio** | Easy, low impact, counted in minutes a week (90 → 120 → 150). No rower while the back is flagged. |

## Where it lives

- `js/program.js` → **PHYSIQUE PROGRAM** (near the end). Pure, no app state:
  sessions and pools (`PHYS_SESSIONS`), joint ratings (`PHYS_RISK`), themes
  (`PHYS_THEMES`), `materializePhys`, `physPrescription`, `physGuidance`,
  `physRecoverySignal`, `physLadder`, the routines (`PHYS_MOVES`,
  `PHYS_ROUTINES`) and the explainer copy (`WHY_PHYS`). The evidence each rule
  rests on is cited in the header there.
- `js/app.js` → **PHYSIQUE PROGRAMME — the app side**. The check-in, the start
  sheet, Today, the block card and picker, the joint ladder, Progress,
  Settings. Schema 39; migration `38` seeds the joint statuses.
- `tools/test-physique.js` — ~29,000 assertions over the above, including the
  whole grid of every session × every week × every joint status.

## Rules worth knowing before changing anything

- **Order inside a session is priority order.** The time cap takes work off
  the end, and `pri` slots are the ones that gain a set in weeks 3–4.
- **A pool is ordered per theme.** The first member the joint status allows
  is used; the rest are what the swap sheet and the block picker offer. Every
  pool needs a member rated 0 on all three joints, or the slot can drop out
  when everything is on Protect (the tests check the week still trains
  everything it is for).
- **New exercise?** It needs an `EXERCISES` entry, a `PHYS_RISK` rating,
  `MUSCLE_MAP`, an insight (`why`, `deep`) and how-to steps. The tests fail on
  any of those missing.
- **Supersets** are two slots sharing a letter that the theme lists in
  `pairs`. A pair needs both halves; if a slot drops (joint status, time cap)
  the survivor is a straight set.
- **The weight only moves on the gym's grid** (`PHYS_INC`, overridable in
  Settings). A jump of more than 12% of the load needs two reps past the top
  first, more than 25% needs five — and after such a jump, landing under the
  range is expected and is not answered by dropping the weight back.
- **A lift a joint kept off the plan comes back light** (85%, or 70% if it is
  rated 2) after six weeks or more away. A lift that was merely rotated out
  does not. The app tells the engine which it was from the status history
  (`ST.injLog`).
- **The shoulder is never offered Clear** (`PHYS_FLOOR`). It was operated on
  and its reduced range is its normal. The athlete can still set it by hand.
- **Nothing here is a diagnosis.** The ratings are programming judgements,
  the app says so in Settings and in the explainer, and both point at the
  physio for sharp, worsening or spreading pain.

## Also fixed on the way

`window.doSwap` was assigned twice — once for the in-workout exercise swap,
once (later in the file) for the Plan tab's day swap — so the second replaced
the first and the exercise swap had answered "Swaps stay inside one week"
since v36. It is `doExSwap` now, and a test asserts no handler is assigned
twice.

The `hidden` attribute did not hide anything with a class that sets `display`
(`.linkbtn` does), so "Do every set anyway" showed on the start sheet on days
when no set had been taken off. `[hidden] { display: none !important; }` is in
the stylesheet now.

The ten-week tonnage chart was 40 px wider than the card it sits in, so the
whole Progress page scrolled sideways on a phone. A chart inside a card now
drops its own padding and border, and its columns may shrink.

Both were found by looking at the screens at 320, 360 and 390 px wide rather
than by the unit tests; `tools/test-physique.js` now asserts the two CSS rules
are still there.

## Running the checks

```
node tools/test-physique.js      # the new programme
node tools/test-progression.js   # the legacy calendar and engine (still built, still tested)
node tools/test-stretch.js
node tools/test-warmup.js
```

## Second round (28 Nov, after Dan's answers)

- **45 minutes, warm-up included.** Lifting is capped at 40 minutes
  (`PHYS_MAX_MINS`, `physCapItems`). Every exercise is paired, rests are
  shorter, trunk filler is two sets. When a session still runs over, sets
  come off plain accessories first (never below two), then the week-3/4
  bonus sets; main lifts, the groin/hip rehab, and the week's only calf and
  hamstring work are protected. 35–40 min a session, 93–106 sets a week.
- **Groin.** Only squeezing the legs together hurts. Leg press, hack squat,
  goblet squat and step-ups are no longer rated for the groin (the back
  still gates them); lunges return on Careful. The barbell squat stays
  rated: Dan's own 13 Oct note says it brought on groin soreness.
- **Both cardio days are runs** (Dan: "I want to run instead of bike").
  Thursday easy; Sunday intervals on a ladder that gets a little harder
  every week (`PHYS_RUN_LADDER`: 4×2 → 5×2 → 4×3 → 5×3 → 4×4, then +0.2 km/h
  a week). A painful back or groin in the check-in moves the day to the bike.
- **Strength goals** on Progress (`secGoals`, `openGoal`, `goalHits`):
  set a target set on any lift, suggested at ~10% over the recent best;
  the bar runs from where you were to the goal, and the session summary
  says when one is hit.
- **Protein and steps** (`fuelCard`, `secFuel`, `ST.fuel`, `settings.bodyKg`):
  ~2 g/kg counted as 30 g hits with one tap (150 g = 5 hits at 76 kg), plus
  a steps stepper with an 8k target. Not a food log.
- **Harder than last time** (`sessionBeat`): the summary scores each
  exercise against the last time it was done, and the Today card says how
  the last session went. The first week of a block no longer says "match
  last time" — familiar lifts still aim for one more rep.

## Third round (28 Nov)

- **Progression audit.** The old big-jump rule (+2 reps past the top over
  a 12% jump, +5 over 25%) left isolation lifts 3–5 reps under a 12–15
  range after almost every jump. `physJumpNeed` now works out from Epley how
  many reps the first set needs at the current weight to land at the bottom
  of the range at the next one (±½ rep, at most 5 past the top). Rebuild's
  isolation range is 10–15. Two steps at once only when Epley says the
  landing still works with a rep in reserve. Week 1 of a block matches the
  previous block's peak (move `match`); every other session is one more rep.
  The walk-up audit is a permanent test.
- **Block report** (`blockReport`, `openBlockReport`, `secBlockReports`):
  sessions, share of exercises that beat last time, lifts first → last,
  goals, joints, cardio, run check, protein, sleep, and one lever.
- **Measurements** were built and removed the same evening at Dan's request.
- **Run check** (`physRunTestWeek`, `cooperVO2`, `secRunCheck`): every 8
  weeks from week 2, 12 minutes as far as possible → Cooper VO2max.
- **Speed targets** (`runBase`, `runTarget`): from the run check, or Riegel
  from the last long run less 7%; hard reps +0.5/+0.2/0 km/h for 2/3/4 min;
  easy runs 70–78%; then last logged speed, +0.2 a week at 4 × 4.
