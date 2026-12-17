# Wedge kerf turned to the receiver's grain (fu 1099 (h)) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A wedged round tenon's kerf can turn about its axis (`wedgeAngle`), defaults square to its through receiver's grain, and re-squares in one click.

**Architecture:** One stored key, folded to one form per kerf by `foldKerf` (`roundTenons.ts`); `kerfTheta` is the ONE reader of the kerf's direction (bodies, grain note, square test). `wedgeSquareTo` (`mortiseJoints.ts`) replaces `wedgeSpreadFor` as the default. Schema 73.

**Tech Stack:** TypeScript, Vitest, React (panels), Zustand store.

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-wedge-angle-design.md` (approved 2026-12-17, words as written; §4/§5 sign convention corrected at planning, see §5). Predecessor: `docs/superpowers/specs/2026-12-17-sloyd-wedged-round-tenons-design.md`.

## Global Constraints

- Branch `wedge-angle-1099h` off `master`; merge `--no-ff` locally; no PR; no deploy without the user's "merge and deploy".
- `CURRENT_VERSION` 72 → **73**. A v72 file loads unchanged (absent angle = today's kerf, bit-identical bodies).
- `wedgeAngle` in degrees, stored to 0.1°, folded into **(−45°, 45°]**, never stored when |a| < 0.05 (absent = 0).
- Handedness: kerf normal at **θ = a** from +width (spread `width`), **θ = a + 90°** (spread `thickness`), in (width, thickness).
- Square tolerance for the button and the note: **0.5°**, kerf normals compared modulo 180°.
- Words, verbatim (spec §9): `Wedge turned`; `Square to {Seat}'s grain` (button); `Square to {Seat}'s grain.` (note); `, spreading 34° from the width toward the thickness` (signed turn, as the field shows it: `−34°`; "the thickness toward the width" for spread `thickness`); `Type a turn between −90° and 90°.`
- Every test mutated (CLAUDE.md); record each mutation and its result in the task's commit message body.
- Stage explicit paths; never `git stash`.

## Review Focus

1. A tenon whose spread select is changed after a turn: the turn clears (spec §4) and the kerf lands exactly on the new spread — Task 5 test `the select clears the turn`.
2. A mirrored leg (Mirror along width) of a turned kerf: the copy's kerf is the mirror image (negated, ±45 folded) — Task 2 test `mirror along width negates and folds 45`.
3. An end-grain receiver (grain along the tenon): no square exists; adding a wedge falls back to `width`, no button — Task 4 test `end-grain receiver: null`.
4. A no-op edit (re-typing the same turn, or a turn that folds to the stored form) pushes no undo entry (inv 4) — Task 2 test `same folded turn is a no-op`.
5. Linked legs: one edit turns both copies; the note is per copy — Task 4 test `linked pair at 180° both square`.

---

### Task 1: Schema 73, the key, `foldKerf`, `kerfTheta`, the loader

**Files:**
- Modify: `src/document/types.ts` (`RoundTenon`), `src/document/roundTenons.ts` (`TENON_FIELDS`, new helpers), `src/document/document.ts` (`CURRENT_VERSION`, the v73 doc comment beside v72's at ~506, the tenon validator ~896–910)
- Modify test: `src/document/wedgedTenons.load.test.ts` (its `CURRENT_VERSION` 72 pin becomes a "72 file loads unchanged" case)
- Create test: `src/document/wedgeAngle.load.test.ts`
- Docs: `docs/versioning.md` (the v73 row: harm as spec §4)

**Interfaces:**
- Produces: `RoundTenon.wedgeAngle?: number`;
  `foldKerf(spread: 'width' | 'thickness', angle: number): { wedgeSpread: 'width' | 'thickness'; wedgeAngle?: number }` (input any finite degrees; output folded, rounded 0.1°, key absent under 0.05);
  `kerfTheta(t: Pick<RoundTenon, 'wedgeSpread' | 'wedgeAngle'>): number` (radians, θ per Global Constraints; requires `wedgeSpread`).

- [ ] **Step 1: Write failing tests** (`wedgeAngle.load.test.ts`)
  - `this build writes 73; a 74 file is refused` (as the 72 file's pin).
  - `foldKerf`: (`width`, 0) → `{wedgeSpread:'width'}` (no key); (`width`, 30) → width 30; (`width`, 45) → width 45; (`width`, −45) → thickness 45; (`width`, 60) → thickness −30; (`width`, 90) → `{wedgeSpread:'thickness'}`; (`width`, −90) → thickness (no key); (`thickness`, 45) → thickness 45; (`thickness`, 60) → width −30; (`width`, 30.04) → 30; (`width`, 0.04) → no key; every output's `kerfTheta` equals the input's modulo π (within 1e-9 before rounding: test on unrounded-exact inputs).
  - `kerfTheta`: width 0 → 0; thickness, no angle → π/2; width 90 ≡ thickness 0 modulo π.
  - Loader: a v72 file with a wedge loads with no `wedgeAngle` key; a v73 tenon with `wedgeAngle: 30` keeps it; `wedgeAngle: 60` loads folded (thickness, −30); `wedgeAngle: 0` loads with no key; `NaN`, `"30"`, `95` DROP the tenon entry (the other tenons kept); `wedgeAngle` with no wedge group drops the entry.
  - `sameTenon` sees `wedgeAngle` (two tenons differing only in it are not the same).
- [ ] **Step 2: Run** `npx vitest run src/document/wedgeAngle.load.test.ts src/document/wedgedTenons.load.test.ts` — Expected: FAIL (no `foldKerf`, version 72).
- [ ] **Step 3: Implement.** Fold: θ = θ(spread, angle) in degrees; width at θ reduced to (−90, 90] if that lies in (−45, 45], else thickness at θ − 90 reduced likewise (exactly one of the two lies in (−45, 45]: width 45 ≡ thickness −45, thickness 45 ≡ width −45, so no tie rule is needed). Round to 0.1° after folding. Validator: after the wedge-group check, `wedgeAngle` present ⇒ wedge group present and `Number.isFinite` and |v| ≤ 90, else `continue`; then spread the folded result over the entry. Add `wedgeAngle: true` to `TENON_FIELDS`.
- [ ] **Step 4: Run** the two files, then `npx vitest run src/document/` — Expected: PASS (fix any other 72 pins by reading them: each must become a 73 pin or a "72 loads" case, never deleted).
- [ ] **Step 5: Commit** `fu 1099 (h): schema 73, wedgeAngle, foldKerf and kerfTheta (spec §4)`.

### Task 2: Every rebuild site carries it; the mirror; the store

**Files:**
- Modify: `src/store/store.ts` (`updateTenon` ~3534), `src/document/legSockets.ts` (`fitTop` ~597–602), `src/document/roundTenons.ts` (`mirrorTenons` ~77)
- Test: `src/store/store.roundTenons.test.ts`, `src/document/legSockets.taper.test.ts` (or the file holding Fit seat's wedge-keep test: `grep -n wedgeSpread src/document/legSockets*.test.ts`), `src/document/roundTenons.test.ts`

**Interfaces:**
- Consumes: `foldKerf`, `kerfTheta` (Task 1).
- Produces: `updateTenon` accepts `wedgeAngle` on `next`, folds `{wedgeSpread, wedgeAngle}` before `sameTenon`, refuses a non-finite or |a| > 90 with `WEDGE_TURN_BOUND = 'Type a turn between −90° and 90°.'` (exported from `tenonText.ts`, the words' home).

- [ ] **Step 1: Write failing tests**
  - store: `a diameter edit keeps the turn`; `typing 60 from the width stores thickness −30`; `same folded turn is a no-op` (undo stack length unchanged); `95 is refused with WEDGE_TURN_BOUND`; `clearing the wedge removes the turn`; `0 writes no key`.
  - Fit seat: re-fitting a wedged leg keeps `wedgeAngle`.
  - `mirror along width negates and folds 45` (width 30 → width −30; width 45 → thickness 45, the folded −45; thickness 20 along thickness → −20); `mirror along length keeps the turn`; `lowerTenons` round-trips a turned tenon to the stored object.
- [ ] **Step 2: Run** those files — Expected: FAIL.
- [ ] **Step 3: Implement.** `updateTenon`: bound check before folding; fold only when `wedgeSpread` present. `fitTop`: add `wedgeAngle: old.wedgeAngle` the way the other keys ride (absent stays absent). `mirrorTenons(ts, d)`: for `width`/`thickness`, map each turned tenon through `foldKerf(spread, −angle)`; untouched tenons keep their object.
- [ ] **Step 4: Run** the files — Expected: PASS.
- [ ] **Step 5: Commit** `fu 1099 (h): the turn rides every rebuild; a mirror reverses it (spec §4)`.

### Task 3: The kerf turned (`roundKerf`) and its wood

**Files:**
- Modify: `src/document/bodies.ts` (`roundKerf` ~407)
- Create test: `src/document/wedgeAngle.bodies.test.ts`

**Interfaces:**
- Consumes: `kerfTheta` (Task 1).

- [ ] **Step 1: Write failing tests**
  - `0° is bit-identical`: a schema-72 wedged leg (straight and tapered) — `boardBodies` deep-equal with and without `wedgeAngle` absent vs the master build's output (snapshot the planes, not a file snapshot: compare `roundKerf`'s planes computed by a copy of today's formula in the test).
  - `90° from width is the thickness kerf` (bodies deep-equal within 1e-12).
  - `30° kerf`: a point on the axis-plane at θ+90° inside the kerf depth is NOT in any body; a point at θ (the spread direction) at radius 0.9·r is in a body.
  - convexity: every body passes the existing convexity helper used in `wedgedTenons.bodies.test.ts`.
  - weight: square tip — `roundKerfWood` at 0° and 30° equal within the measured facet tolerance (measure first, state the bound in the test with its measurement); angle-cut tip (a leg top cut level at 10°) — `roundKerfWood` at 30° equals an independent Monte-Carlo or slab-integral measure within 1%, and differs from 0°.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** `sides`: normals `±(0, cos θ, sin θ)` through the section centre `(width/2, thickness/2)`, offset `±wedgeKerf/2`. At θ = 0 or π/2 produce EXACTLY today's planes (use the axis-aligned branch when `wedgeAngle` is absent).
- [ ] **Step 4: Run** this file and `npx vitest run src/document/wedgedTenons.bodies.test.ts src/document/weight*.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `fu 1099 (h): the kerf turned about the axis (spec §5, §8)`.

### Task 4: `wedgeSquareTo` and the grain note on the turned direction

**Files:**
- Modify: `src/document/mortiseJoints.ts` (`wedgesAcrossGrain` ~370, `wedgeSpreadFor` ~393 → `wedgeSquareTo`)
- Create test: `src/document/wedgeAngle.square.test.ts`; adjust `src/document/wedgeGrain.test.ts` only by adding cases.

**Interfaces:**
- Consumes: `kerfTheta`, `foldKerf`.
- Produces: `wedgeSquareTo(boards: readonly Board[], part: Board, t: { id: string }): { wedgeSpread: 'width' | 'thickness'; wedgeAngle?: number } | null` (spec §6; null = unseated, not through, not solid, or |g⊥| < 1e-6); `kerfOffSquare(boards, part, t: RoundTenon): { receiver: number; off: number } | null` (degrees off square modulo 180°, the receiver's board index; null when `wedgeSquareTo` is null). `wedgeSpreadFor` is deleted (its one caller moves; `src/exports.allow.json` never grows).

- [ ] **Step 1: Write failing tests**
  - splayed stool (the 4-legged fixture of `wedgeGrain.test.ts`/`stoolFixture.ts` with tapered tenons through reamed seat sockets, as the 1099 (b) browser check): `kerfOffSquare` for spread width, no angle ≈ 33.5° (±0.1); after applying `wedgeSquareTo` → < 0.05.
  - `linked pair at 180° both square` (Front right and Back left share storage: both copies' `kerfOffSquare` < 0.05 after one write).
  - a square (plumb, unrotated) stool: `wedgeSquareTo` gives today's `wedgeSpreadFor` answer and no angle (each leg).
  - `end-grain receiver: null`; sheet-good seat: null; unseated tenon: null; stopped hole: null.
  - grain note: a kerf turned so the spread runs 50° off the grain fires; 40° off does not (√½ unchanged); the rect tenon path's existing tests untouched.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** per spec §6 (`g⊥`, `w = g⊥·W`, `h = g⊥·T`, θ = atan2(h, w), then `foldKerf('width', θ°)`). Confirm `worldDirOf(part, 'width'|'thickness')` are orthonormal to the length under a lean (a test with a leaned leg: |dot| < 1e-9); if not, project and state it in the spec. `wedgesAcrossGrain` gains an optional `theta` for round tenons: spread dir `cos θ·W + sin θ·T`.
- [ ] **Step 4: Run** this file and `wedgeGrain.test.ts`, `wedgedTenons.joints.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `fu 1099 (h): wedgeSquareTo, the turned grain note (spec §6, §7)`.

### Task 5: Words and the panel

**Files:**
- Modify: `src/document/tenonText.ts` (`tenonWedgeWords` ~83, the new strings), `src/panels/RoundTenons.tsx`, `src/panels/AngleField.tsx` (optional `min?: number` and `invalid?: string` props, defaults unchanged)
- Test: `src/document/tenonText.test.ts`; the panel's existing test file if one covers `RoundTenons` (`grep -ln RoundTenons src/panels/*.test.tsx`), else a new `src/panels/RoundTenons.wedgeAngle.test.tsx` in that file's style.

**Interfaces:**
- Consumes: `wedgeSquareTo`, `kerfOffSquare` (Task 4), `WEDGE_TURN_BOUND` (Task 2).
- Produces (in `tenonText.ts`): `WEDGE_TURN_LABEL = 'Wedge turned'`, `squareButtonText(receiver: string)`, `squareNoteText(receiver: string)`.

- [ ] **Step 1: Write failing tests**
  - bench: width, no angle → today's string exactly; width 34 → `…kerf, spreading 34° from the width toward the thickness — make 1 wedge per tenon`; width −34 → `spreading −34° from the width toward the thickness`; thickness 12.5 → `spreading 12.5° from the thickness toward the width` (whole degrees print without `.0`, as `taperAngleText`).
  - panel: adding a wedge on the splayed leg stores the square form and shows `Square to Seat's grain.`; typing 0 in `Wedge turned` shows the button `Square to Seat's grain` and hides the note; clicking it re-squares in ONE undo step; `the select clears the turn`; typing 95 shows `Type a turn between −90° and 90°.`; an unseated tenon shows neither note nor button.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** `addWedge` spreads `wedgeSquareTo(...) ?? { wedgeSpread: 'width' }`; the select's `attempt` passes `wedgeAngle: undefined`; `AngleField label={WEDGE_TURN_LABEL} value={tenon.wedgeAngle ?? 0} min={-90} max={90} invalid={WEDGE_TURN_BOUND}` under the select; note when `off ≤ 0.5`, button when `off > 0.5`; receiver name as the grain note reads it.
- [ ] **Step 4: Run** the files, then `npm run build` — Expected: PASS, build clean (tsc, eslint hooks, vite).
- [ ] **Step 5: Commit** `fu 1099 (h): Wedge turned, Square to the grain, the bench words (spec §9)`.

### Task 6: Records, full suite

**Files:** `docs/invariants.md` (inv 58, full), `docs/invariants-condensed.md` (58), `CLAUDE.md` (inv 58's line: append "; a wedge's turn is `wedgeAngle`, folded by `foldKerf`, read only through `kerfTheta`"; `CURRENT_VERSION` **73** in Versioning), `docs/module-map.md` (`roundTenons.ts`, `mortiseJoints.ts`, `bodies.ts` entries), `docs/versioning.md` (Task 1's row, checked), `docs/follow-ups.md` (fu 1099 Status line IN its entry, `grep -n '^\*\*1099\. '`: (h) BUILT on `wedge-angle-1099h`, not merged), the spec's Status line (BUILT).

- [ ] **Step 1:** Write the records (no Production/rollback lines yet: those land at deploy).
- [ ] **Step 2:** Full suite in a detached worktree (memory: run-full-suite-in-a-worktree): `npm test` — Expected: all pass, count ≥ 21095 + this round's.
- [ ] **Step 3:** `npm run build` — Expected: clean.
- [ ] **Step 4: Commit** `fu 1099 (h): records`.

### Task 7: Browser check on dev (the user's Chrome)

**Files:** Create `docs/browser-verification-wedge-angle.md`.

- [ ] **Step 1:** Dev server on `--port 5199` from the branch; the user's Chrome over the tunnel, Claude driving claude-in-chrome. DUPLICATE `fu 1099b wedged Windsor check` (leave the original untouched; never clear the profile).
- [ ] **Step 2:** Rows: (1) clear then re-add Front right's wedge → stored square form, note shows; (2) Top view: the kerf runs square to the seat's grain on Front right and Back left; (3) type 0 → button shows, kerf visibly turns; (4) click → square, one Ctrl+Z restores 0; (5) change the select → turn cleared; (6) Plans plan view and a section show the turned kerf; (7) the cut list's bench line words. Screenshots per row.
- [ ] **Step 3:** Record PASS/FAIL per row; the look is the user's eye. Commit `fu 1099 (h): browser check`.
- [ ] **Step 4:** Report to the user; merge and deploy only on their explicit "merge and deploy".
