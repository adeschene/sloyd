# Lipped and overlay drawer fronts (fu 516) Implementation Plan

Status: EXECUTED subagent-driven 2026-10-31/11-01 (Tasks 1–12, every task reviewed, final review clean after one fix wave); merged `b3a555fb` and DEPLOYED 2026-11-01. Build rulings: the spec's *Amended (build)* block (approved).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dovetail the corners can make a LIPPED half-blind corner:
- the pin part (a drawer front) runs exactly `lip` past the sides, with a rabbet `lip` wide and `tP − lap` deep at each
  jointed end;
- in chunk 2 it also does this on its top (and optionally bottom) edge.

It is stored as `Dovetail.lip` and `Dovetail.lipEdges` (schema 34). Overlay fronts are pinned as already expressible.

**Architecture:**
- **A lipped corner is a half-blind corner plus two fields.**
  - `lip` sits on both entries.
  - `lipEdges` sits on the pins entry only (chunk 2).
  - The rabbet depth is `thickness − lap`, derived and never stored.
- **Geometry stays on the view-curve route** (inv 48). The pins' sockets shift `lip` in from the end. The end rabbet, and in
  chunk 2 the J rabbets, are extra square-span view curves built from the entry. Task 1 proves this before anything else.
- **`cornerPlan.ts` gains optional `JointKind` members and one `EndOp` field.** Box joints implement none of them:
  - `outset`: the pins end runs out past T's outside face;
  - `storedLip`: re-plan candidate finding;
  - `storedJLips` and `jLips` (chunk 2): the heights test and the J move;
  - `EndOp.lip`: the corner region is `depth + lip`.
- **`dovetailCornerStyle` stays the ONE corner answer.** It gains `lip` and `lipEdges`, and every hook reads it.

**Tech Stack:** TypeScript, React, Zustand, Vitest (`npx vitest run <file>`), `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-10-31-sloyd-lipped-fronts-design.md` (APPROVED 2026-10-31). Read it first. It wins over
this plan, and any difference is reported.
- Background: the half-blind spec `2026-10-27-sloyd-half-blind-dovetails-design.md` (§3, §4, *Amended (build)* HB-SD1–4,
  HB-R1–10) and its plan `docs/superpowers/plans/2026-10-27-sloyd-half-blind-dovetails.md`, which this one mirrors.
- Inv 62 in `docs/invariants.md`.
- Work on branch `lipped` (from `master`). Merge locally with `--no-ff` (no PRs).
- **Chunk 1 = Tasks 1–7; chunk 2 = Tasks 8–10. One deploy, after chunk 2** (spec §8).

## Global Constraints

- **Schema 34.** `CURRENT_VERSION = 34` (`document.ts:278`). No upgrade step.
  - Every through, half-blind and dovetail-free document is byte for byte as before.
  - **Never write a `lip` or `lipEdges` key on an entry that is not lipped: not `0`, not `undefined`.**
  - Every existing test passes UNCHANGED, except the version-number assertions and `dovetails.test.ts`' exact
    DOVETAIL_FIELDS list (HB-R2's precedent). List each edited test in the task report.
- **`Dovetail` gains, after `lap`:**
  - `lip?: number`: inches, > 0, on BOTH entries of a lipped corner (the same value), and only alongside `lap`.
  - `lipEdges?: 'min' | 'max' | 'both'` (chunk 2): on the PINS entry only, part-local on J (`jointLineOf(dim)`). Absent means
    ends only.
  - Both join `DOVETAIL_FIELDS`. `dovetailValues` writes each ONLY when present, after `lap`: `|lip=<v>`, then
    `|lipEdges=<v>`.
- **Mirrors (flag flips, inv 44):**
  - `lip` flips under nothing.
  - `lipEdges` swaps `min` ↔ `max` under a mirror along J. `both` stays.
  - `mirrorOne` along J now returns a new object only when `lipEdges` is `min` or `max`, else the SAME object.
- **Geometry, a lipped pins entry on part `b`** (`L = lip`, `T = b.thickness`, `E` the end face's run coordinate, `σ = +1`
  at a max end and `−1` at a min end):
  - The shoulder plane is at `E − σL`.
  - Sockets: the run span from `E − σ(L + depth)` (square stop) to `E − σL` (square stop too). The outline is half-blind's.
  - End rabbet: run `[E − σL, E]`, thickness from the inside face to the lap plane, all of J, no stops.
  - **Faults:** `depth` is judged on `depth + L`. The order is `count`, `slope`, `lap`, `lip`, `depth`, `narrow`. `lip`
    exists from Task 8 on. Until then `DovetailFault` gains `'lip'`, and nothing produces it.
  - **Zone** (`dovetailZone`): `depth + L` back from the end. Chunk 2 adds J strips (Task 8).
- **Auto lip:** `autoLip(units)` = `0.25` (imperial) or `6 / 25.4` (metric). A typed lip is stored exactly. Auto lap on a
  lipped corner is `autoLap` unchanged.
- **Options:** `DovetailOptions` gains `joint: … | 'lipped'`, `lip?: number | null` and (Task 9)
  `lipEdges?: 'ends-top' | 'all' | 'ends'` (default `'ends-top'`).
  - **`keep`:** a re-plan keeps the PINS entry's kind. A `lip` (with `lap`) means lipped, with its `lip`, `lap` and
    `lipEdges` kept unless typed. A new corner is through.
  - **The lip:** typed if not null; else a re-plan whose pins end is unchanged keeps the stored pins `lip`; else `autoLip`.
- **Copy** (home `dovetailText.ts`; lengths through `formatLength`; copy review owed; every through and half-blind string
  byte for byte unchanged):
  - Panel: Joint option `Lipped` (after `Half-blind`). Field `Lip`, placeholder `Auto`. Select `Lip edges` with options
    `Ends and top` / `All round` / `Ends only`.
  - Lip parse error (field, and the planner for a typed lip ≤ 1e-9 or NaN): `A lip must be a length more than 0.`
  - Refusal, corners disagree: `<P>'s lipped corners must share one lip and lap; select both its corners.`
  - Refusal, Swap: `<P> has the lip, and Swap would put it on the tails; choose Half-blind first.`
  - Refusal, top not vertical (chunk 2): `<P> must stand up for a lip on its top; choose All round or Ends only.`
  - Refusal, mixing (chunk 2): `<P> has a lip on its edges, so its other dovetailed end must be lipped too.`
  - Fault reason `lip` (chunk 2): `the lips don't fit the part`.
  - Cut list, pins: `Lipped half-blind dovetails — <head as half-blind>; this part has the pins, their narrow ends behind a <lap> lap on its thickness <outside> face; a <lip> lip past the joint, rabbeted <T − lap> deep on its thickness <inside> face at this end<edges>.`
    - `<edges>` is `''` (ends only), ` and along its <J> <min|max> edge`, or ` and along both <J> edges`.
  - Cut list, tails: half-blind's tails line with the head `Lipped half-blind dovetails`.
  - Success, one shared layout: `Dovetailed <n> <corner|corners>, lipped half-blind: <N> <tail|tails>, 1:<s>, <lap> lap, <lip> lip <where>.`
  - Success, per corner: `<A> and <B>: <N> <tail|tails>, 1:<s>, lipped half-blind, <lap> lap, <lip> lip <where>.`
  - `<where>` is judged in WORLD terms (+Y is top): `on the ends` / `on the ends and top` / `on the ends and bottom` /
    `all round`. Before chunk 2 it is always `on the ends`.
  - Plans callout head (`featureKeys.ts`): `Lipped half-blind dovetails, <N> <tail|tails>, 1:<s>, <lap> lap, <lip> lip`.
- Every refusal is decided before any mutation. One undo entry per action. Refused while exploded (inv 47) or gesturing.
- **Dev server:** no `localStorage.clear()`; test projects stay. No paid runs are needed.
- **A `claude` process started Oct 29 (pid 1741350) has its cwd in this repo.** Before each commit, check that `git status`
  shows only this task's files.

## Review Focus

1. **Re-running a lipped drawer with only a new slope** (`As they are`, Lip and Lap blank) keeps every corner lipped with
   its lip, lap and edges. No part's size or position moves by more than 1e-9 (Task 3; Task 9 for the edges).
2. **Converting a lipped drawer to `Half-blind`** brings the front's ends (and in chunk 2 its top) back exactly onto the
   sides' faces, with no `lip` or `lipEdges` key left. Converting back to `Lipped` restores the same sizes (Tasks 3, 9).
3. **A metric project:** an 18 mm front gets a 6 mm Auto lip and a 6 mm Auto lap. The lines print mm (Tasks 3, 6).
4. **A drawer bottom groove running through the front** survives the front's growth and shrink. It still runs out at both
   ends and stays where it was in the world (Task 3).
5. **Undo after a lipped run** restores every part's `position`, sizes and dovetails exactly; **Redo** re-applies it (Task 4).

---

### Task 1: The proof — lipped pins geometry (spec §3.2, the risk first)

**Files:**
- Modify:
  - `src/document/types.ts`: `Dovetail.lip?`.
  - `src/document/dovetailModel.ts`: `DOVETAIL_FIELDS.lip`; `dovetailValues` omits an absent `lip`.
  - `src/document/dovetails.ts`: `DovetailFault` gains `'lip'`; `dovetailFaults`' `depth`; `dovetailViewCurves`;
    `dovetailCorners`; `dovetailZone`.
  - `src/document/dovetailFixtures.ts`: `lippedCorner`.
- Test: `src/document/dovetailGeometry.test.ts` (new `describe('lipped …')`), `src/document/dovetails.test.ts`.

**Interfaces:**
- Produces:
  - `dovetailViewCurves(b, d)`, pins with a `lip`: the sockets as Global Constraints, and one more curve, id
    `dovetail/<id>/rabbet`, with `through: J`, span `{ lo: 0, hi: b[J], stopLo: false, stopHi: false, square: true }` and
    outline `[run E−σL … E] × [inside face … lap plane]` in `uvDims(J)`.
  - `dovetailCorners(b, d)`, pins with a `lip`: the socket corners at run `E − σL` and the baseline `E − σ(L + depth)`, both
    on the lap plane. It also returns, at `J = 0` and `J = b[J]`, the rabbet's three drawn corners:
    - `(E, lap plane)`;
    - `(E − σL, inside face)`;
    - `(E − σL, lap plane)`.
    It never returns the air corner `(E, inside face)`.
  - `dovetailZone(b, d)`: the run span `depth + (d.lip ?? 0)` back.
  - `lippedCorner(tail, tailDim, pin, pinDim, N, s, p, lap, lip): HalfBlindCorner & { rabbet: WorldBox; lipBox: WorldBox }`
    in `dovetailFixtures.ts`.
    - It takes `halfBlindCorner`'s parts and grows the PIN part by `lip` at its corner end in world terms (a world-min end
      moves the min corner). It adds `lip` to both entries.
    - It asserts, off the INPUTS: the pin part's end face lies exactly `lip` past the tail part's outside face, and its far
      end has not moved.
    - `rabbet` is `[end − L, end]` × inside face to lap plane × all of J, in world terms.
    - `lipBox` is `[end − L, end]` × outside face to lap plane × all of J.

- [ ] **Step 1: Failing tests:**
  - **Partition and the rabbet:**
    - Cases: `(H, N, s) ∈ {(6,4,8), (4,3,6), (152/25.4,4,7)}` × `(lap, lip) ∈ {(0.25, 0.25), (3/16, 5/16), (6/25.4, 6/25.4)}`,
      × roles swapped, × a 90° turned tail part, × the width-run corner.
    - For each: `expectPartition` over the joint `box`; `expectLapSlab` over `slab`.
    - The `rabbet` box holds zero wood of EITHER part (volume ≤ 1e-9 relative to the box).
    - The `lipBox` is the pins part's wood to its full volume.
  - **Mutate:**
    - (a) the shoulder plane shifted 1e-6;
    - (b) the rabbet built on the OUTSIDE face;
    - (c) the sockets' span left at half-blind's (from `E`).
    Each must fail.
  - **Bodies and mesh:** `boardBodies` are convex. The mesh is watertight (`curvesWatertight`'s check). Section caps through
    the joint and rabbet on each axis total the bodies' cross-section (1e-9).
  - **Edges:** a line along the rabbet's three drawn edges, and no facet line. No segment lies in the rabbet's air.
  - **Snap points:** none in the rabbet's air or on the outside face within the joint's run span.
  - **Faults:**
    - `depth` faults when `depth + lip ≥ b[dim] − 1e-9` and not just below.
    - Mutate the `depth` fault back to `depth` alone: the "just above" test fails.
  - **Zone:** `dovetailZone` of a lipped pins entry spans `depth + lip`.
  - **Identity:** `dovetailValues` of a through entry and of a half-blind entry equal literal strings computed before the
    change. Every existing test in `dovetailGeometry.test.ts`, `dovetails.test.ts`, `cutlist.dovetails.test.ts`,
    `dovetailBench.test.ts` and `designCheck.dovetails.test.ts` passes unchanged.
- [ ] **Step 2: Run** `npx vitest run src/document/dovetailGeometry.test.ts src/document/dovetails.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** **If the partition, watertight or caps test fails because the abutting curves do not build**
  (rather than a numeric slip), apply the spec's fallback: build the rabbet and sockets DISJOINT and convex. If that also
  fails, STOP and report. Write no body code of its own.
- [ ] **Step 4: Run** `npx vitest run src/document src/viewport` and `npm run build`. Expected: PASS. Then run the perf
  guards on a quiet machine: `npx vitest run -t perf`.
- [ ] **Step 5: Commit** `feat(lipped): the lipped pins build (sockets behind the shoulder, the end rabbet)`.

### Task 2: Schema 34 and the loader (chunk 1's field)

**Files:**
- Modify:
  - `src/document/document.ts`: `CURRENT_VERSION = 34`; a v34 doc comment beside v33's arguing spec §8's harm;
    `validateDovetails` reads `lip`.
  - `docs/versioning.md`: the v34 row (Task 8 adds `lipEdges` to it).
- Test: `src/document/document.v34.test.ts` (new), and the version assertions that must change.

**Interfaces:**
- Produces: `validateDovetails`.
  - A present raw `lip` must be finite and > 0, on an entry with a valid `lap`; otherwise the ENTRY is dropped and the part
    kept.
  - A valid `lip` is copied after `lap`. An absent one adds no key.

- [ ] **Step 1: Failing tests:**
  - A v33 document with through and half-blind dovetails loads `toEqual` its v33 self, version aside.
  - A v34 lipped pair (`lap: 0.25, lip: 0.25`) is kept on both parts.
  - These each DROP the entry and keep the part: `lip: 0`, `lip: -1`, `lip: NaN`, `lip: '0.25'`, and `lip: 0.25` with no
    `lap`.
  - A well-formed faulted lipped entry (`depth + lip ≥` the part's run size) is KEPT, and `dovetailFaults` lists `depth`.
  - A version 35 document is refused.
  - A link round-trip (`linkBoards`) keeps `lip` on the Shape. Duplicate keeps `lip` with fresh ids.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` (full) and `npm run build`. Expected: all PASS, with only version-number assertions
  edited.
- [ ] **Step 5: Commit** `feat(lipped): schema 34 — Dovetail.lip`.

### Task 3: The planner — outset, stored lip, corner style (spec §3.1, §4)

**Files:**
- Modify:
  - `src/document/cornerPlan.ts`:
    - `EndOp.lip?`; `JointKind.outset?` and `JointKind.storedLip?`;
    - `candidate`/`reach` take the kind;
    - step 4 builds the pins op with the outset;
    - `cornerRegion` and `cutInTheWay` use `depth + (op.lip ?? 0)`.
  - `src/document/dovetails.ts`: `DovetailOptions`; `autoLip`; `dovetailCornerStyle`; the kind's `outset`, `storedLip`,
    `planCorner` (Auto count) and `addAt`/`signature`; the agreement refusal.
  - `src/document/dovetailText.ts`: the lip parse sentence, the two chunk-1 refusals, the success lines.
- Test: `src/document/dovetailPlan.test.ts` (new `describe('lipped …')` blocks). Run `src/document/boxJoints.test.ts`
  unchanged.

**Interfaces:**
- Consumes: Task 1's `lip`, faults and zone.
- Produces, in `cornerPlan.ts`:
  - `EndOp` gains `lip?: number`. It is present only when > 0. `cornerRegion(b, op)` covers the last `op.depth + (op.lip ?? 0)`
    of the run. `cutInTheWay` passes that length to `cutRunsThrough`.
  - `JointKind.outset?(c: Corner, side: 0 | 1, doc, nameOf): number | string`.
    - It is called right after `inset` for every corner end (step 3a). A string refuses.
    - `L > 0` builds that end's `EndOp` with `far = e.far + e.side·L` (OUTWARD), the size from that `far`, `depth = e.depth`
      and `lip = L`.
    - It is never non-zero on an end whose `inset` is non-zero.
  - `JointKind.storedLip?(b: Board, k: number, side: -1 | 1): number`: the stored lip at the world end of `b` along `k`
    facing `side` (0 when none). `reach(p, q, k, kind)` judges `p`'s end at `end − side·storedLip`. **Only a STORED lip is
    read.**
  - The Shape's own board replays the outset through the same `EndOp` (`moveEnd` with `exact = false`). The signature already
    carries the final size. Add `op.lip ?? 0` after `op.depth` in `sigOf`.
- Produces, in `dovetails.ts`:
  - `DovetailOptions.joint?: 'keep' | 'through' | 'half-blind' | 'lipped'`; `lip?: number | null`.
  - `autoLip(units: Units): number`.
  - `dovetailCornerStyle(...)` returns `{ tails: 0 | 1; lap: number | null; lip: number | null } | string`.
    - `lip` is null unless lipped.
    - Lipped forces a lap: Auto, or a typed or kept one.
    - It applies Global Constraints' lip rules.
    - **The Swap refusal runs FIRST, before the kind branch, for EVERY joint choice** (`through`, `half-blind`, `lipped`,
      `keep`). It applies when the corner's stored PINS entry has a `lip` and the new tails side is that part. Otherwise
      Half-blind+Swap would strip the lips and leave a chunk-2 front taller than its sides with nothing stored.
    - Then, for lipped only, after the lap's refusals: a typed lip ≤ 1e-9 or NaN gives the lip parse sentence.
  - The kind:
    - `inset` is unchanged: the tails end gets `lap`.
    - `outset` returns the style's `lip` for the PINS side, else 0.
    - `storedLip(b, k, side)` reads `dovetailAt(b, axisDimensions(b)[k], endFacing(b, k, side))`: its `lip` if it is a pins
      entry, else 0.
    - `addAt` writes `lip` on both entries when it is not null.
    - `signature` appends `plan.lip ?? null`.
    - `planCorner`'s Auto count reads `boardExtents(ea.part)[J]` less `ea.part`'s STORED J lips (`storedJLips`, Task 9; 0
      until then). A non-lipped corner then reads exactly the same number as now.
  - **Agreement refusal** (before any mutation): after the corners are styled, any part that would carry two lipped pins
    entries with different `lip` or `lap` refuses with the disagree sentence naming it. Its other lipped end counts even
    when that corner is not in the selection: read the stored entry.
  - `dovetailedLines(layouts: { count; slope; lap: number | null; lip?: number | null; where?: string }[], names, units)`.
    Through and half-blind results are byte for byte as now.

- [ ] **Step 1: Failing tests** (`dovetailPlan.test.ts`, on the existing drawer fixtures: front 0.75, sides 0.5, 6" high):
  - `joint: 'lipped'` on front + sides (Auto lip 1/4", Auto lap 1/4"):
    - the front's ends land exactly 0.25 past each side's outside face, for the min-side AND max-side end, and across a 90°
      turned side;
    - the sides' ends land on the lap plane;
    - both entries carry `lap === 0.25` and `lip === 0.25`; the sides' `depth === 0.5`; the front's `depth === 0.5`;
    - `lippedCorner`'s partition helpers hold on the planned parts.
  - **Mutate:** apply the outset to `size` only, leaving `far`. The min-side test must fail.
  - **Typed and Auto values:** a typed `lip: 0.3` is stored exactly. Metric 18 mm: lip and lap each `6/25.4` (Review Focus 3).
    A typed `lip: 0` refuses with the parse sentence, and the document is unchanged.
  - **`keep` on a lipped drawer with only `slope: 6`:** still lipped, the same lip and lap, every size and position
    unchanged to 1e-9 (Review Focus 1). This proves `storedLip` finds the corners: mutate it to return 0, and the test must
    refuse or fail.
  - **`half-blind` on a lipped drawer:** the front shortens by exactly `2 × 0.25`. No `lip` key is left. `lipped` again
    restores the sizes (Review Focus 2).
  - **A front placed overhanging by hand** (no stored lip), with `keep`: not a corner (the existing no-corner sentence).
  - **Swap on a lipped corner** refuses with the Swap sentence naming the front, under `lipped`, `through`, `half-blind`
    and `keep` alike, with the document unchanged each time. Swap on a NEW corner with `lipped` lips the
    side (the new pins part) with Auto values.
  - **Disagreeing lips:** select front + left side only with a typed `lip: 0.375` on a drawer already lipped 0.25 on both
    ends. This refuses with the disagree sentence naming the front.
  - **A through-running drawer-bottom groove** on the front's inside face survives `lipped` and `half-blind`. It still runs
    end to end, at the same world height and depth (Review Focus 4).
  - **Linked mirror-twin sides** (the existing linked fixture) with `lipped` succeed. The Shape carries `lip`, and its users
    resolve to the planned parts.
  - **Box joints:** `npx vitest run src/document/boxJoints.test.ts src/store/store.boxJoints.test.ts` passes with no test
    edited.
  - **Success note:** `Dovetailed 2 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip on the ends.`. A through or
    half-blind run's notes are unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the refusal order documented in `planCorners`' and `dovetailPlan`'s doc comments: step 3a
  now holds inset, outset and agreement.
- [ ] **Step 4: Run** `npx vitest run src/document` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lipped): the planner — the front runs out past the sides`.

### Task 4: Store and panel, chunk 1 (spec §4)

**Files:**
- Modify:
  - `src/store/store.ts`: `dovetailCorners(ids, slope, count, swap, joint = 'keep', lap = null, lip = null)`.
  - `src/panels/Dovetails.tsx`: the Joint option and a `LipField`.
  - `src/document/dovetailText.ts`: panel words.
- Test: `src/store/store.dovetailCorners.test.ts`, `src/panels/Dovetails.test.tsx`.

**Interfaces:**
- Consumes: Task 3's options.
- Produces: `LipField`, as `LapField`.
  - Blank is Auto (null). The parse error is per Global Constraints.
  - It is enabled when `joint` is `'lipped'` or `'keep'`.
  - The Lap field is enabled for `'half-blind'`, `'lipped'` and `'keep'`.
  - Any change clears notes and the alert.

- [ ] **Step 1: Failing tests:**
  - **Store:** a lipped run is ONE undo entry. Undo restores every part's `position`, sizes and `dovetails` `toEqual` the
    before-state, and Redo re-applies it (Review Focus 5). Refused while exploded.
  - **Panel:**
    - Joint shows four options, `Lipped` last.
    - `Lip` has placeholder `Auto` and is disabled under `Through` and `Half-blind`.
    - Typing `0` shows the parse error and disables the button.
    - A lipped run shows the success note.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/store src/panels` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lipped): the Lipped joint and the Lip field`.

### Task 5: The checks, and overlay pinned (spec §3.4, §7)

**Files:**
- Modify: `src/document/designCheck.ts` (`dovetailContacts`):
  - a lipped pins entry's `run` and `behind` trim use `depth + lip` from the end;
  - the tail/pin boxes span run `[E − σ(L + depth), E − σL]`;
  - the lap slab runs from the baseline to the END face.
- Test: `src/document/designCheck.dovetails.test.ts`.

- [ ] **Step 1: Failing tests:**
  - A drawer on the floor with a lipped front, a through back and the sides as tails checks clean.
  - The lipped front's `contactRegions` hold no region in the rabbet's air: no region meets the rabbet box by more than 1e-9
    on all three dimensions. Mutate the trim back to `depth`: the test fails.
  - A faulted lipped front checks as its plain twin.
  - **Overlay** (spec §7): the half-blind drawer plus a separate false front, 14 × 7 × ¾, with its broad face on the front's
    outside face, ½" past each side.
    - It checks clean at `y = 0` and at `y = 0.25`.
    - `cutList` gives the false front its own row.
  - Existing tests pass unchanged.
- [ ] **Step 2: Run.** Expected: FAIL (report any that pass already, and why).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document/designCheck*` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lipped): the checks read the lip; overlay pinned`.

### Task 6: Cut list, Plans callouts, bench key (spec §5)

**Files:**
- Modify:
  - `src/document/dovetailText.ts`: `dovetailLine` branches on `d.lip`.
  - `src/document/featureKeys.ts`: the head.
  - `src/document/dovetailBench.ts`: `layoutKey` appends `lip=<v>` when present.
- Test: `src/document/dovetailLine.test.ts`, `src/document/cutlist.dovetails.test.ts`, `src/document/dovetailBench.test.ts`,
  the joint-callouts test that covers dovetail heads (grep `Half-blind dovetails,` in `src/document/*.test.ts`).

- [ ] **Step 1: Failing tests:**
  - **The pins and tails lines exactly** (Global Constraints) for the lipped drawer: front 0.75, lip 1/4", lap 1/4". The
    rabbet reads `1/2" deep`, and `<edges>` is `''`.
  - **Metric:** an 18 mm front prints `6 mm` lip and lap (Review Focus 3).
  - **The callout head:** `Lipped half-blind dovetails, 4 tails, 1:8, 1/4" lap, 1/4" lip`.
  - **The bench:**
    - A side with a lipped front end and a half-blind front end of equal depth on two drawers gets two benches.
    - A side whose two ends are both lipped gets one `both ends` bench.
    - Figure B of a lipped bench equals the half-blind figure B for the same numbers.
  - Every through and half-blind line, head and bench assertion passes unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document src/panels` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lipped): the cut-list line, the callout and the bench key`.

### Task 7: Joinery, Refine, Repair, stretch and zone readers pinned (spec §3.4, §7)

**Files:** test only, unless a test fails: `src/document/leanKeep.dovetails.test.ts`, the Refine/joinery dovetail tests beside
it (grep `cornerJointed`, `changedDovetailed`), and the stretch tests for `dovetailsAcross`.

- [ ] **Step 1: Write tests:**
  - Joinery on a cabinet containing a lipped drawer leaves the front and sides' sizes and places alone. A pocket reaching
    the front's lip zone (inside `depth + lip`) is skipped.
  - Refine keeps every lipped dovetail exactly (`toEqual`, `lip` included). Repair never changes a lipped part.
  - Stretch along the front's run with the line inside `[E − (depth + lip), E]` refuses with `dovetailsAcross`. A line just
    outside it does not.
  - The store refuses a cut added in the front's rabbet region with the zone sentence.
  - Mutate `cornerJointed` to ignore entries with a `lip`: the joinery and Refine tests must fail.
  - **Viewing readers:**
    - `drawView` of the lipped drawer builds, with lines along the rabbet;
    - `weight` of the lipped front equals its bodies' volume × density (1e-9);
    - section caps of the front exist;
    - every existing byte-identity test for drawings and weight (`drawingIdentity` and kin) passes unchanged.
- [ ] **Step 2: Run** them. Expected: PASS. If any fails, fix the code, not the test, and report it.
- [ ] **Step 3: Commit** `test(lipped): joinery, Refine, Repair and stretch leave a lipped drawer alone`.

**Chunk 1 ends here.** Merge-ready (full `npx vitest run` and `npm run build` pass), but NOT deployed.

### Task 8: Chunk 2 geometry — `lipEdges`, the J span, the J rabbets (spec §3.3, §3.5)

**Files:**
- Modify:
  - `src/document/types.ts` (`lipEdges?`), `src/document/dovetailModel.ts`.
  - `src/document/dovetails.ts`:
    - `mirrorOne`;
    - the span function;
    - every layout reader;
    - `dovetailFaults`' `lip`;
    - the J rabbets in `dovetailViewCurves`;
    - `dovetailCorners`;
    - zones.
  - `src/document/designCheck.ts` (the behind box), `src/document/document.ts` (load), `docs/versioning.md`.
- Test: `src/document/dovetailGeometry.test.ts`, `src/document/dovetails.test.ts`, `src/document/document.v34.test.ts`,
  `src/document/designCheck.dovetails.test.ts`.

**Interfaces:**
- Produces:
  - In `dovetailModel.ts`: `dovetailJLips(b: Pick<Board, 'dovetails'>): { min: number; max: number }`, the part's J lips.
    - Read from its FIRST pins entry (canonical order) that carries `lip` and `lipEdges`.
    - `min` is `lip` when the edges are `'min'` or `'both'`, else 0; likewise `max`.
    - `{ min: 0, max: 0 }` when there is none.
  - `dovetailSpan(b: Pick<Board, Dimension | 'dovetails'>, d: Dovetail): [number, number]` = `[lips.min, b[J] − lips.max]`.
    It is the ONE J span.
    - `dovetailViewCurves`, `dovetailCorners`, `dovetailContacts`, `dovetailFaults`' `Te`, `dovetailLine`'s `Te` and the
      bench's `H` all read it.
    - The layout is `dovetailLayout(span[1] − span[0], …)` with every bound `+ span[0]`. That is exact `+ 0` for every
      other part, and existing outputs stay byte-identical.
  - J rabbets in `dovetailViewCurves`: one per lipped J face, emitted only from the part's first lipped pins entry.
    - id `dovetail/<id>/rabbet-<min|max>`;
    - `through: dim`, span the whole run with no stops;
    - outline `[J face ∓ L, J face] × [inside face, lap plane]` in `uvDims(dim)`.
  - `dovetailFaults`' `lip` (a pins entry with `lip`) applies when either:
    - another lipped pins entry on `b` differs in `lip`, `lap` or `lipEdges`; or
    - `span[1] − span[0] ≤ 1e-9`.
  - Zones: `dovetailZones(b)` appends one Region per lipped J face (`J: [b[J] − L, b[J]]` or `[0, L]`, the rest whole).
    `dovetailCutRefusal` refuses any cut meeting a J strip, with NO `cutRunsThrough` exemption.
  - `dovetailContacts`: the `behind` regions also leave out each J rabbet's air. Split each region so no piece meets
    `[J strip] × [inside face … lap plane]`.
  - `dovetailCorners` with J lips (inv 16: drawn wood edges only). The Task 1 rabbet corners stay at a J end only where
    that J face is NOT lipped. At a lipped J face `F` (the J rabbet spans `[F ∓ L, F]`):
    - the end rabbet's corners sit at `J = F` (the lip's outer face) for `(E, lap plane)`, and at `J = F ∓ L` (where the J
      rabbet's cheek meets the end rabbet) for `(E − σL, inside face)` and `(E − σL, lap plane)`;
    - each J rabbet contributes its drawn corners at both run ends (0 and `b[dim]`, unless an end rabbet is there):
      `(J = F, lap plane)`, `(J = F ∓ L, inside face)`, `(J = F ∓ L, lap plane)`;
    - never a corner of any rabbet's removed box that lies in air.
  - Load: `lipEdges` must be `'min'`, `'max'` or `'both'`, on a pins entry with a valid `lip`; otherwise the entry is
    dropped.
  - `mirrorOne` along J flips `lipEdges` (Global Constraints).

- [ ] **Step 1: Failing tests:**
  - **Fixture:** `lippedCorner` gains `edges?: 'min' | 'max' | 'both'`. The pin part grows `lip` on each chosen J face in
    world terms, and the joint box is the TAIL part's J extent.
  - **Partition:** the Task 1 partition and rabbet tests, with each `edges` value. Each J rabbet box holds zero wood of
    either part. The corner where the end and J rabbets overlap is empty and watertight. Mutate the J offset (`+ span[0]`)
    away: the partition fails for `'min'`.
  - **Identity:** every existing dovetail output is byte for byte unchanged (the span `+ 0`).
  - **Faults:** disagreeing entries (`lip` 0.25 vs 0.3) fault `lip` on both, and nothing builds. `lip ≥ b[J] / 2` with
    `'both'` faults `lip`.
  - **Mirror:** along J, `'max'` becomes `'min'`, and the reflected part's bodies equal the mirror image of the original's
    (the `chiralPart` equivariance pattern).
  - **Load:** `lipEdges: 'top'`, on a tails entry, or without `lip`: each drops the entry. A v34 part with `'both'` loads
    kept.
  - **Snap points and edges, for each `edges` value:** no snap point in any rabbet's air (probe each with `stockProbe`).
    Edge lines run along each J rabbet's drawn edges, with no facet lines.
  - **Contacts:** no contact region in a J rabbet's air.
  - **Zones:** a groove along the front's length inside the top lip strip refuses.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The Task 1 fallback rule applies to the overlapping rabbets: J rabbets stopped at each end
  rabbet's cheek. If that also fails, STOP.
- [ ] **Step 4: Run** `npx vitest run src/document src/viewport`, `npm run build`, and the quiet perf guards. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lipped): lips on the edges — the J span and the J rabbets`.

### Task 9: Chunk 2 planner — the heights test, the J move, the edges (spec §3.5, §4)

**Files:**
- Modify: `src/document/cornerPlan.ts` (`JointKind.storedJLips?`, `JointKind.jLips?`, step 3's heights test, step 4b, the
  Shape replay, `sigOf`), `src/document/dovetails.ts` (style `lipEdges`; the hooks; the two new refusals),
  `src/document/dovetailText.ts`.
- Test: `src/document/dovetailPlan.test.ts`.

**Interfaces:**
- Produces, in `cornerPlan.ts`:
  - `JointKind.storedJLips?(b: Board, J: number): [number, number]`: the world amounts `[below, above]` that `b`'s STORED
    J lips add on world axis `J`. Step 3's heights test compares `[span0 + below, span1 − above]` to the other part's span
    (1e-9).
  - `JointKind.jLips?(c: Corner, doc, nameOf): { side: 0 | 1; below: number; above: number } | null | string`.
    - It is called per corner in step 3a. A string refuses.
    - Non-null gives step 4b, ONCE per P part (from its first corner in corner order; a second corner's `jLips` must agree,
      else the disagree refusal). After every run end has moved, side `side`'s clone has its world J faces moved EXACTLY to
      `[T0 − below, T1 + above]`. `T0`/`T1` are the other part's J span. It moves through `resizeEnd` on axis `J`, with its
      rebase, and its refusal reads `cutInTheWay`. A face whose target equals its current position (`===`) is not moved.
    - `null` (no stored and no new J lips) moves nothing.
    - On a Shape, the own board replays the same two J moves (side flipped by `flips.j`, `exact = false`).
    - `sigOf` appends the part's final J size, compared at 1e-9 like the run size.
- Produces, in `dovetails.ts`:
  - `DovetailOptions.lipEdges?: 'ends-top' | 'all' | 'ends'`.
  - The style gains `lipEdges: 'min' | 'max' | 'both' | null` (part-local on P).
    - `'ends-top'` maps to the P face at world +Y (`endFacing(P, 1, 1)`). It refuses with the top sentence when `c.J !== 1`.
    - `'all'` gives `'both'`; `'ends'` gives null.
    - `keep` keeps the stored edges.
  - `jLips` returns `{ side: pins, below, above }` from the style's edges and lip in world terms whenever P has stored J
    lips or new ones, else null.
  - `storedJLips` reads `dovetailJLips` mapped to world sides.
  - `addAt` writes `lipEdges` on the pins entry when it is not null.
  - `signature` appends the Shape-local edges (min ↔ max under `flips.j`).
  - The agreement refusal also compares `lipEdges`.
  - **Mixing refusal:** a part that would carry J lips and any dovetail other than a lipped pins entry refuses with the
    mixing sentence.

- [ ] **Step 1: Failing tests:**
  - **Default `lipped` (`ends-top`) on the drawer:**
    - the front's top lands exactly 0.25 above the sides' tops, and its bottom stays on the sides' bottoms;
    - `lipEdges` is the front's world-top face;
    - the layout bounds sit within the sides' J extent.
  - **`all`:** the bottom lands 0.25 below the sides' bottoms (below the floor, `y = −0.25`). `checkDesign` returns `[]`, and
    the test pins this (spec §10).
  - **Converting:**
    - `keep` with slope 6 changes no size (Review Focus 1);
    - `half-blind` returns the top and the ends exactly to the sides' faces, with no `lip` or `lipEdges` left (Review Focus
      2);
    - `ends` on a top-lipped front trims the top back.
    - Mutate step 4b's `===` skip into "always move": an existing half-blind fixture's sizes must stay byte-identical (a
      zero `resizeEnd`). If they do not, the skip is load-bearing; say which.
  - **Refusals, each with the document unchanged:**
    - `half-blind`+Swap and `through`+Swap on a top-lipped drawer refuse with the Swap sentence;
    - `ends-top` on a corner whose J is world X refuses with the top sentence;
    - a J-lipped front whose other end is half-blind refuses with the mixing sentence;
    - edges differing between the two corners refuse with the disagree sentence.
  - **The heights test:** a top-lipped front re-plans under `keep`. A front the user made 0.25 taller with no stored lip
    still refuses with the heights sentence (fu 485 stays open).
  - **Linked mirror-twin sides:** a lipped run succeeds. A Shape-linked pair of fronts (two drawers) re-plans, and the
    Shape carries `lip` and `lipEdges`.
  - **Success notes:** `… 1/4" lip on the ends and top.` and `… 1/4" lip all round.`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Document steps 3 (heights through `storedJLips`), 3a (`jLips`) and 4b in `planCorners`' doc
  comment.
- [ ] **Step 4: Run** `npx vitest run src/document src/store` and `npm run build`. Expected: PASS. Box joints' tests are
  unchanged.
- [ ] **Step 5: Commit** `feat(lipped): the front's top (and bottom) lip`.

### Task 10: Chunk 2 panel and lines (spec §4, §5.1)

**Files:**
- Modify: `src/store/store.ts` (a `lipEdges` argument after `lip`, default `'ends-top'`), `src/panels/Dovetails.tsx`
  (the `Lip edges` select), `src/document/dovetailText.ts` (`<edges>` in the pins line; `<where>` in the notes).
- Test: `src/panels/Dovetails.test.tsx`, `src/document/dovetailLine.test.ts`.

- [ ] **Step 1: Failing tests:**
  - **Panel:** the select shows the three options with `Ends and top` selected, and is enabled only under `Lipped`. Choosing
    `All round` runs with `'all'`.
  - **Lines:**
    - ends and top: `… rabbeted 1/2" deep on its thickness <inside> face at this end and along its width max edge.`
      (the drawer front's J is `width`);
    - all round: `… and along both width edges.`;
    - ends only is unchanged from Task 6.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` (full) and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(lipped): the Lip edges select and the edge words`.

### Task 11: Records

**Files:**
- `docs/invariants.md`: inv 62 gains `lip`, `lipEdges`, the outset, the shoulder plane, `dovetailSpan`, the J move,
  `storedLip`/`storedJLips`, and the fault order.
- `CLAUDE.md`:
  - inv 62 condensed;
  - Versioning's `CURRENT_VERSION` (34);
  - the Where-things-live dovetails row (`dovetailSpan`);
  - the Status block after the deploy;
  - the test count.
- `docs/module-map.md`, `docs/versioning.md`, `docs/follow-ups.md`, `docs/feature-gaps.md` (the dovetails row),
  `docs/rounds.md`, `docs/history.md`, and the spec's *Amended (build)* block.

**Follow-ups:**
- fu 516 closes (lipped built, overlay pinned).
- fu 485 is re-worded: the span function exists, and a flush taller front still refuses.
- fu 556's "schema 34 now" becomes 35.
- New entries:
  - a rabbet depth independent of the lap;
  - different lips per edge;
  - an "Add false front" action;
  - lipped fronts on through dovetails;
  - the lipped copy review (owed to the user);
  - the browser check's by-eye items.

- [ ] **Step 1: Write them.** Every PROHIBITION goes in verbatim in both places. CLAUDE.md stays under ~60KB.
- [ ] **Step 2: Run** `npx vitest run` (full, quiet machine) and `npm run build`. Record the test count.
- [ ] **Step 3: Commit** `docs(lipped): invariant 62, versioning, module map, follow-ups`.

### Task 12: Browser verification (dev server, the user's Chrome over the tunnel; the user watches)

**File:** `docs/browser-verification-lipped-fronts.md`

- [ ] **Step 1: Build a drawer** (front 3/4", sides 1/2", back 1/2", 6" high) on `localhost:5199`. Dovetail the front and
  sides `Lipped` (defaults), and the back and sides `Through`.
- [ ] **Step 2: Read back** from the store, and record each as a DOM readout:
  - every part's dovetails, sizes and positions;
  - the design check;
  - the cut-list lines;
  - the success note.
- [ ] **Step 3: Look:**
  - the lip on the ends and top, from the Front and Iso views;
  - the rabbet and the sockets behind the shoulder, in a section cut through the corner;
  - X-ray;
  - the Plans sheet and its callout;
  - snapping onto the rabbet's corners.
  Add an image where a finding is spatial.
- [ ] **Step 4: Re-run** with `As they are` and slope 1:6: it stays lipped and nothing moves. Run `Half-blind`: the lips go.
  Undo brings them back.
- [ ] **Step 5: Overlay:** add a false front over a second half-blind drawer. The check is clean.
- [ ] **Step 6:** leave the test projects in place (the dev profile rule). Commit `docs(lipped): browser verification`.
