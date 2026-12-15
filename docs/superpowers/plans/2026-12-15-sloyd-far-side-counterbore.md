# Far-side counterbore (fu 572) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a through hole row with a mouth head can carry a second counterbore at its EXIT (the far face), with its own diameter and depth (schema 65).

**Architecture:** three flat keys on `HoleRow`; `headProblem` stays the ONE legality decider; `holePieces` becomes `[head, bore, exit]` with the exit piece's own role `'exit'`; every reader that picks pieces by role or position learns the exit. Words in `holeText.ts` (inv 19) and the panel.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber.

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-far-side-counterbore-design.md` (approved; read it whole first). Also read `CLAUDE.md`, inv 50 in `docs/invariants.md` (`grep -n '^50\. '`), and the "Per-file rules" for each file you touch in `docs/module-map.md`.

## Global Constraints

- Keys, verbatim: `exitHead?: 'counterbore'`, `exitHeadDiameter?: number`, `exitHeadDepth?: number` (inches, exact; depth measured from the EXIT face). All three or none; a row without them is byte for byte as before (snapshots, `holeRowValues`, `toEqual` on `Hole`).
- Legal only on: a row WITH an entry head (`head` present), `depth: 'through'`, `exitHeadDiameter > diameter`, numbers finite, `> 0`, `<= MAX_MAGNITUDE`. Loader DROPS a row failing it; store refuses with the sentences below.
- `CURRENT_VERSION` 64 → 65; the step adds nothing; nearest refusing rollback build `4f25cce0` (`index-CyW4HJV7.js`, schema 64).
- Copy, verbatim (approved):
  - `EXIT_NOT_THROUGH = 'Only a through hole can be counterbored on the far side.'`
  - `EXIT_NEEDS_HEAD = 'Add a counterbore or countersink at the mouth first, or drill from the other face.'`
  - `EXIT_NOT_WIDER = 'The far counterbore must be wider than the hole.'`
  - `EXIT_BLOCKS_BLIND = 'Remove the far-side counterbore before making the hole blind.'`
  - `EXIT_BLOCKS_HEADLESS = 'Remove the far-side counterbore before removing the head.'`
  - panel refusal, too-deep on a headed through row: with exit `The counterbores would meet inside the <face>.` (entry counterbore) / `The countersink and counterbore would meet inside the <face>.` (entry countersink); without exit `The counterbore would run through the <face>.` / `The countersink would run through the <face>.`
  - fault text (lower case, no stop): `the counterbores meet inside the <face>` / `the countersink and counterbore meet inside the <face>` (only when an exit exists; otherwise unchanged)
  - bench line suffix after the entry head text: `, far side <dia> counterbore × <depth> deep` (dia via `diameterText`, depth via `depthText`, as the entry's)
  - panel: checkbox `Counterbore the far side`, fields `Far diameter`, `Far depth`; preset label `Bolt and nut`
- No new `window` listener; no localStorage access outside `storage/`; layer order unchanged.
- Mutate each new test that is justified by a refusal, an order or a "cannot exceed" (CLAUDE.md working agreements).

## Review Focus

1. A row with an exit that a resize faults (heads meet, bore length ≤ 0): kept, noted, drawn with no rim in air and no crash in mesh/section/drawings (Task 2 rims test, Task 4 mesh test, Task 5 drawing test each include a meeting-heads row).
2. Mirror along the face axis (flip `from`): the exit stays at the far face of the new mouth (Task 1 test).
3. A row whose stored `point` waits on a through row AND carries an exit: `holePieces` has no point piece (Task 2 test).
4. Toggling Through off, or Head to None, on an exit row: refused with the EXIT_BLOCKS_* sentence, row unchanged (Task 1 store test, Task 6 panel test).
5. The X-ray ghost of an exit row: no full disc across the bore at the exit step (Task 5 holeVoid test).

---

### Task 1: Data, legality, loader, schema 65, store refusals

**Files:**
- Modify: `src/document/types.ts` (HoleRow, after `plug`), `src/document/holes.ts` (`HOLE_FIELDS`, `holeRowValues`, `headProblem`), `src/document/document.ts` (`CURRENT_VERSION`, version doc comment, `validateHoleRows` head block ~771-797), `src/store/store.ts` (`storedHead`, `headRefusal`, its two callers ~3352, ~3383; and `Holes.tsx:152`'s caller), `src/panels/Holes.tsx` (`cleanHead` lists the three keys)
- Test: create `src/document/holeExit.test.ts`, `src/store/store.exit.test.ts`; update every test pinning `CURRENT_VERSION` 64 (`grep -rln "version: 64\|CURRENT_VERSION" src`, as commit `cb9068db` did)

**Interfaces:**
- Produces: `HoleRow.exitHead/exitHeadDiameter/exitHeadDepth`; `hasExitHead(r: Pick<HoleRow,'exitHead'>): boolean` (holes.ts); `headProblem(r)` return type widened to `'malformed' | 'not-wider' | 'too-deep' | 'tilted' | 'exit-not-wider' | 'exit-blind' | 'exit-headless' | null`; `headRefusal(r: Omit<HoleRow,'id'>, cur?: HoleRow): string | null` (the boolean `hadHead` becomes the stored row; `hadHead` ≡ `cur?.head !== undefined`); exported constants `EXIT_NOT_THROUGH`, `EXIT_NEEDS_HEAD`, `EXIT_NOT_WIDER`, `EXIT_BLOCKS_BLIND`, `EXIT_BLOCKS_HEADLESS` (store.ts).

- [ ] **Step 1: Write failing tests** in `holeExit.test.ts`:
  - `headProblem` on a base through counterbore row `R = {…defaultCounterboredScrew-like, depth:'through', diameter: 3/16, head:'counterbore', headDiameter:3/8, headDepth:3/8}`: `+ {exitHead:'counterbore', exitHeadDiameter:7/8, exitHeadDepth:1/2}` → `null`; exit keys partly present (any one or two) → `'malformed'`; `exitHead:'countersink'` → `'malformed'`; `exitHeadDepth: 0` / `NaN` / `-1` → `'malformed'`; `exitHeadDiameter: 3/16` (equal) → `'exit-not-wider'`; `depth: 1` → `'exit-blind'`; head keys removed → `'exit-headless'`; an entry-head problem still wins (`headDiameter: 1/8` → `'not-wider'`).
  - `holeRowValues` of R is unchanged by the feature (deep-equal a literal array captured before the change); `sameHoleRow(R+exit, R+exit with depth 5/8)` false; `sameHoleRow(R, R+exit)` false.
  - `mirrorHoleRow(R+exit, 'thickness')` (R's face) flips `from` and keeps all three exit keys unchanged.
  - Loader: `migrateDocument` on a v65 doc with an R+exit row keeps it exactly; each illegal variant above drops the ROW (part kept); a v64 doc loads unchanged; a v66 doc is refused (as the existing future-version test does).
  - `store.exit.test.ts`: `updateHoleRow` on a stored R+exit: `{depth: 1}` → `EXIT_BLOCKS_BLIND`, `{head: undefined, headDiameter: undefined, headDepth: undefined}` → `EXIT_BLOCKS_HEADLESS`; on a stored blind headed row adding exit keys → `EXIT_NOT_THROUGH`; on a headless through row adding exit keys → `EXIT_NEEDS_HEAD`; narrow `exitHeadDiameter` → `EXIT_NOT_WIDER`; each leaves the doc unchanged. Changing `head` to `'countersink'` (with `headAngle: 82`, no `headDepth`, no `plug`) keeps the exit. `addHoleRows` with R+exit stores it; with an explicit `exitHead: undefined` key it stores no exit keys (`storedHead`).
- [ ] **Step 2:** `npx vitest run src/document/holeExit.test.ts src/store/store.exit.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `headProblem`: keep every existing return in order; the existing `r.head === undefined` early-return must now also return `'exit-headless'` when the exit keys are well-formed (else `'malformed'`); after the existing entry checks (before `tilted` or after — `tilted` cannot coexist with a head anyway), check exit: malformed → `'malformed'`, `depth !== 'through'` → `'exit-blind'`, not wider → `'exit-not-wider'`. `headRefusal`: `'exit-blind'` → `cur?.exitHead !== undefined && cur.depth === 'through' ? EXIT_BLOCKS_BLIND : EXIT_NOT_THROUGH`; `'exit-headless'` → `cur?.exitHead !== undefined && cur.head !== undefined ? EXIT_BLOCKS_HEADLESS : EXIT_NEEDS_HEAD`; `'exit-not-wider'` → `EXIT_NOT_WIDER`. `storedHead` and `cleanHead` list the three keys. Loader: carry the three keys into `heads` like the four, so `headProblem` judges them. `HOLE_FIELDS` + `holeRowValues`' key list gain the three. Version comment for v65 with this harm argument: a v64 build's `validateHoleRows` rebuilds rows key by key, drops the exit keys silently, drills a plain exit and autosaves it.
- [ ] **Step 4:** run the two files, then `npx vitest run src/document src/store` → PASS (fix version-pinning tests).
- [ ] **Step 5:** mutate: drop the `exit-blind` check → the blind tests fail; swap the EXIT_BLOCKS_* / EXIT_NOT_THROUGH branch → the stored-row tests fail. Restore. Commit `fu 572: exit-head keys, legality, schema 65, store refusals`.

### Task 2: Geometry — the exit piece

**Files:** Modify `src/document/holes.ts` (`Hole`, `holeInstances`, `piecesOf`, `pieceRole`, `frozen`, `holeRims`, `holeEnvelope` doc). Test: `src/document/holeExit.geometry.test.ts`.

**Interfaces:**
- Consumes: Task 1 keys.
- Produces: `Hole.exit?: { radius: number; reach: number }` (set only for an exit row); `pieceRole(p): 'head' | 'bore' | 'point' | 'exit'`; `Hole.role?: 'head' | 'point' | 'exit'`; `holePieces(h)` → `[head, bore, exit]` for an exit row (exit LAST so `holeEnvelope(h)[0]` stays the entry head). Exit piece: `axis` = h.axis, `dir` = −h.dir, `centre` on the far face (h.centre moved `h.dir * h.depth` along the axis), `radius` = R₂, `depth = reach = exitHeadDepth`, `through: false`, `role: 'exit'`, `bit` = the reversed bit. Bore piece: from the entry step, `depth = reach = h.depth − headReach − exitReach` (may be ≤ 0 on a faulted row: "air", as today), `through: true` kept (it draws no floor; the exit piece owns the far face).

- [ ] **Step 1: failing tests:** on a 1½"-thick part, R+exit (7/8 × 3/8 entry, 7/8 × 1/2 exit, 11/32 bore): `holeInstances(...)[0].exit` deep-equals `{radius: 7/16, reach: 1/2}`; a headless row's Hole has no `exit` key (`'exit' in h` false); `holePieces` roles `['head','bore','exit']`; bore depth `1.5 − 3/8 − 1/2`; exit centre on the far face, `dir` reversed; frozen pieces memoised (same array twice); `holeRims` includes a ring of radius 7/16 on the far face plane and a ring of radius 11/64 at `1.5 − 1/2` from the mouth; a through row with a waiting `point: true` and an exit has no `'point'` piece. **fu 577 (1):** for a faulted row (entry 3/8 + exit 1/2 on 3/4" stock, and a through head with `headDepth` 1" on 3/4" stock, no exit) every rim point lies within `[0, T]` on the face axis.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: implement** per Interfaces. `holeRims`' headed branch adds, for an exit piece, its mouth ring and its far (step) ring, and the bore's far ring when `bored`; clamp each head piece's far ring to the hole's depth (fu 577 (1)). `frozen` also checks `h.exit`.
- [ ] **Step 4:** run → PASS; `npx vitest run src/document/holes` and the headed snapshot tests → PASS.
- [ ] **Step 5:** commit `fu 572: the exit piece (holePieces, holeRims; fu 577 (1))`.

### Task 3: Faults and words

**Files:** Modify `src/document/holeFaults.ts` (`tooDeep` ~730), `src/document/holeText.ts` (`holeFaultText`, `holeHeadText`), `src/panels/Holes.tsx` (`refusal`, too-deep case). Test: `src/document/holeExit.faults.test.ts`, extend `src/panels/Holes.test.tsx` or a new `src/panels/Holes.exit.test.tsx`.

**Interfaces:** Consumes Task 2's `Hole.exit`. Produces `headsRunText(r: Omit<HoleRow,'id'>): string` in `holeText.ts` — the panel's too-deep refusal sentence for a headed through row (the four Global Constraints sentences; the panel calls it so the words keep one home).

- [ ] **Step 1: failing tests:** on 1½" stock R+exit: no faults. On 3/4" stock: `too-deep` (touching: 3/8 + 3/8 counts); `holeFaultText` → `the counterbores meet inside the thickness`; with a countersink entry → `the countersink and counterbore meet inside the thickness`; a headed through row without exit keeps `the counterbore runs through the thickness`. `meets-hole` between an exit row and a second row near the far face only (overlapping only the exit piece's radius) is reported; `breaks-out` when the exit radius alone passes an edge. Bench line: `holeSizeText(R+exit, imperial)` ends `…, 7/8" counterbore × 3/8" deep, far side 7/8" counterbore × 1/2" deep` (with the existing mm asides `diameterText` gives; assert the full string); plugged: `…deep, plugged, far side …`. `headsRunText` returns the four sentences.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: implement.** `tooDeep`: `h.head && h.through` → `headReach + (h.exit?.reach ?? 0) > board[h.axis] − HOLE_EPS`. Panel `refusal`'s too-deep: `f.point` first as now; else `r.head && r.depth === 'through' ? headsRunText(r) : 'Deeper than the <face> — use Through.'`.
- [ ] **Step 4:** run → PASS. Mutate the `>` → `>=`-equivalent touching rule: the 3/8+3/8 test must fail. Commit `fu 572: heads-meet fault, words, bench line`.

### Task 4: Mesh and section

**Files:** Modify `src/viewport/grainTiling.ts` (`cuttingPieces` ~1021, the face-opening code ~731-760, the headed wall path ~1593-1625), check `src/document/section.ts` (`boredPieces`, line 220). Test: extend `curvesWatertight.test.ts` (find with `grep -rln curvesWatertight src`) and the section tests (`grep -rln "counterbore" src/document/section*.test.ts`).

- [ ] **Step 1: failing tests:** the mesh of a 1½" part with an R+exit row is watertight; the exit face's opening is a ring of radius 7/16; with a countersink entry too; a faulted (3/4") exit row builds without throwing (watertightness not required there, as today's faulted through head). Section through the axis of an R+exit row shows both steps (the cut outline has the 7/16 width near both faces).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: implement** the headed wall path with the exit as the entry's mirror: the exit's wall, its step annulus facing back toward the exit mouth, the bore's wall between the steps (no bore wall when `bore.depth ≤ HOLE_EPS`). The far face opens on the exit piece.
- [ ] **Step 4:** run → PASS; `npx vitest run src/viewport src/document/section` → PASS. Commit `fu 572: mesh and section of the exit counterbore`.

### Task 5: X-ray void, drawings, part diagram, snaps

**Files:** Modify `src/document/holeFaults.ts` (`holeVoid` ~397-437), `src/document/holeDrawing.ts` (`headedLines` ~347-380: mouth = `i === 0` becomes "piece role head, or role exit"), `src/document/diagram.ts` (~597 `headR` on the exit view; `DiagramHoleSide.head` → add `exit?: { h: Span; v: Span; mouth: 'hmin'|'hmax'|'vmin'|'vmax' }`, ~704-725), `src/panels/PartDiagram.tsx` (~521, draws `exit` as it draws `head` with `cone: false`), `src/document/snapPoints.ts` (~345, exit floor centre). Sweep `hulls.ts`, `mortises.ts`, `miterSlotFaults.ts`, `miterKeyFaults.ts`: they read `holeEnvelope` (all pieces) — confirm no index/role assumption; no change expected. Tests: the matching `*.test.ts` files, or `src/document/holeExit.draw.test.ts`.

- [ ] **Step 1: failing tests:** `holeVoid(R+exit hole)`: three walls groups (head, bore, exit); the exit mouth cap a full disc of 7/16 on the far face, the exit step an ANNULUS (outer 7/16, inner 11/64); no cap `{outer: boreFar}` with no inner. `headedLines` of R+exit: under `visibleOnly` both mouth rims (entry 7/16 and exit 7/16) are kept and neither is `into`-tagged; the exit step ring is `into`-tagged along the axis INTO the exit head. `drawView`/diagram: the exit face's view has the hole with `headR: 7/16`; the side view's `holeSides[0].exit` spans the far 1/2" axially and ±7/16 across, `mouth` on the far side. Snap points include the exit floor centre (on the axis, 1/2" in from the far face). A faulted meeting row draws no line outside the part's box.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: implement** per Files.
- [ ] **Step 4:** run → PASS; `npx vitest run src/document src/panels/PartDiagram` → PASS. Commit `fu 572: exit counterbore in the X-ray void, drawings, diagram and snaps`.

### Task 6: Panel and preset

**Files:** Modify `src/document/holes.ts` (`defaultBoltAndNut`, `exitDefault`), `src/panels/Holes.tsx` (checkbox + fields after `Plugged` / Angle; preset after Counterbored screw; `screwDetail` sibling). Test: `src/panels/Holes.exit.test.tsx`, `src/document/holeExit.test.ts` (defaults).

**Interfaces:**
- `defaultBoltAndNut(b: Board, metric: boolean): Omit<HoleRow,'id'>` — `defaultHole(b)`'s place, `depth: 'through'`; imperial `diameter 11/32, head 'counterbore', headDiameter 7/8, headDepth 3/8, exitHead 'counterbore', exitHeadDiameter 7/8, exitHeadDepth 1/2`; metric `mm(9)`, `mm(24)`×`mm(10)`, `mm(24)`×`mm(12)`; no `plug`. Withheld by the panel's existing `fits` (faults on stock ≤ 7/8").
- `exitDefault(r: Omit<HoleRow,'id'>, faceDim: number, metric: boolean): { exitHeadDiameter: number; exitHeadDepth: number } | null` — diameter `r.headDiameter`; depth `r.headDepth` for a counterbore entry, else `3/8` (metric `mm(10)`); if `headReach(r) + depth >= faceDim`, depth = `(faceDim − headReach(r)) / 2` floored to 1/16" (metric to `mm(1)`); null when that is ≤ 0, or when the row is not a headed through row.
- Preset detail (my wording within the approved label; siblings' form): imperial `5/16" bolt, 7/8" counterbores both sides`; metric `M8 bolt, 24 mm counterbores both sides` (format the 24 via `holeLengthText` as `screwDetail` does).

- [ ] **Step 1: failing tests:** `exitDefault` on R in 1½" → `{7/8, 3/8}`; R in 3/4" → depth `3/16` ((0.75−0.375)/2 = 0.1875, already on the 1/16 grid); a countersink entry (3/16 bore, 3/8 at 82°, reach ≈ 0.108) in 3/4" → `{3/8, 3/8}` (0.108 + 0.375 < 0.75); a row whose head reaches within 1/16" of the far face → null; a blind row → null. Panel: checkbox `Counterbore the far side` shown on a headed through row, hidden on blind/headless/`exitDefault` null; ticking stores `exitDefault`'s values; `Far diameter`/`Far depth` fields edit them; unticking removes all three keys; unchecking Through on the exit row shows `EXIT_BLOCKS_BLIND` and leaves the row; Head → None shows `EXIT_BLOCKS_HEADLESS`. Preset `Bolt and nut` listed on 1½" stock, absent on 3/4" stock; it adds a row equal to `defaultBoltAndNut`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS; `npx vitest run src/panels` → PASS.
- [ ] **Step 5:** mutate the `>=` in `exitDefault` to `>` → the 3/4" test fails. Commit `fu 572: far-side checkbox, fields and the Bolt and nut preset`.

### Task 7: Records

**Files:** `docs/invariants.md` (inv 50: a paragraph on the exit head, in FULL), `docs/invariants-condensed.md` (inv 50 condensed), `CLAUDE.md` (inv 50 line only if its one line changes; schema 65 in Versioning's `CURRENT_VERSION`), `docs/module-map.md` (holes.ts, holeFaults.ts, holeText.ts, diagram.ts, holeDrawing.ts, grainTiling.ts, Holes.tsx entries; new test files), `docs/versioning.md` (64→65 row with the harm argument), `docs/follow-ups.md` (572 Status: BUILT on `exit-head-572`; fu 577 Status: (1) closed by this round; new entries numbered from 1086: exit countersink, exit plug, exit on tilted rows (with 569), AI authoring (with 571), automatic nut/washer counts — each "open (record-only)" or "feature", and the Owed index bullet), `docs/browser-verification-far-side-counterbore.md` (the live check script: preset on 1½" stock, mesh both faces, X-ray, Plans side view, bench line, refusals).

- [ ] **Step 1:** write them. **Step 2:** `npm run build` → success; full suite in a detached worktree (memory: run-full-suite-in-a-worktree) → green. **Step 3:** commit `fu 572: records`.
