# Pins through round tenons (fu 1099 (d)) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One pin through a seated round tenon (straight or reamed) in an untilted socket, stored on both halves, drawn, worded,
recognised and authored, at SCHEMA 74.

**Architecture:** Copy the rect-tenon drawbore pins (merge `d9d585d1`, spec `2026-12-13-sloyd-drawbore-pins-design.md`): each
half stores its keys and owns a pin decider and derived bores; `pinHoles` gathers them; a world recogniser beside `seatedIn`;
a closure plan beside `drawborePlan`; a Pin block beside the wedge fields. Use `git show d9d585d1`, `ecf8563e` (tenon wedge keys)
and `eecf5dd6` (hole-row `taper`) as checklists of every place a new tenon or hole-row key must reach.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-round-pins-design.md` (R1–R11, Q1–Q6).

## Global Constraints

- SCHEMA 74 (`CURRENT_VERSION`), a step in `docs/versioning.md`; a malformed pin group drops its ENTRY; all keys or none.
- Keys: `RoundTenon.pinDiameter?: number; pinAt?: number; pinAcross?: 'width' | 'thickness'`;
  `HoleRow.pinDiameter?: number; pinAt?: number; pinAcross?: Dimension; pinFrom?: CutFrom`.
- No pin rule in `tenonFaults`, `holeFaults` or `seatedIn` (new prohibition, R11). `holeFaults` ignores the pin keys.
- Pin bores ride `partGeometry().holes` only, through `pinHoles` (inv 50); rows `pin:<id>`.
- Words verbatim: tenon `…, bored for a <d> pin <a> from the shoulder`; socket `…, bored across for a <d> pin <a> in from the face`;
  joint `pinned`, `drawbored <draw>`, `pins don't line up`, `pinned on one side only`.
- Drawbored only on a STRAIGHT tenon with `0 < draw ≤ 1/8"` (`DRAW_MAX`); `pinned` at |draw| ≤ 1e-9; reamed never drawbored.
- Rect-tenon and mortise pin behaviour unchanged (their suites stay green untouched).
- `DESIGN_SCHEMA` untouched.

## Review Focus

1. A Shape/definition leg used four times, turned 0/90/180/270°, in four sockets: one action pins all four from the same leg side (Q1). Test in Task 7.
2. A through socket the tenon enters from the far face: the panel's `In from the face` and the stored `pinAt` convert (Q3). Test in Task 7.
3. A later edit that moves the tenon off its socket: the pins stay stored, the joint reads nothing (not seated), the lines still name each half. Test in Task 6.
4. Mirror and turn of the socket part and of the tenon part keep a `pinned` joint `pinned`. Test in Task 8.
5. A pin on a wedged tenon near the kerf, and on a mitered tip near the miter (Q5): `leaves-tenon`. Test in Task 2.

---

### Task 1: keys, field tables, loader, schema 74

**Files:** Modify `src/document/types.ts`, `roundTenons.ts` (`TENON_FIELDS`), `holes.ts` (`HOLE_FIELDS`, `holeRowValues`'s
optional-key list), `document.ts` (`CURRENT_VERSION` 74, the tenon and hole-row loaders), `docs/versioning.md`. Test:
`src/document/roundPins.load.test.ts`.

**Interfaces:** Produces the keys above; `hasRoundPin(t): boolean`, `hasSocketPin(r): boolean`.

- [ ] Failing tests: a 74 file with both groups loads them verbatim; a 73 build's `CURRENT_VERSION` refuses a 74 file (the gate,
  as the 73 bump's test); partial groups, `pinDiameter ≤ 0`, non-finite `pinAt`, tenon `pinAcross: 'length'`, row `pinAcross`
  equal to its `face`, `pinFrom: 'x'` each drop the ENTRY; `sameTenon`/`sameHoleRow`/`holeRowValues` differ on a pin key;
  `copyTenon`/`copyHoleRow` carry them; `geometryKey` differs.
- [ ] Run (red), implement, run (green); `npx vitest run src/document/roundPins.load.test.ts src/document/*load*` green.
- [ ] Commit.

### Task 2: the tenon half — `roundPinFaults`, `roundPinHole`

**Files:** Modify `src/document/roundTenons.ts`. Test: `src/document/roundPins.tenon.test.ts`.

**Interfaces:** Produces `type RoundPinFault = 'leaves-tenon' | 'too-wide'`; `roundPinFaults(b: Board, t: RoundTenon): RoundPinFault[]`;
`roundPinHole(b: Pick<Board, Dimension | 'angleCuts'>, t: RoundTenon): Hole | null` (row `pin:<t.id>`, index 0, axis `t.pinAcross`,
centre on the tenon's surface at `pinAt` from the shoulder, depth = the tenon's diameter there, `through`, plus a marker
`roundMouths: true` on `Hole` for Task 4).

- [ ] Failing tests (a 20 × 2 × 2 leg, 1" tenon 3" long at max, shoulder 17): pin 1/4 at 1 → centre x 18, depth 1, clean;
  `pinAt` 0.125 and 2.875 → `leaves-tenon`; wedged (`wedgeDepth` 2) `pinAt` 0.9 → `leaves-tenon` (0.9 + 0.125 ≥ 1); the 45°
  mitered tip (diagramKerf's `steep`) with `pinAt` 2.4 → `leaves-tenon` at the bore's mouth points, 1.5 clean; taper 6°: depth =
  diameter at `pinAt`, `pinDiameter` ≥ the diameter at `pinAt + r` → `too-wide`; `tenonFaults` unchanged by any pin.
- [ ] Red, implement (the rect `tenonPinFaults` mitered-end corner test is the precedent), green; commit.

### Task 3: the socket half — `socketPinFaults`, `socketPinHole`

**Files:** Create `src/document/socketPins.ts`. Test: `src/document/socketPins.test.ts`.

**Interfaces:** Produces `type SocketPinFault = 'not-plain' | 'tilted' | 'bad-axis' | 'leaves-socket' | 'too-wide' | 'meets'`;
`socketPinFaults(b: Board, r: HoleRow): SocketPinFault[]`; `socketPinHole(b: Pick<Board, Dimension>, r: HoleRow): Hole | null`
(row `pin:<r.id>`, axis `pinAcross`, mouth on the `pinFrom` face, through the part, crossing the socket axis `pinAt` from the
row's own mouth along its bit).

- [ ] Failing tests (a 20 × 1-1/2 × 1-1/2 leg, a 3/4" blind socket 1-1/16" deep in its width-min face at length 10): pin 1/4 at
  1/2 along thickness from min → centre (10, 0.5, 0), through 1.5, clean; count 2, a head, `open`, a cam row → `not-plain`; tilt
  keys → `tilted`; `pinAcross: 'width'` → `bad-axis`; `pinAt` 0.1 / 1.0 → `leaves-socket`; a reamed row: `too-wide` read at
  `pinAt + r` through `radiusAlong`; a second socket's pin crossing it, a hole row, a mortise → `meets`; `holeFaults` of the row
  unchanged by its pin keys.
- [ ] Red, implement, green; commit.

### Task 4: gathered and drawn

**Files:** Modify `src/document/drawbore.ts` (`pinHoles`), `src/document/holes.ts` (`Hole.roundMouths?: true`), the
`partGeometry().holes` readers listed by `grep -rn "partGeometry(.*).holes\|\.holes\b" src/viewport src/document/bodies.ts src/document/snapPoints.ts src/document/sectionCaps*`
(mesh wall clipped to the stock as a non-`holeInStock` hole is; no rim edge line and no rim snap points on a `roundMouths` hole),
`src/document/diagram.ts` (the fu 1105 gate also checks tenon and row pin keys). Test: `src/document/roundPins.drawn.test.ts`.

- [ ] Failing tests: `pinHoles` order tenons-rect, round tenons, mortises, socket rows; only clean pins on built tenons; the
  round-tenon pin's edges carry no rim ring, its snap points no rim points; the socket pin draws as any bore; the diagram opens
  the socket pin's entry view (fu 1105) and draws the tenon pin's circle on the `pinAcross` view.
- [ ] Red, implement, green; commit. (Viewport look: browser, Task 10.)

### Task 5: the recogniser

**Files:** Modify `src/document/tenonJoints.ts`. Test: `src/document/roundPins.joint.test.ts`.

**Interfaces:** Produces `type RoundPin = { state: 'pinned' } | { state: 'drawbored'; draw: number } | { state: 'misaligned' } | { state: 'half' }`;
`roundPin(a: Board, t: RoundTenon, b: Board, row: HoleRow): RoundPin | null` (null: not seated, or neither half pinned).

- [ ] Failing tests on a seated rung-in-leg pair (world placed so the rung's axis is the socket's): aligned → `pinned`; tenon pin
  1/16 toward the shoulder → `drawbored` 1/16; 3/16 → `misaligned`; −1/16 → `misaligned`; diameters differ → `misaligned`;
  directions crossed (tenon `pinAcross` swapped) → `misaligned`; one side → `half`; reamed pair with draw 1/16 → `misaligned`,
  aligned → `pinned`; a faulted half → `misaligned`; unseated → null.
- [ ] Red, implement, green; commit.

### Task 6: words

**Files:** Modify `src/document/tenonText.ts` (`tenonLine`), `src/document/holeText.ts` (`holeLine`), the joint line's homes
(`featureKeys.ts` / the cut list's joint line and the Plans key, as `drawboreText` is reached in `rectTenonText.ts`). Test:
`src/document/roundPins.text.test.ts`.

**Interfaces:** Produces `roundPinText(p: RoundPin, units: Units): string` and the two line clauses (Global Constraints, verbatim).

- [ ] Failing tests: each verbatim string; a faulted half's line names its fault words (`roundPinFaultText`,
  `socketPinFaultText`); Review Focus 3 (tenon moved off: both lines still name the pin; no joint words).
- [ ] Red, implement, green; commit.

### Task 7: the plan and the store action

**Files:** Create `src/document/roundPinPlan.ts`; modify `src/store/store.ts`. Tests: `src/document/roundPinPlan.test.ts`,
`src/store/store.roundPins.test.ts`.

**Interfaces:** Produces `type RoundPinSpec = { diameter: number; at: number; draw: number; across: Dimension; from: CutFrom }`
(`at` from the face the tenon ENTERS; `across`/`from` in the target socket part's words);
`roundPinPlan(doc: SloydDocument, tenonPartId: string, tenonId: string, spec: RoundPinSpec | null): SloydDocument | string | null`;
`roundPinSides(doc, tenonPartId, tenonId): { across: Dimension; from: CutFrom; length: number }[]` (shortest bore first, ties
dimension order then min, max); `defaultRoundPin(doc, tenonPartId, tenonId, units): RoundPinSpec | null` (1/4", 3/16" under a
5/8" tenon, ≤ a third of the diameter; `at` half the engaged length ≤ 1/2"; the first clean side; draw 0); store
`setRoundPin(tenonPartId, tenonId, spec | null): string | null` (one `mapWorld` edit, one undo entry).

- [ ] Failing tests: one joint pinned and cleared; the closure (`drawborePlan`'s rule) over a Shape leg placed four times at
  0/90/180/270° in a seat's four upright sockets: every socket gets the side facing the same way in the leg's frame (Review
  Focus 1); a tilted socket, a leaning part, an added fault on any member → refused with the part's name and no edit; a draw on a
  reamed joint → refused; Review Focus 2 (through socket entered from the far face: stored `pinAt` = bore length − `at`); undo
  restores in one step.
- [ ] Red, implement, green; commit.

### Task 8: carry

**Files:** The mirror, turn/reorient (`axisFrame`), hole rebase, `stretchPlan`, Refine carry (`keptFrame`), Fit the stretcher
again and the socket re-bores (`legSockets.ts`) — every site the `eecf5dd6` / `ecf8563e` diffs touched for `taper` / `wedge*`.
Test: `src/document/roundPins.carry.test.ts`.

- [ ] Failing tests: mirror and turn of each half keep a `pinned` joint `pinned` (Review Focus 4); a stretch past the joint keeps
  it; Fit the stretcher again keeps the row's pin keys; Refine keeps the tenon's.
- [ ] Red, implement, green; commit.

### Task 9: the Pin block

**Files:** Modify `src/panels/RoundTenons.tsx` (beside the wedge fields; the rect `DrawborePin` block is the pattern). Test:
`src/panels/RoundTenons.pin.test.tsx`.

- [ ] Failing tests: shown only on a seated tenon; `Pin` None → defaults written; `In from the face`, `Draw` (absent on a reamed
  tenon), `Bored from` (sides in `roundPinSides` order, the socket part's words); a refusal shows on the section's alert; the
  joint words shown.
- [ ] Red, implement, green; commit.

### Task 10: records, build, review, browser

- [ ] Invariants (R11) in full, condensed and the CLAUDE.md line; `docs/module-map.md` (new files, per-file rules);
  `docs/follow-ups.md` (1099 (d) status; new follow-ups: tilted sockets and oblique pins, pairs/stopped/stagger, peg wood, AI pins);
  test-only fixtures listed.
- [ ] `npm run build` clean; full suite in a detached worktree; whole-branch review (opus); browser on dev
  (`docs/browser-verification-round-pins.md`: a pinned rung, a drawbored one, a reamed one, the four-leg Shape, the diagram, X-ray).
