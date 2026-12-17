# Staked Pins (fu 1106) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pin a staked stool's legs into the seat: a level pin bored straight in from the seat's edge, stopped past the tenon, crossing a leaning leg's round tenon at an oblique angle in the leg's frame.

**Architecture:** The socket half stays a bore along a socket-part dimension and gains a stop (`HoleRow.pinDepth`). The tenon half gains an oblique direction (`RoundTenon.pinTurn`, `pinTilt`, degrees) with ONE direction helper beside `roundPinHole`. The writer (`roundPinPlan`) stops refusing leans and tilts and decomposes the world pin into the tenon's frame. The recogniser measures between bore LINES. Schema 76.

**Tech Stack:** TypeScript, Vitest, React (panel), Three.js readers (unchanged, verified in the browser).

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-staked-pins-design.md` (calls K1–K12; the user's rulings in §1, K6).

## Global Constraints

- Schema 75 → 76, one bump for both new key sets (K4). `docs/versioning.md` gets row 75→76 with the harm a 75 build would do.
- Every shipped square pin loads, reads, draws and judges byte-identically: absent `pinTurn`/`pinTilt`/`pinDepth` = today (K3, §5).
- `MIN_PIN_SKIN` = 1/16" (import from `mortises.ts`, the one home). Bearing past the far wall = one pin diameter (K7, K10).
- Pin ↔ socket axis angle ≥ 45°, else refuse (K1). |pinTurn| < 45°, |pinTilt| < 45° (K3).
- No draw on an oblique joint (K8). Linked Leg Shape at non-90° steps refuses (K6, the user's ruling).
- inv 58: never judge a pin fault inside `tenonFaults`, `holeFaults` or `seatedIn`. inv 44: mirrors by flag flips. inv 19/52: words and lengths through their one homes.
- New words are drafts for a later copy review (K12); reuse `DRAWBORE_TEXT.runs/through/stopped/depth` in the panel (K9).
- `src/exports.allow.json` only shrinks; `npm run build` before claiming anything compiles.

## Review Focus

1. A seat whose legs are pinned, then one leg's lean edited: each leg must read `The pin's bores don't line up.`, nothing throws, re-picking re-pins (K11) — Task 4 test `a changed rake misaligns, never throws`.
2. A three-legged stool of SEPARATE legs at 120°: every leg pins from its nearest edge (the user's model) — Task 5 test `three separate legs each pin`.
3. A square post/rung pinned before this round: identical stored keys, line text, drawn hole and state after load — Task 1 loader guard and Task 3 `square pin unchanged` guard.
4. A reamed staked tenon (the usual staked tenon): pins with draw 0; `Draw` hidden — Task 5 and Task 6 tests.
5. Typing a `Bore depth` that stops inside the socket or within 1/16" of the far face: refused with the fault's own words, nothing written — Task 5 test `a stopped depth that adds a fault refuses`.

---

### Task 1: Stored keys, loader, mirrors, schema 76

**Files:**
- Modify: `src/document/types.ts` (HoleRow pin group ~188–198; RoundTenon pin group ~592–597)
- Modify: `src/document/document.ts` (CURRENT_VERSION 531; v76 comment beside v75 ~525; `validateHoleRows` ~883–890; round tenon validation ~939–947)
- Modify: `src/document/holes.ts` (field tables :18, :38; `socketPinKeys` :178; mirror :195)
- Modify: `src/document/roundTenons.ts` (field table :20; `tenonPinKeys` :81; `mirrorTenons` :117; `unpinTenon`)
- Modify: `docs/versioning.md`
- Test: `src/document/staked.load.test.ts` (new)

**Interfaces:**
- Produces: `HoleRow.pinDepth?: number`; `RoundTenon.pinTurn?: number`, `RoundTenon.pinTilt?: number`; `CURRENT_VERSION = 76`; `foldPinTurn(across: 'width'|'thickness', turn: number): { pinAcross: 'width'|'thickness'; pinTurn?: number }` in `roundTenons.ts` (normalises the turn into (−45°, 45°], swapping the dimension and shifting by ∓90° past it; a tie at ±45° lands on `width`, as `foldKerf`'s "width on a tie").

- [ ] **Step 1: Write the failing tests** — `staked.load.test.ts`:
  - `pinDepth round-trips only with the socket pin group`: a row with the 4 pin keys + `pinDepth: 2.25` keeps it; without the group, `pinDepth` 0, −1, NaN or `'2'` drops the ENTRY (the row is gone, the rect S1 rule).
  - `pinTurn/pinTilt round-trip only with the tenon pin group`: kept when finite and |·| < 45; dropped entry when without the group, non-finite, or |·| ≥ 45; `0` is not stored (written absent).
  - `a v75 project loads byte-identical` (the 1099 (d) post/rung fixture from `roundPins.text.test.ts` at version 75 → same boards, version 76).
  - `mirrors`: `mirrorTenons([t with pinTurn 12, pinTilt 8], 'width')` → pinTurn −12, pinTilt 8; along `'length'` → both unchanged (tilt is tip-relative); twice → the input. A row mirrored across `pinAcross` flips `pinFrom`, keeps `pinDepth`.
  - `foldPinTurn('width', 50)` → `{ pinAcross: 'thickness', pinTurn: -40 }`; `foldPinTurn('width', 0)` → `{ pinAcross: 'width' }` (no key); at exactly ±45° the result keeps `width` (the tie rule) — assert both signs, and that folding twice is stable.
- [ ] **Step 2: Run** `npx vitest run src/document/staked.load.test.ts` — FAIL.
- [ ] **Step 3: Implement** the keys in types (doc comments citing fu 1106 K2/K3), the loader checks (inside each pin group, entry dropped when malformed), the field tables, `socketPinKeys`/`tenonPinKeys`/unpin helpers carrying the new keys, `mirrorTenons` reversing `pinTurn` across width/thickness through `foldPinTurn`, `CURRENT_VERSION = 76`, the v76 doc comment and `docs/versioning.md` row (harm: a 75 build's `validateHoleRows`/round tenon validation rebuild the groups from known keys and silently drop the stop and the angles, so a stopped oblique pin reads as a square through one).
- [ ] **Step 4: Run** the new file plus `npx vitest run src/document/roundPins src/document/document.test.ts src/document/migrate` — PASS. Mutate: drop the `|·| < 45` check → a test red.
- [ ] **Step 5: Commit** `fu 1106 task 1: pinDepth, pinTurn, pinTilt; schema 76`.

### Task 2: The socket half — stopped bore and its faults

**Files:**
- Modify: `src/document/socketPins.ts` (`socketPinHole`, `SocketPinFault`, `socketPinFaults`)
- Modify: `src/document/holeText.ts` (`socketPinFaultText` new kinds; `socketPinWords` stop)
- Test: `src/document/staked.socket.test.ts` (new)

**Interfaces:**
- Consumes: Task 1 keys.
- Produces: `SocketPinFault = 'not-plain' | 'bad-axis' | 'leaves-socket' | 'too-wide' | 'stops-short' | 'breaks-out' | 'meets'` (`tilted` REMOVED); `socketPinFarWall(b, r): number | null` (distance from `pinFrom`'s face along `pinAcross` to the socket's far wall where the pin crosses it, one home, exported for Task 6's default).

- [ ] **Step 1: Write the failing tests** (fixture: seat 14 × 14 × 1-1/2, a 1" socket face `thickness`, tilted `tiltAlong: 0.2`, pinned across `width` from `min`):
  - `a stopped bore is blind`: `socketPinHole` with `pinDepth: 3` → `depth === 3`, `reach === 3`, `through === false`; without it unchanged from today (deep-equal to a pre-round snapshot of the same row).
  - `a tilted socket is no longer a fault`: `socketPinFaults` on the tilted row with a clean pin → `[]`.
  - `stops-short` when `pinDepth < farWall + pinDiameter` (exact boundary: equal is clean); `breaks-out` when `width − pinDepth < 1/16` (equal is clean). Mutate both comparisons.
  - `too-wide on a tilted socket uses the pin's extent`: a pin whose diameter is below the socket's but whose extent along the socket axis `d / sin(angle)` is not → `too-wide`.
  - Words: `socketPinFaultText('stops-short')`, `('breaks-out')` are non-empty drafts; the hole line of a stopped pin contains `, stopped 3" deep from the width min side`.
- [ ] **Step 2: Run** `npx vitest run src/document/staked.socket.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Order: `not-plain`, `bad-axis`, `leaves-socket`, `too-wide`, `stops-short`, `breaks-out`, `meets` (`meets` on the stopped prism). Extents: the pin's half-extent along the socket's unit bit is `r / sin(θ)`, θ the angle between pin and bit; `leaves-socket` tests `pinAt ∓ r/sin θ` against 0 and the depth along the bit. Draft words: `stops-short` "The pin stops before it has crossed the socket — bore it deeper."; `breaks-out` "The pin's bore would leave too little wood past its end — bore it shallower, or right through." (copy review owed).
- [ ] **Step 4: Run** the new file and `src/document/socketPins.test.ts src/document/roundPins*.test.ts src/document/roundPinPlan.test.ts` — PASS (update the one `tilted` expectation in `roundPins.copy.test.ts` / `socketPins.test.ts`: the kind is gone; keep the no-"yet" guard over the remaining kinds).
- [ ] **Step 5: Commit** `fu 1106 task 2: stopped socket pins, tilted sockets judged by extent`.

### Task 3: The tenon half — the oblique bore, its mouths and faults

**Files:**
- Modify: `src/document/roundTenons.ts` (`roundPinHole` :429, `roundMouthOnSurface` :444, `roundPinFaults` :475)
- Test: `src/document/staked.tenon.test.ts` (new)

**Interfaces:**
- Consumes: Task 1 keys, `foldPinTurn`.
- Produces: `tenonPinDir(t: RoundTenon): V3` — the pin's unit direction in the part's local frame (length, width, thickness): start along `pinAcross`, rotate `pinTurn` about the length axis toward the other section dimension, then tilt `pinTilt` toward the tip (`+length` when `end === 'max'`). THE one home; `roundPinHole`, `roundMouthOnSurface`, `roundPinFaults` and Task 5 read it.

- [ ] **Step 1: Write the failing tests:**
  - `square pin unchanged`: for every tenon pin fixture in `roundPins.*.test.ts` and `roundPinMinors*.test.ts`, `roundPinHole` deep-equals today's result (snapshot taken from master before the change) and `roundPinFaults` equals today's.
  - `tenonPinDir`: square → `[0,1,0]` for width; `pinTilt: 10` on an `end: 'max'` tenon → x = sin 10°, y = cos 10°; `pinTurn: 30` from width → y = cos 30°, z = sin 30°.
  - `the oblique bore crosses the axis at pinAt`: the hole's line passes within 1e-9 of the tenon-axis point `pinAt` from the shoulder; its centre and its far end both lie on the tenon's cylinder (radius within 1e-9); `depth === reach` = that chord.
  - `mouths on the surface`: `roundMouthOnSurface` maps points of the oblique bore's rims onto the cylinder (|radius − R| < 1e-9), moving them along the bore direction.
  - `leaves-tenon by extent`: an oblique pin near the shoulder that is clean when square but whose tilted footprint reaches the shoulder → `leaves-tenon`; mutate the extent term (drop the slope run) → red.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Extent along the tenon axis of the bore inside the cylinder: `r / cos(tilt) + R · |tan(tilt)|` (R the tenon radius at the station; on a taper the larger end of the span). `too-wide`: `pinDiameter / cos(tilt)` against the diameter there — derive, test, mutate; the plan's formula is a hypothesis (CLAUDE.md: reviewer-supplied numbers have been wrong).
- [ ] **Step 4: Run** the new file and `src/document/roundPins*.test.ts src/document/roundTenons*.test.ts src/document/section*.test.ts src/document/diagram*.test.ts` — PASS.
- [ ] **Step 5: Commit** `fu 1106 task 3: the tenon's oblique pin bore`.

### Task 4: The recogniser between bore lines

**Files:**
- Modify: `src/document/tenonJoints.ts` (`roundPin` :260–286)
- Test: `src/document/staked.joint.test.ts` (new)

**Interfaces:**
- Consumes: Tasks 2–3 bores.
- Produces: `roundPin` unchanged signature; oblique joints read `pinned` or `misaligned` only.

- [ ] **Step 1: Write the failing tests:**
  - `a staked leg pinned by hand reads pinned`: a leaning leg (lean x 0.2) in a tilted seat socket, the socket pin along seat `width` stopped, the tenon pin set to the decomposed angles (computed in the test from the world geometry, not from the code under test) → `{ state: 'pinned' }`.
  - `a 1/32" offset along the axis reads misaligned on an oblique joint` (no draw, K8).
  - `square joints unchanged`: every `roundPin` expectation in `roundPins.joint.test.ts` still holds (run it).
  - `a changed rake misaligns, never throws`: change the leg's lean after pinning → `misaligned`.
- [ ] **Step 2: Run** — FAIL (pinned reads misaligned/drawbored today).
- [ ] **Step 3: Implement**: draw = the signed offset along `out` between the two bore LINES' closest points (each line through its hole centre along its world bit); across = the lines' skew distance; parallel test unchanged. Oblique (tenon `pinTurn`/`pinTilt` present): `pinned` within 1e-9, else `misaligned`.
- [ ] **Step 4: Run** the new file, `roundPins.joint.test.ts`, `roundPinPlan.test.ts`, `pegs*.test.ts` — PASS.
- [ ] **Step 5: Commit** `fu 1106 task 4: the round pin recogniser measures between bore lines`.

### Task 5: The writer

**Files:**
- Modify: `src/document/roundPinPlan.ts` (`RoundPinSpec` :29, `roundPinPlan` :113–231)
- Modify: `src/document/tenonText.ts` (K1 successor words for `ROUND_PIN_SQUARE`; `ROUND_PIN_OBLIQUE_DRAW` draft)
- Test: `src/document/staked.plan.test.ts` (new)

**Interfaces:**
- Consumes: Tasks 1–4; `tenonPinDir`, `foldPinTurn`, `socketPinFarWall`.
- Produces: `RoundPinSpec.depth?: number` (absent = through; the TARGET's depth from its `pinFrom` face); `obliqueJoint(doc, tenonPartId, tenonId): boolean` (for the panel's Draw gate and defaults).

- [ ] **Step 1: Write the failing tests** (fixtures per spec §6: three SEPARATE legs at 120° in a 14 × 14 × 1-1/2 seat, each leaning ~12° outward; four placements of one Leg Shape turned 0/90/180/270 leaning toward the corners; a linked three-placement Leg Shape; a reamed variant):
  - `three separate legs each pin`: each leg pinned from the seat side its `Bored from` lists first → a document; every leg reads `pinned`; each tenon stores `pinTurn`/`pinTilt` matching the world (recomputed in the test).
  - `four linked legs pin through the closure`: one call pins all four sockets, the shared tenon stores one direction, all read `pinned`.
  - `linked three-placement refuses`: → `roundPinRefused(<name>, ROUND_PIN_TWO_PLACES)` (or the new words if Task 6 adds them), nothing written.
  - `depth per row`: on an asymmetric seat (one socket 2" from its edge, another 3"), each row stores its own depth = its far wall + the target's bearing (typed depth − target's far wall).
  - `a stopped depth that adds a fault refuses`: depth short of the far wall → `roundPinRefused(.., socketPinFaultText('stops-short'))`; nothing written.
  - `draw on an oblique joint refuses` with `ROUND_PIN_OBLIQUE_DRAW`; `reamed staked pins with draw 0`.
  - `a pin within 45° of the socket's axis refuses` with the K1 words.
  - `square joints unchanged`: `roundPinPlan.test.ts` passes untouched but for its `ROUND_PIN_SQUARE` lean expectation, now a pin.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**: drop `leans()` refusal; the tenon's direction = the socket pin's world direction mapped into the tenon part's local frame (inverse of `toWorld`'s rotation), signed to point from the socket's `pinFrom` side; decompose: `pinAcross` = the section dimension with the larger component, `pinTurn` from the two section components, `pinTilt` = asin of the length component signed toward the tip, then `foldPinTurn`; refuse (K1 words) when |pinTilt| ≥ 45 or the pin–socket angle < 45°. `pinAt` = the crossing of the pin line with the tenon axis, from the shoulder. Rows get `pinDepth` per K6's depth-per-row rule. `clean()` the angles; write absent at 0.
- [ ] **Step 4: Run** the new file, `roundPinPlan.test.ts`, `store.roundPins*.test.ts`, `roundPegs*.test.ts` — PASS; mutate the 45° bound and the per-row depth.
- [ ] **Step 5: Commit** `fu 1106 task 5: the writer pins staked joints`.

### Task 6: Defaults, the Pin block and the lines

**Files:**
- Modify: `src/document/roundPinPlan.ts` (`roundPinSides` :236, `defaultRoundPin` :277, `roundPinView` :296)
- Modify: `src/panels/RoundTenons.tsx` (`RoundPin` :48–115)
- Modify: `src/document/tenonText.ts` (`tenonPinWords` oblique words; `roundPinSideOption` stopped variant)
- Modify: `src/document/holeText.ts` (`socketPinWords` stop)
- Test: `src/panels/RoundTenons.staked.test.tsx` (new), `src/document/staked.text.test.ts` (new)

**Interfaces:**
- Consumes: Task 5's `RoundPinSpec.depth`, `obliqueJoint`, `socketPinFarWall`.
- Produces: `roundPinView(...).noDraw: boolean` (replaces `reamed` as the Draw gate: reamed OR oblique); `roundPinSides` entries gain `stoppedLength?: number`.

- [ ] **Step 1: Write the failing tests:**
  - `defaults on a staked joint`: `defaultRoundPin` → `depth` = farWall + d + 1/16 snapped up to the grid, under `width − 1/16`; `Bored from` = the nearest clean edge (shortest stopped length first). On today's post fixture: no `depth` (through), side unchanged.
  - Panel: on a staked leg, `Pin runs` shows `Stopped`, `Bore depth` shows the stored depth, no `Draw` field; switching `Pin runs` to `Right through` sends `depth: undefined`; typing a depth commits through `setRoundPin`; options read `Width face — min side, 2-3/4" deep` when stopped.
  - Lines: the hole line ends `, stopped 2-3/4" deep from the width min side`; an oblique tenon line names the angle (draft: `, bored at 12° off square for a 1/4" pin 1/2" from the shoulder`).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** with the rect block's `DRAWBORE_TEXT.runs/through/stopped/depth` for labels.
- [ ] **Step 4: Run** the new files and `RoundTenons.pin.test.tsx`, `roundPins.copy.test.ts`, `roundPins.text.test.ts` — PASS; then `npm run build`.
- [ ] **Step 5: Commit** `fu 1106 task 6: the Pin block's stop, defaults and lines`.

### Task 7: Docs, full suite, browser check

**Files:**
- Modify: `docs/invariants.md`, `docs/invariants-condensed.md`, `CLAUDE.md` (inv 58's PIN sentence: an oblique tenon pin, a stopped socket pin; inv 50 unchanged unless the pin sentence moves), `docs/module-map.md`, `docs/follow-ups.md` (1106 BUILT; 1107's stopped part; new: seat bore at a free angle for linked three-legged stools; carrying pins through lean edits; draw on oblique joints; copy review of the new words), `docs/browser-verification-staked-pins.md` (new)

- [ ] **Step 1:** Docs as listed; mutate nothing.
- [ ] **Step 2:** Full suite in a detached worktree with symlinked `node_modules` (memory: run-full-suite-in-a-worktree): `npx vitest run` — all green (timing guards: re-run quiet).
- [ ] **Step 3:** `npm run build` — clean.
- [ ] **Step 4:** Browser (the user's Chrome, `localhost:5199`, a NEW project `fu 1106 check: staked stool`, left on dev): three separate legs splayed outward in a seat; pin each from the panel; check: the seat's bore enters the edge level and stops past the tenon; X-ray shows the tenon's oblique bore on the same line; `Pinned.` on each; the cut list's Pegs block lists three pegs; Plans draws the bores; one lean changed → `The pin's bores don't line up.`; record rows in the browser doc.
- [ ] **Step 5:** Final review (one fresh reviewer, most capable model, whole branch); fix Important findings; commit.
