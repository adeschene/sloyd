# Round-edged cut tenons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A cut (rect) tenon can have round ends (a stadium section) and seats only in a round-ended mortise; Mortise to fit, apron Fit
and Properties write the matching mortise ends; the tenon is built, edged, drawn, snapped, weighed and described as the stadium.

**Architecture:** One stored key, `RectTenon.ends?: 'round'` (schema 49). `tenonHalfSpaces` becomes the ONE stadium-section home (bodies,
waste and the surface test follow it); the haunch keeps the rectangle. Seating gets a both-or-neither rule beside the haunch's. Edges get
one shared smooth predicate on both edge paths; Plans silhouettes come from the tenon's own stadium (the round mortise's precedent).

**Tech Stack:** TypeScript, Vitest, React (panels), Zustand (store). `npm test` (no typecheck) and `npm run build` (tsc + eslint + vite).

**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-round-cut-tenons-design.md` (fu 926). Work on branch `round-cut-tenons` off master.

## Global Constraints

- `RectTenon.ends?: 'round'` — present only when round; never `undefined`, never `'square'`.
- `CURRENT_VERSION` 49; the loader DROPS a tenon whose `ends` is not exactly `'round'` or that carries `ends` with a haunch.
- A project with no `ends` on any rect tenon is byte for byte as before: geometry, edges, drawings, snaps, text, recognisers (G7).
- Faults stay on the RECTANGLE (CONSERVATIVE); everything built or drawn reads the stadium.
- Stadium per end: `HOLE_SEGMENTS / 2` chords, built with `stadiumRings` (the LONGER side's ends rounded; a square section is a circle).
- New mortise fault `'round-shape'`: `ends: 'round'` with a step, tilt or twist; decided first; an `ends`-free mortise judged as before.
- New rect tenon fault `'round-haunch'`: `ends: 'round'` with a haunch.
- A Domino mortise seats no cut tenon; otherwise seated requires `(t.ends === 'round') === roundEnded(m)`.
- Draft copy (copy review fu 928): labels `Tenon ends`, `Mortise ends`; options `Square` / `Round`; tenon text `Round-edged tenon …`;
  `round-haunch`: `A round tenon can't have a haunch: the haunch's mortise step can't be round. Make the tenon square, or remove the haunch.`;
  `round-shape`: `A round-ended mortise can't be stepped or tilted: make its ends square first.`;
  `MORTISE_FIT_ROUND_TILTED`: `A round tenon can't be fitted on a raked leg: its mortise would be tilted. Make the tenon square to fit it.`;
  `MORTISE_FIT_ENDS_CHANGED`: `This tenon's mortise is already cut with other ends: change the mortise's Ends to match, or remove it and fit again.`
- Perf guards are minimums of 9 runs; bounds only ever lowered (inv 50). Never `git stash`; stage explicit paths.

## Review Focus

1. A round-tenoned rail in a LINKED pair (one Shape) or a Definition copy: both copies carry `ends`; linking a round and a square twin
   keeps them apart (`sameShared` differs). → Task 1 test `links keep round apart`.
2. A MIRRORED instance of a round-tenoned part: the tenon stays round, still seats its mirrored mortise. → Task 4 test `mirrored copy seats`.
3. A WEDGED round tenon: kerf slabs clipped inside the stadium, volume exact. → Task 2 test `wedged round tenon volume`.
4. A round tenon whose width < thickness (rounded across the thickness) seated through the TURNED pairing. → Task 4 test `turned pairing`.
5. Stretch / resize of a round-tenoned part keeps `ends` (rebases carry the key). → Task 1 test `stretch keeps ends`.

---

### Task 1: Schema 49, the stored key, the loader gate

**Files:**
- Modify: `src/document/types.ts` (`RectTenon`: `ends?: 'round'` with a doc comment; fix the `Mortise.ends` comment: Properties, Mortise to fit and apron Fit write it too)
- Modify: `src/document/rectTenons.ts:15-25` (`RECT_TENON_FIELDS` and `OPTIONAL_KEYS` gain `ends`)
- Modify: `src/document/document.ts` (`CURRENT_VERSION` 49 + changelog comment; `validateRectTenons` ~:778–806 gate and push)
- Test: `src/document/roundCutTenons.test.ts` (new); every test pinning the version 48 → 49 (find with `grep -rln "48" src --include=*.test.ts* | xargs grep -ln "CURRENT_VERSION\|version: 48\|version\": 48"`, then read each hit)

**Interfaces:**
- Produces: `RectTenon.ends?: 'round'`; `rectTenonValues` / `sameRectTenon` include it (via `OPTIONAL_KEYS`).

- [ ] **Step 1: Write the failing tests** in `roundCutTenons.test.ts` (describe `the stored key (fu 926)`):
  - `loader keeps ends round`: a v49 doc whose rail tenon has `ends: 'round'` → `migrateDocument` keeps it, `ends === 'round'`.
  - `loader drops a bad ends`: `ends: 'square'` → that tenon is gone, the part kept.
  - `loader drops round with a haunch`: `ends: 'round'` + `haunchFrom/haunchInset/haunchLength` → tenon gone.
  - `an ends-free tenon is byte for byte`: `JSON.stringify` of a migrated `ends`-free tenon has no `ends` key and equals the v48 result.
  - `v50 refused`: `migrateDocument({ ...doc, version: 50 })` throws the newer-version `DocumentError`.
  - `links keep round apart` (Review Focus 1): `sameRectTenon(round, square)` is false; `sameRectTenon(round, {...round, id: 'x'})` true.
  - `stretch keeps ends` (Review Focus 5): `stretchPlan` across a round-tenoned rail's middle → the patched tenon still has `ends: 'round'`.
- [ ] **Step 2: Run** `npx vitest run src/document/roundCutTenons.test.ts` — Expected: FAIL (type error on `ends` / key dropped / version).
- [ ] **Step 3: Implement** the type, the field tables, `CURRENT_VERSION = 49` and the gate: after the haunch check, `ends` present and
  (`!== 'round'` or `hasHaunch(t)`) → `continue`; push `...(t.ends === 'round' ? { ends: 'round' as const } : {})`.
- [ ] **Step 4: Bump every version pin** 48 → 49 the suite reports (and 49 → 50 for "a newer version refuses" pins).
- [ ] **Step 5: Run** `npm test` — Expected: all pass. Mutate: drop the haunch clause → `loader drops round with a haunch` fails; restore.
- [ ] **Step 6: Commit** `feat(fu 926): schema 49, RectTenon.ends and its loader gate`.

### Task 2: The stadium section (geometry, faults, body)

**Files:**
- Modify: `src/document/rectTenons.ts` (`tenonHalfSpaces`; new `rectSectionPlanes`; `haunchHalfSpaces` reads `rectSectionPlanes`; `RectTenonFault` gains `'round-haunch'`; `rectTenonFaults` pushes it; its words in `rectTenonText.ts`' fault-words table)
- Test: `src/document/roundCutTenons.test.ts` (describe `the stadium section`)

**Interfaces:**
- Consumes: Task 1's key; `stadiumRings(mouth, bottom, perEnd)` (`mortises.ts:618`), `HOLE_SEGMENTS`.
- Produces: `tenonSectionRing(b: Pick<Board,'width'|'thickness'>, t: RectTenon): [number, number][]` — the section outline in (width,
  thickness) coordinates, CCW: the rectangle's 4 corners for a square tenon, the stadium's ring for a round one;
  `rectSectionPlanes(b, t): Plane[]` — exactly today's four planes (width min, width max, thickness min, thickness max);
  `tenonHalfSpaces(b, t)` — `rectSectionPlanes` when square (same array contents, byte for byte), else one inward plane per ring edge
  (normal ⟂ the length axis, `n[0] === 0`).

- [ ] **Step 1: Write the failing tests:**
  - `square tenon planes unchanged`: `tenonHalfSpaces(b, t)` deep-equals `rectSectionPlanes(b, t)` and today's literal four planes.
  - `round ring is the stadium`: for a 3/4 × 2 1/2 rail with a 1/4 × 2 tenon, `tenonSectionRing` has `2 * (HOLE_SEGMENTS / 2 + 1)` points,
    every point inside the rectangle (1e-12), the two apexes at the width ends' centres, area = `(W − T)·T + n·(T/2)²·sin(π/n)` with
    `n = HOLE_SEGMENTS / 2` (inscribed, to 1e-12).
  - `circle`: width = thickness → a circle ring of `HOLE_SEGMENTS` points, all at radius T/2.
  - `flush with its round mortise`: the tenon's ring, mapped to the world, equals (as a point set, 1e-9) the seated round mortise's
    `partGeometry(stile).mortises[0].round.mouth` mapped to the world (fixture: the door frame from `looseTenonFixtures` with a rect tenon
    and its Mortise-to-fit mortise, both round — build the mortise via `mortiseToFitPlan` once Task 4 lands; in this task construct it by
    hand with `ends: 'round'`).
  - `body volume is the stadium prism`: the tenon's tagged (`rtenon`) body pieces' total volume = ring area × length (1e-9).
  - `wedged round tenon volume` (Review Focus 3): 2 wedges → volume = ring area × length − kerf volumes clipped to the stadium (compute
    the expected from the ring's width at the kerf positions; within 1e-9).
  - `round-haunch fault`: round + haunch → `rectTenonFaults` includes `'round-haunch'`; `builtRectTenons` excludes it; square + haunch has none.
  - `haunch strip unchanged`: a square haunched tenon's `haunchHalfSpaces` deep-equals today's.
- [ ] **Step 2: Run** the file — Expected: FAIL (`tenonSectionRing` not exported).
- [ ] **Step 3: Implement.** Ring: call `stadiumRings` on the section rectangle as V3s `[0, y, z]` (mouth) and `[1, y, z]` (bottom) and
  keep each mouth point's `[y, z]`; orient CCW in (y, z). Planes: for edge (p, q), inward normal `[0, −(q.z − p.z), q.y − p.y]` normalised
  (flip if the ring centroid is outside), `d = −n·p`.
- [ ] **Step 4: Run** the file, then `npm test` — Expected: all pass. Mutate: return `rectSectionPlanes` for round → the volume and
  flush tests fail; restore.
- [ ] **Step 5: Commit** `feat(fu 926): a round tenon's stadium section, built; round with a haunch is a fault`.

### Task 3: The mortise `round-shape` fault

**Files:**
- Modify: `src/document/mortises.ts` (`MortiseFault` gains `'round-shape'`; `mortiseFaults` pushes it FIRST when `m.ends === 'round'` and
  (`hasStep(m)` or any non-zero `tiltAlong`/`tiltAcross`/`twist`)); its words where mortise fault words live (`rectTenonText.ts`).
- Test: `src/document/roundCutTenons.test.ts` (describe `round-shape`)

- [ ] **Step 1: Write the failing tests:** round + step → `['round-shape', …]` first; round + tiltAlong 0.1 → includes it; round alone →
  no `round-shape`; an `ends`-free stepped mortise's faults deep-equal today's; the store: `updateMortise` setting `ends: 'round'` on a
  stepped mortise returns the `round-shape` words and changes nothing (one undo entry count unchanged); `addMortise` of a round mortise
  succeeds (no step, no tilt).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the fault; `MortiseInput` and `MortiseEdit` (`store.ts:1068`ff) gain `ends?: 'round' | null` (`null` removes it).
- [ ] **Step 4: Run** `npm test` — Expected: pass. Mutate: push the fault last → the "first" assertion fails; restore.
- [ ] **Step 5: Commit** `feat(fu 926): a round-ended mortise can't be stepped or tilted (a fault)`.

### Task 4: Seating, Mortise to fit, apron Fit

**Files:**
- Modify: `src/document/mortiseJoints.ts:75`ff (`seatedInMortise`: Domino never; else `(t.ends === 'round') === roundEnded(m)`; update its doc comment's numbered list)
- Modify: `src/document/mortiseFit.ts` (planned `m` carries `ends`; `MORTISE_FIT_ROUND_TILTED` when the plan tilts/twists; `endsTwin` + `MORTISE_FIT_ENDS_CHANGED` beside `stepTwin`; doc comment steps)
- Modify: `src/document/aprons.ts` (each planned leg mortise takes its tenon's `ends`; the round-raked refusal)
- Test: `src/document/roundCutTenons.test.ts` (describe `seating and fitting`)

**Interfaces:**
- Produces: constants `MORTISE_FIT_ROUND_TILTED`, `MORTISE_FIT_ENDS_CHANGED` (exact copy in Global Constraints), exported where the other `MORTISE_FIT_*` live.

- [ ] **Step 1: Write the failing tests:**
  - `four combinations`: round/round seats; square/square seats; round tenon/square mortise and square tenon/round mortise do not.
  - `a Domino mortise seats no cut tenon`: a square tenon sized 5×19 mm against a Domino mortise → false.
  - `turned pairing` (Review Focus 4): tenon width 1/4, thickness 1/2 (rounded across the thickness), mortise `long` 1/2 `short` 1/4 round → seats.
  - `Mortise to fit copies ends`: a round tenon → the plan's mortise has `ends: 'round'`, and after `mortiseToFit` the tenon is seated.
  - `round on a raked leg refuses`: the raked-leg fixture with a round tenon → `MORTISE_FIT_ROUND_TILTED`; square → plans as today.
  - `ends twin refuses`: fit square, then set the tenon round → `MORTISE_FIT_ENDS_CHANGED` (not "meets another mortise").
  - `apron Fit re-cuts round`: Add apron with Tenons (square, fitted); set both tenons round via `updateRectTenon`; Fit → both leg mortises
    `ends: 'round'`, both seated, one undo entry.
  - `mirrored copy seats` (Review Focus 2): a mirrored instance of the round-tenoned rail + its leg → seated in the world.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** in that order; the tilted refusal is decided in step 5 of `mortiseToFitPlan` once the plan's tilt is known,
  the twin after `stepTwin`.
- [ ] **Step 4: Run** `npm test` (the loose-tenon and fu 898 "round mortise seats no cut tenon" tests now read the new rule: update any
  that asserted a SQUARE tenon unseated by a round mortise only if they still hold — they should). Mutate: drop the Domino clause → its
  test fails; swap the twin order after `MORTISE_FIT_DONE` → the twin test fails; restore.
- [ ] **Step 5: Commit** `feat(fu 926): a round tenon seats only in a round mortise; Mortise to fit and apron Fit carry ends`.

### Task 5: Edges, Plans silhouettes, snaps

**Files:**
- Modify: `src/document/bodies.ts` (`rectTenonSmoothPair(board): ((a: BodyFace, b: BodyFace) => boolean) | undefined`, undefined when no built tenon is round; plain path `bodyEdges(b, undefined, undefined, pair)` only when defined; `curvedEdges` ORs it into its `smoothPair` and drops from `joins` every join whose `f1.rtenon` or `f2.rtenon` is set before `joinsOf.set`)
- Create: `src/document/rectTenonDrawing.ts` — `rectTenonSilhouettes(b: Board, toward: readonly number[]): { A: Vec3; E: Vec3; id: string }[]`
- Modify: `src/document/drawing.ts:~503` (append them tagged `featureTag(b.id, 'tenon', id)`), `src/document/snapPoints.ts:~336`
- Test: `src/document/roundCutTenonsDrawn.test.ts` (new)

**Interfaces:**
- Consumes: Task 2's `tenonSectionRing`, `shoulderPlane`, the tip plane (`rectTenonCorners`' tip points), `toWorld`.
- Pair rule (exact): both faces carry the same `rtenon`, `|a.n[0]| ≤ 1e-9` and `|b.n[0]| ≤ 1e-9`, and `acos(a.n·b.n) ≤ 2π/HOLE_SEGMENTS + 1e-9`.
- Silhouettes: ring vertex i (shoulder point → tip point, along the tenon) is a generator where the facets before and after face opposite
  ways to `toward`, or where a run of facets square to the view begins (`holeDrawing.ts:390-410`'s rule, same 1e-9 test); none when
  `toward` is along the axis. Lines run from the shoulder plane to the tip plane at that ring point (a mitred shoulder: the point on
  the shoulder plane).

- [ ] **Step 1: Write the failing tests:**
  - `no facet lines`: a round-tenoned rail's `partGeometry(b).edges` has NO segment parallel to the length axis on the tenon's surface
    (`onRectTenonSurface` at both ends): the flats join the arcs tangentially, so none qualifies; the shoulder and tip outlines are
    drawn (every ring edge at the shoulder and at the tip present, `ring.length` segments each).
  - `square tenon edges identical`: an `ends`-free fixture's edges deep-equal a snapshot taken from master before this task.
  - `profiled rail`: a rail with an edge profile (`shapedPart`) and a round tenon → no axis-parallel line on the tenon; `joinsOf` has no
    `rtenon` join; `profileSilhouettes` does not throw.
  - `mitred end`: round tenon on a mitred rail end → shoulder ring on the oblique plane, no facet lines.
  - silhouettes: looking along the thickness (the flats face the view) → 2 generators, at the two apexes' width (the outline's sides);
    looking along the width (the flats seen edge-on) → 2, at the flats' thickness faces; ISO → 2; down the axis → 0; a square-tenoned part's `drawView` output deep-equals today's (`drawingIdentity`).
  - snaps: a round tenon's snap points are the 4 apexes (shoulder and tip) and 2 section centres, plus the 4 stock corners; none at
    the rectangle's section corners.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the pair, the joins filter, the silhouette module and the snap change.
- [ ] **Step 4: Run** `npm test` — Expected: pass. Mutate: widen the angle bound to π/2 → `square tenon edges identical` fails (its sides
  turn by 90°: must stay drawn); drop the joins filter → `profiled rail` fails; restore.
- [ ] **Step 5: Commit** `feat(fu 926): a round tenon draws no facet lines; its silhouettes and snaps`.

### Task 6: Words, panels, store

**Files:**
- Modify: `src/document/rectTenonText.ts` (`rectTenonText`: `Round-edged tenon` prefix when round; `TENON_FIELDS.ends: 'Tenon ends'`; `MORTISE_FIELDS_TEXT.ends: 'Mortise ends'`; reuse `LOOSE_ENDS_SQUARE` / `LOOSE_ENDS_ROUND`)
- Modify: `src/panels/RectTenons.tsx` (`TenonDraft`, `draftOf`, `TenonFields`: an Ends select beside Wedges/Haunch; Haunch disabled while Round and Ends disabled while a haunch is set, each with a `title`; `AddTenon`'s check memo includes `ends`; `StoredMortise` and `AddMortise`: an Ends select, disabled on a stepped/tilted/twisted stored mortise with a title; loose/Domino rows unchanged, read-only)
- Modify: `src/store/store.ts` (`RectTenonInput.ends?: 'round' | null`; `rectTenonOf` writes `ends` only when `'round'`; `updateRectTenon` removes it on `null`; mortise input as Task 3)
- Test: `src/document/rectTenonText.test.ts`, `src/panels/RectTenons.test.tsx`, `src/document/cutlist.test.ts` (the machining line)

- [ ] **Step 1: Write the failing tests:** text `Round-edged tenon 1/4" × 2", 1" long — length includes it` (and with wedges/mitre suffixes);
  a square tenon's text unchanged; the cut list's part row machining line and the Plans key read the same string; panel: the tenon form's
  `Tenon ends` select (`Square`, `Round`), choosing Round calls `updateRectTenon` with `{ ends: 'round' }`, Square with `{ ends: null }`;
  Haunch disabled under Round and vice versa; the mortise form's `Mortise ends` select writes `ends`; disabled on a stepped stored mortise;
  Add tenon with Round adds a round tenon.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npm run build` — Expected: pass, BUILD OK.
- [ ] **Step 5: Commit** `feat(fu 926): Tenon ends and Mortise ends in Properties; round tenon words`.

### Task 7: Perf guard

**Files:**
- Create: `src/viewport/roundTenonPerf.test.ts` (modelled on `src/viewport/roundMortisePerf.test.ts`)

- [ ] **Step 1:** Fixture: four rails, each with two round tenons (eight), plus their round mortises in four stiles/legs. Measure the
  rebuild (`partGeometry` + mesh build as the template does) minimum of 9; record the median of 9 such minimums by running it alone.
- [ ] **Step 2:** Set `ROUND_TENON_BOUND` = 3 × that median (rounded up to a whole ms); write it with a comment of the measurement.
- [ ] **Step 3:** Mutate: force the slow path (e.g. disable the pair's `undefined` short-cut so every part takes it, or rebuild without the
  geometry cache) → the guard fails; restore. Run alone 3× — Expected: pass each time.
- [ ] **Step 4: Commit** `test(fu 926): perf guard for round tenons`.

### Task 8: Records

**Files:**
- Modify: `docs/invariants.md` (inv 67 round-ends clause: a round CUT tenon, both-or-neither seating, `round-shape`, `round-haunch`, the
  Mortise to fit / apron Fit carry; inv 16: the round tenon's no-facet rule and silhouettes; inv 40: `RECT_TENON_FIELDS` includes `ends`),
  `CLAUDE.md` (the condensed inv 67/16 lines, `CURRENT_VERSION` 49, test count, follow-ups range), `docs/versioning.md` (row 48→49 with the
  harm), `docs/module-map.md` (`rectTenonDrawing.ts`), `docs/follow-ups.md` (926 BUILT; new 928 copy review listing every draft string;
  any residue), `docs/browser-verification-round-cut-tenons.md` (the spec §9 rows, PENDING).
- [ ] **Step 1:** Write them; `npm test` and `npm run build` — Expected: pass, BUILD OK.
- [ ] **Step 2: Commit** `docs(fu 926): invariants 16, 40, 67; versioning; module map; follow-ups; browser check pending`.
