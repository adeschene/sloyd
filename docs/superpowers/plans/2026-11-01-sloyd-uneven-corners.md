# Uneven corners (fu 485) Implementation Plan

Status: EXECUTED subagent-driven 2026-11-01 (Tasks 1–10, every code task reviewed; commits `0e0dd9f6..1d7815e1` and the records), Task 11 (the browser check) passed (`b57611e2`); MERGED `1a8d4e83`; DEPLOYED 2026-11-01 as `74269856` (`index-Bw7x_dp3.js`). Build rulings: the spec's *Amended (build)* block (UC-SD1–SD10, UC-R1–R17; approved by the user 2026-11-01). Final whole-branch review: ONE fix wave (identical uneven drawers did not group in the cut list; the margins and the dovetail auto count now come from stored sizes, UC-SD4 corrected; plus records), report `.superpowers/sdd/2026-11-01-sloyd-uneven-corners/final-fix-report.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Box joint the corners and Dovetail the corners (through, half-blind, lipped with `Ends only`) work on a corner where one
part's J span contains the other's, e.g. a flush drawer front taller than its sides:
- the joint is laid out over the SHARED span (the shorter part's whole J);
- the taller part's wood past it is left plain, running out to the same end;
- dovetails store the plain wood as `Dovetail.plainMin`/`plainMax` (schema 35); box joints store nothing and are read back by a
  widened recogniser.

**Architecture:**
- **`cornerPlan.ts` gains ONE optional `JointKind` capability, `unevenCorners: true`**, and `Corner` gains `uneven?: Uneven`. A kind
  without it is judged exactly as now (box joints until Task 8). Every kind's `planCorner` reads its layout length from the shared
  span, never from `ea.part`.
- **Dovetails: `dovetailSpan` gains a second source** (an entry's own `plainMin`/`plainMax`). Every dovetail reader already lays
  out over `dovetailSpan`, so geometry, faults, corners, bench and lines follow; Task 1 proves it. Contacts and the callout tag
  zone are the two readers that need code of their own (Task 5).
- **Box joints: the taller part is notched at BOTH ends of the joint, so `N` is odd on an uneven corner** (the user's ruling,
  2026-11-01). `fingerSetAt` gains a second pass that peels every wood end segment. Task 7 proves it before the planner changes.

**Tech Stack:** TypeScript, React, Zustand, Vitest (`npx vitest run <file>`), `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-01-sloyd-uneven-corners-design.md` (APPROVED 2026-11-01). Read it first. It wins over
this plan, and any difference is reported.
- Background: the lipped fronts spec and plan (`2026-10-31-sloyd-lipped-fronts*`), which this one mirrors; the box-joints spec's
  §5.1 (the recogniser) and *Amended 2026-10-27* (the layout ruling); invs 61 and 62 in full in `docs/invariants.md`.
- Work on branch `uneven` (from `master`). Merge locally with `--no-ff` (no PRs).
- **Chunk 1 = Tasks 1–6 (dovetails, schema 35); chunk 2 = Tasks 7–9 (box joints). One deploy, after chunk 2** (spec §6).

**Plan difference from the spec (reported):** spec §3.5's second bullet says a J-lipped front made taller since refuses "with the
same sentence" as new top/bottom lips. That sentence ends "or choose Ends only", and Ends only refuses in that case too, so the
plan gives it its own sentence (Global Constraints). The rule is the spec's; only the words differ.

## Global Constraints

- **Schema 35.** `CURRENT_VERSION = 35` (`document.ts:289`). No upgrade step.
  - Every even-corner, dovetail-free and box-joint-free document is byte for byte as before.
  - **Never write a `plainMin` or `plainMax` key unless it is `> 1e-9`: not `0`, not `undefined`.**
  - Every existing test passes UNCHANGED, except the version-number assertions and `dovetails.test.ts`' exact
    `DOVETAIL_FIELDS` list (the lipped round's precedent). List each edited test in the task report.
- **`Dovetail` gains, after `lipEdges`:** `plainMin?: number`, `plainMax?: number` — inches, part-local on J
  (`jointLineOf(dim)`), on the TALLER part's entry only (Hi), each present only when `> 1e-9`. Both join `DOVETAIL_FIELDS`.
  `dovetailValues` writes each ONLY when present, after `lipEdges`: `|plainMin=<v>`, then `|plainMax=<v>`.
- **`dovetailSpan(b, d)`:** an entry with `plainMin` or `plainMax` → `[d.plainMin ?? 0, b[J] − (d.plainMax ?? 0)]`, checked
  FIRST; else the J-lips rule unchanged; else `[0, b[J]]` exactly.
- **Mirrors (flag flips, inv 44):** along J, `plainMin` ↔ `plainMax` swap (an absent one stays absent; one present moves to the
  other key); along `dim` and the thickness, nothing. `mirrorOne` returns the SAME object when the entry has neither.
- **Fault `plain`** (order `count`, `slope`, `lap`, `lip`, `plain`, `depth`, `narrow`): an entry with `plainMin`/`plainMax` where
  either is present and not finite and `> 1e-9`, or the span is `≤ 1e-9`, or the part has any entry with `carriesJLips`. Copy:
  `the plain wood doesn't fit the part`.
- **Uneven corner** (`cornerPlan.ts`): spans `sa`, `sb` = `heightOn` (unchanged: the part's J span less its stored J lips).
  - Equal: both ends within 1e-9 → even, `c.uneven` absent.
  - Hi contains Lo: `Hi0 ≤ Lo0 + 1e-9` and `Hi1 ≥ Lo1 − 1e-9`, and not equal → `c.uneven = { hi, shared: [Lo0, Lo1], below:
    Lo0 − Hi0, above: Hi1 − Lo1 }`, each of `below`/`above` taken as `0` when `≤ 1e-9`.
  - Else, a kind with `unevenCorners` → `copy.staggered(a, b)`; a kind without → `copy.heights(a, b)` (as now, for ANY uneven
    pair).
  - Hi's part-local margins: `plainMin`/`plainMax` = `endFacing(Hi, J, -1) === 'min' ? [below, above] : [above, below]`.
- **Box joints on an uneven corner** (`H` = the shared span's length):
  - `N` must be odd. Hi is notched at every odd `k` (both ends), Lo fingered there. The odd finger stays at the shared span's
    world-J min (`segment`'s `oddEnd` from the start edge, as now). Hi's notch offsets are `base +` the segment start, `base` =
    Hi's part-local margin at its J min.
  - `w′` for the refusal: the largest `w − n·g` (`g` = `snapStep(units)` imperial, `1 / 25.4` metric; `n = 1, 2, …`), not below
    1/4" (6 mm), giving `fingerLayout(H, w′)` an odd count; none → the fallback sentence.
  - Swap fingers leaves an uneven corner's phase alone, with the note below.
- **Recogniser pass 2** (`fingerSetAt`, after today's reading returns null): peel EVERY end segment that is wood; the rest must be
  a set by today's rules whose first AND last segments are notches (an odd count). `FingerSet` gains `span?: [number, number]`
  (part-local J), present only when pass 2 peeled something; `layout.length` is the span's length and `fingerAtMin` is read at
  the span's min.
- **Copy** (lengths through `formatLength`; copy review owed — done 2026-11-01, fu 653, six sentences reworded; every existing string byte for byte unchanged):
  - Staggered (`cornerText.ts` `cornerStaggered`): `<A> and <B> must line up along the joint: one of them has to cover the other's whole height.`
  - Tails taller, half-blind or lipped: `<T> is taller than <P>, and a half-blind corner needs the pins on the taller part; try Swap.`
    On a re-plan of a STORED lipped corner: `<T> is taller than <P>, and a half-blind corner needs the pins on the taller part; make it Through first, then Swap.`
  - New top/bottom lips on a taller front: `<P> stands past <T> along the joint; for lips on its top or bottom, make it the sides' height first, or choose Ends only.`
  - Stored J lips, uneven (any Joint): `<P> has lips on its top or bottom, so it must stay <T>'s height plus its lips; set its height back first.`
  - Box, even count: `<A> and <B> need an odd number of fingers, so <Hi> can hold <Lo>'s fingers at both edges; try <w′> fingers.`;
    fallback `<A> and <B> need an odd number of fingers, so <Hi> can hold <Lo>'s fingers at both edges; try a different finger width.`
  - Box, Swap note: `<A> and <B> keep their fingers: <Hi>'s notches hold <Lo>'s fingers at the edge.`
  - Success note, one line per uneven corner after the jointed lines, both kinds (`cornerText.ts` `cornerPlainLine`): J world Y:
    `<Hi> runs <a> past <Lo> below the joint; that wood is left plain.` / `… <b> past <Lo> above the joint; …` /
    `<Hi> runs <a> past <Lo> below the joint and <b> above it; that wood is left plain.`; other J:
    `<Hi> runs <a> past <Lo> on one side of the joint; that wood is left plain.` /
    `<Hi> runs <a> past <Lo> on one side of the joint and <b> on the other; that wood is left plain.` (`a` the world-min margin).
  - Cut list, a dovetail entry with margins: today's line with, before its final period, `; <a> plain at its <J> min edge`,
    `; <b> plain at its <J> max edge`, or `; <a> plain at its <J> min edge and <b> at its <J> max edge`.
  - Cut list, a finger set with `span`: today's line with ` over the <J> from <x> to <y> (plain wood beyond),` inserted after
    `at the <dim> <end> end`; its start-edge words are the span's edge.
    *(Superseded as built, Task 9 ruling: the shipped line is the spec §5.1 form, `… at the <dim> <end> end, over the <J> from <x> to
    <y> (plain wood beyond); this part has …`, the `;` kept, and each edge reads `… edge of the span`: the spec's Amended (build), UC-SD7.)*
  - Fault reason `plain`: `the plain wood doesn't fit the part`.
- Every refusal is decided before any mutation. One undo entry per action. Refused while exploded (inv 47) or gesturing.
- **Dev server:** no `localStorage.clear()`; test projects stay. No paid runs needed.
- Before each commit, check that `git status` shows only this task's files (an orphaned session may share the repo).

## Review Focus

1. **Selection order:** a front 1" taller than its sides, the front selected first or a side first, gives the same plan to 1e-9
   (Task 3 for dovetails, Task 8 for box joints).
2. **A side made taller after jointing**, then the action run again: the margins shrink to match; making the sides as tall as the
   front removes both keys (Task 3).
3. **Undo after an uneven run** restores every part's `position`, sizes, dovetails and cuts exactly; Redo re-applies (Task 6).
4. **A metric project** (sides 140 mm, front 160 mm, 18 mm stock): the margins, lines and notes print mm (Tasks 5, 9).
5. **A drawer-bottom groove** running through the front along its run, inside the shared span, survives the joint; it still
   runs out at both ends (Task 3).

---

### Task 1: The proof — dovetail geometry over plain margins (spec §3.3, §3.4, the risk first)

**Files:**
- Modify:
  - `src/document/types.ts`: `Dovetail.plainMin?`, `plainMax?` (doc comments: Hi only, part-local J, `> 1e-9`).
  - `src/document/dovetailModel.ts`: `DOVETAIL_FIELDS`; `dovetailValues`; `dovetailSpan` (Global Constraints).
  - `src/document/dovetails.ts`: `DovetailFault` gains `'plain'`; `dovetailFaults`; `mirrorOne`.
  - `src/document/dovetailText.ts`: `dovetailFaultText`'s `plain` reason.
  - `src/document/dovetailFixtures.ts`: `unevenCorner`.
- Test: `src/document/dovetailGeometry.test.ts` (new `describe('uneven …')`), `src/document/dovetails.test.ts`.

**Interfaces:**
- Produces:
  - `dovetailSpan(b, d): [number, number]` with the margins source.
  - `unevenCorner(c: { tails: Board; pins: Board; box: WorldBox }, hi: 'tails' | 'pins', below: number, above: number): { tails: Board; pins: Board; box: WorldBox; plain: WorldBox[] }`
    in `dovetailFixtures.ts`. It takes a through, half-blind or lipped corner fixture (`throughCorner`'s, `halfBlindCorner`'s or
    `lippedCorner`'s output), grows the `hi` part along the corner's J in WORLD terms by `below` (its world-min face moves, so its
    min corner moves) and `above`, and writes Hi's entry's `plainMin`/`plainMax` by `endFacing`. It asserts, off the INPUTS: Hi's
    new world J span is the old one widened by exactly `below`/`above`, and Lo is unchanged. `plain` holds one world box per
    non-zero margin: that J band × the corner `box`'s other two extents.

- [ ] **Step 1: Failing tests:**
  - **Partition:** for through `(H, N, s) ∈ {(6,4,8), (4,3,6), (152/25.4,4,7)}`, half-blind (lap 1/4), lipped Ends only (lap 1/4,
    lip 1/4) × `(below, above) ∈ {(0, 1), (1/2, 0), (3/4, 5/8)}` × Hi = pins, and through × Hi = tails, × a 90° turned tail part:
    `expectPartition(tails, pins, box)` over the joint `box` (the SHARED span); each `plain` box is Hi's wood to its full volume
    and none of Lo's (half-blind/lipped: `expectLapSlab`/`expectLipRabbet` still hold, the rabbet running Hi's WHOLE J).
  - **Mutate:** (a) `dovetailSpan` ignoring `plainMin`; (b) the span offset by 1e-6; (c) `plainMin`/`plainMax` read swapped. Each must fail.
  - **Bodies and mesh:** `boardBodies` convex; mesh watertight (`curvesWatertight`'s check); section caps through the joint and the
    plain band on each axis total the bodies' cross-section (1e-9).
  - **Edges and snaps:** no edge segment and no snap point inside a plain box's interior; the sockets' snap corners equal the even
    corner's offset by Hi's `plainMin` exactly.
  - **Faults:** `plain` for each case (a margin `0`, `NaN`, a span ≤ 1e-9, margins beside a `carriesJLips` entry); `narrow` and
    Auto-relevant `Te` read the shared span; an entry with no margins faults exactly as before.
  - **Mirror:** `mirrorDovetails` along J swaps the keys (`{plainMin: 1}` → `{plainMax: 1}`); twice is the identity; an entry with
    neither comes back the SAME object.
  - **Identity:** `dovetailValues` of a through, half-blind and lipped entry equal literal strings captured before the change.
    Every existing test in `dovetailGeometry.test.ts`, `dovetails.test.ts`, `cutlist.dovetails.test.ts`, `dovetailBench.test.ts`,
    `designCheck.dovetails.test.ts` and `dovetailLipped.viewing.test.ts` passes unchanged.
- [ ] **Step 2: Run** `npx vitest run src/document/dovetailGeometry.test.ts src/document/dovetails.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** If the partition or watertight test fails because a socket curve meets the plain wood badly (not a
  numeric slip), STOP and report: write no body code of its own.
- [ ] **Step 4: Run** `npx vitest run src/document src/viewport` and `npm run build`. Expected: PASS. Then the perf guards on a
  quiet machine: `npx vitest run -t perf`.
- [ ] **Step 5: Commit** `feat(uneven): dovetails over plain margins (dovetailSpan's second source, the plain fault)`.

### Task 2: Schema 35 and the loader

**Files:**
- Modify: `src/document/document.ts` (`CURRENT_VERSION = 35`; a v35 doc comment beside v34's arguing spec §6's harm;
  `validateDovetails`); `docs/versioning.md` (the 34→35 row, and the header's `CURRENT_VERSION` sentence).
- Test: `src/document/document.v35.test.ts` (new), and the version assertions that must change.

**Interfaces:**
- Produces: `validateDovetails`: a present raw `plainMin`/`plainMax` must be finite and `> 1e-9`, else the ENTRY is dropped and
  the part kept; a valid one is copied after `lipEdges`; an absent one adds no key.

- [ ] **Step 1: Failing tests:** a v34 document with through, half-blind and lipped dovetails loads `toEqual` its v34 self, version
  aside; a v35 entry with `plainMax: 1` is kept; `plainMin: 0`, `-1`, `NaN`, `'1'`, `1e-12` each DROP the entry and keep the part;
  a well-formed faulted entry (margins beside a J-lipped entry) is KEPT and `dovetailFaults` lists `plain`; a version 36 document is
  refused; a link round-trip (`linkBoards`) keeps both keys on the Shape; Duplicate keeps them with fresh ids.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` (full) and `npm run build`. Expected: all PASS, with only version-number assertions edited.
- [ ] **Step 5: Commit** `feat(uneven): schema 35 — Dovetail.plainMin, plainMax`.

### Task 3: The shared planner opt-in, and through dovetails on an uneven corner (spec §3.1, §3.2, §3.4)

**Files:**
- Modify: `src/document/cornerPlan.ts` (`Uneven`, `Corner.uneven`, `JointKind.unevenCorners`, `CornerCopy.staggered`,
  `CornerCopy.plain`, step 3's test, `CornerPlan.plain`); `src/document/cornerText.ts` (`cornerStaggered`, `cornerPlainLine`);
  `src/document/dovetails.ts` (`dovetailKind`: `unevenCorners: true`, Auto `H`, `addAt` margins, `signature`; `dovetailPlan`'s
  notes); `src/document/dovetailText.ts` (re-export).
- Test: `src/document/dovetailPlan.test.ts` (new `describe('uneven corners …')`), `src/document/boxJoints.test.ts` (one pin).

**Interfaces:**
- Produces:
  - `interface Uneven { hi: 0 | 1; shared: [number, number]; below: number; above: number }` (world J; `below`/`above` exactly
    `0` when ≤ 1e-9); `Corner.uneven?: Uneven`.
  - `JointKind.unevenCorners?: true`.
  - `CornerCopy.staggered(a: string, b: string): string`; `CornerCopy.plain?(hi: string, lo: string, below: number, above: number, units: Units, vertical: boolean): string`.
  - `CornerPlan.plain: string[]` (one `cornerPlainLine` per uneven corner, corner order), placed by each kind after its jointed
    line(s), before `lengths`.
  - `unevenMargins(hi: Board, J: number, u: Uneven): { plainMin?: number; plainMax?: number }` exported from `cornerPlan.ts`
    (part-local, keys only when `> 1e-9`, Global Constraints' mapping). Task 8 reuses it.

- [ ] **Step 1: Failing tests** (through, a drawer: sides along Z, front along X, 3/4" stock, sides 6" tall):
  - A front 1" taller above: plans; the front's two pins entries carry the margin on the right key (`endFacing`), the sides' none;
    Auto count = `autoTailCount(6)`; the front's sockets lie over the sides' span (`dovetailCorners` within it, 1e-9).
  - The front selected first and a side first give equal plans (`toEqual`).
  - Taller below (1/2"), and both (1/2", 1"): margins on the right keys.
  - Tails taller (a side 1" taller than the front, through): plans, the side's tails entry carries the margin.
  - Staggered (front up 1/2" and side down 1/2"): `cornerStaggered`. Within 1e-9 (front 1e-12 taller): an even corner, no keys.
  - Re-plan: `As they are` keeps count and slope and re-derives margins; after a side grows 1/2", the margin is 1/2" less; with the
    sides as tall as the front, both keys are gone.
  - A drawer-bottom groove running along the front's run inside the shared span survives, still open at both ends.
  - Linked sides (one Shape, two users) on an uneven drawer plan; two linked fronts whose margins would differ refuse with the
    disagreement sentence.
  - Notes: the `cornerPlainLine` forms for below, above, both, and a non-vertical J.
  - **Box joints pin:** after this task an uneven box-joint corner still refuses with `cornerHeights`, byte for byte.
  - **Mutate:** remove `unevenCorners` from the dovetail kind (every uneven test must fail); take Auto `H` from `ea.part` again (the
    selection-order test must fail).
- [ ] **Step 2: Run** `npx vitest run src/document/dovetailPlan.test.ts src/document/boxJoints.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The containment test runs where the heights test is (`cornerPlan.ts:388-390`), after the containers
  test. `planCorner` reads `c.uneven?.shared ?? spanOn(ea.part)` for its length. `addAt` writes `unevenMargins` on side `hi`'s
  entry only (a Shape's own board: through `flips.j`, swapping the keys). `signature` appends the side's Shape-local margins
  (`[plainMin ?? 0, plainMax ?? 0]`, swapped under `flips.j`).
- [ ] **Step 4: Run** `npx vitest run src/document` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(uneven): uneven corners in the corner planner; through dovetails over the shared span`.

### Task 4: Half-blind and lipped on an uneven corner (spec §3.4, §3.5)

**Files:**
- Modify: `src/document/dovetails.ts` (`dovetailCornerStyle`); `src/document/dovetailText.ts` (`dovetailTailsTaller`,
  `dovetailTailsTallerLipped`, `dovetailLipsOnTaller`, `dovetailStoredLipsUneven`).
- Test: `src/document/dovetailPlan.test.ts`.

**Interfaces:**
- Consumes: `Corner.uneven` (Task 3).
- Produces: `dovetailCornerStyle` refusals, in this order, after the Swap-lip refusal and before the kind branch's lap rules:
  1. `c.uneven` and the kind is half-blind or lipped and `c.uneven.hi === tails` → `dovetailTailsTallerLipped` when the corner is
     a re-plan whose stored pins entry has a lip, else `dovetailTailsTaller`;
  2. `c.uneven` and the pin part has stored J lips (`storedJLipsOf ≠ [0, 0]`) → `dovetailStoredLipsUneven`, whatever the Joint;
  3. `c.uneven` and the style's `lipEdges !== null` → `dovetailLipsOnTaller`.

- [ ] **Step 1: Failing tests:** half-blind and lipped Ends only on a front taller above/below/both: plan; the front's entries carry
  `lap` (and `lip`) and the margins; the end rabbet runs the front's whole J. Each refusal 1–3 with its sentence, the document
  untouched (`toBe` the same object). Case 1's lipped form: a stored lipped drawer whose side is then made taller, re-planned.
  Case 2: an All-round lipped drawer whose front is dragged 1" taller, re-planned as Ends only, Through, Half-blind and As they
  are — each refuses. Case 3: Ends and top and All round on a taller front. **Mutate:** move refusal 2 after the kind branch
  (Ends only must then trim the overhang, and the test must fail).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(uneven): half-blind and lipped on uneven corners — the pins on the taller part, no top lips`.

### Task 5: Contacts, the tag zone, the cut-list line, the bench key (spec §3.6, §3.7, §5)

**Files:**
- Modify: `src/document/designCheck.ts` (`dovetailContacts`); `src/document/dovetails.ts` (`dovetailTagZone`);
  `src/document/drawing.ts:244` (tags by `dovetailTagZone`); `src/document/dovetailText.ts` (`dovetailLine`);
  `src/document/dovetailBench.ts` (`layoutKey`).
- Test: `src/document/designCheck.dovetails.test.ts`, `src/document/cutlist.dovetails.test.ts`, `src/document/dovetailBench.test.ts`,
  the drawing callout test that covers dovetail tags (find it by `dovetailZone` in `src/document/*.test.ts`).

**Interfaces:**
- Produces:
  - `dovetailContacts` adds, per entry with margins, one region per margin: `[dim]` = the entry's whole run from the end
    (`dovetailRun`), `[J]` = the margin band, thickness whole, intersected with `regions`; for a lipped pins entry the last `lip` of
    the run is split to leave out the rabbet's air (`[inside face … lap plane]`), as the lap slab does.
  - `dovetailTagZone(b, d): Region` = `dovetailZone(b, d)` with `[J]` narrowed to `dovetailSpan(b, d)`; the refusal zones
    (`dovetailZone`, `dovetailZones`) unchanged.
  - `layoutKey` appends `plainMin=<v>`/`plainMax=<v>` only when present.

- [ ] **Step 1: Failing tests:**
  - A through drawer whose front drops 1/2" below its sides, standing on the floor: the checks report nothing. **Mutate:** drop the
    margin regions: it must report the drawer unsupported.
  - The same drawer, front 1" above: checks clean; the front's top plain band adds no support claim the even drawer lacked
    beyond its own wood (the contact regions lie inside the front's stock).
  - Callouts: on the taller front, no plain-band edge carries the `dovetail` tag; every even fixture's tags unchanged.
  - Cut-list lines for each margin form (Global Constraints), imperial and metric (Review Focus 4: 140/160 mm, 18 mm).
  - Bench: an uneven end and an even end of the same numbers are two drawings; each figure's height is the shared span.
  - Identity: every even fixture's line, contacts, tags and bench byte for byte unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(uneven): dovetail contacts, tags, line and bench key over the shared span`.

### Task 6: The store, and the keep and leave-alone sites pinned (chunk 1's close)

**Files:**
- Test: `src/store/store.dovetailCorners.test.ts`; `src/document/leanKeep.dovetails.test.ts`; `src/document/stretchPart.test.ts`
  (or the file that pins `dovetailsAcross`); `src/generate/joints/recipes.test.ts` (or the file that pins `dovetailedLeftAlone`).
- Modify: only if a pin fails.

- [ ] **Step 1: Tests:** the store's `dovetailCorners` on an uneven drawer: one undo entry; Undo restores every part `toEqual`
  before; Redo re-applies (Review Focus 3); refused while exploded and while gesturing. Refine keeps an uneven-dovetailed drawer
  whole; joinery leaves its size and place alone; Stretch along J refuses it; Duplicate and Group keep the margins.
- [ ] **Step 2: Run** `npx vitest run` (full) and `npm run build`. Expected: PASS. A failing pin is fixed in the code, never in the
  expectation, and reported.
- [ ] **Step 3: Commit** `test(uneven): store, Refine, joinery and stretch on an uneven dovetailed drawer`.

### Task 7: The proof — the box-joint recogniser's second pass (spec §4.3, chunk 2 first)

**Files:**
- Modify: `src/document/boxJoints.ts` (`notchCuts` gains `base = 0`; `FingerSet.span?`; `fingerSetAt`'s pass 2;
  `fingerSetZone` narrows `[J]` to `span` when present).
- Test: `src/document/boxJoints.test.ts` (new `describe('uneven: the recogniser …')`), `src/document/boxJoints.uneven.test.ts`
  (new, the family).

**Interfaces:**
- Produces:
  - `notchCuts(l, fingerAtMin, oddEnd, face, from, along, depth, ids, base = 0): Cut[]`: each `offset` is `base +` today's.
  - `FingerSet.span?: [number, number]` (Global Constraints); `fingerSetZone(b, set)` uses it on J.

- [ ] **Step 1: Failing tests:**
  - **The family:** a part `b` (any thickness, J size `H + below + above`) cut by `notchCuts(fingerLayout(H, w)!, false, oddEnd,
    …, base = below)` for every odd-count `(H, w)` in `{(5.25, 3/4), (4.5, 1/2), (5.5, 5/8), (140/25.4, 13/25.4)}` × `(below,
    above) ∈ {(0, 1/2), (1/2, 0), (1/2, 1), (0, w), (w, 0), (w, w), (0, 0.1), (2, 0.3)}` × both `oddEnd`s. The oracle is computed
    from the inputs, never from the code under test: when **finger-shaped** (`odd === w` and every non-zero margin is exactly `w`
    except at most one in `(0, 1.25w)`), `fingerSets(b)` has the planned `cutIds`, `depth` and notches, and its segments rebuild
    exactly the planned notch regions; otherwise it has `layout` equal to the plan's (`count`, `width`, `odd`, `length = H`),
    `span = [below, below + H]` (absent when both margins are 0), `fingerAtMin: false`, and the planned `cutIds`.
  - **Today's sets unchanged:** every existing recogniser fixture in `boxJoints.test.ts` reads `toEqual` as before, with no `span`
    key.
  - **Reclassification fixture:** a hand-made peelable pattern (odd count, plain wood both ends) reads as a set with `span`; an
    even-count pattern with plain wood past a notch reads as NO set.
  - **The builder check's case:** `(H, w) = (5.5, 3/4)` is even (`fingerLayout` count 8): pinned here as the input Task 8 refuses.
  - **Mutate:** (a) skip pass 2; (b) peel only the min end; (c) let pass 2 accept a remainder that ends in a finger; (d) cut Hi with
    a finger at its flush edge (`fingerAtMin: true`). Each must fail.
  - `fingerSetZone` of a set with `span` covers only the span on J.
- [ ] **Step 2: Run** `npx vitest run src/document/boxJoints.test.ts src/document/boxJoints.uneven.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** If the family shows a planned case that reads back wrong and is not finger-shaped, STOP and report:
  that is the spec's §4.3 claim failing, a human decision.
- [ ] **Step 4: Run** `npx vitest run src/document src/generate` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(uneven): the box-joint recogniser reads plain wood past an odd set`.

### Task 8: The box-joint planner on an uneven corner (spec §4.1, §4.2)

**Files:**
- Modify: `src/document/boxJoints.ts` (`boxKind`: `unevenCorners: true`, `planCorner`, `addAt`, `signature`; `boxJointPlan`'s
  notes); `src/document/boxJointText.ts` (`boxOddCount`, `boxOddCountAny`, `boxSwapKept`, the `staggered` and `plain` copy).
- Test: `src/document/boxJoints.test.ts` (new `describe('uneven: the planner …')`), `src/store/store.boxJoints.test.ts`.

**Interfaces:**
- Consumes: `Corner.uneven`, `unevenMargins`, `CornerPlan.plain` (Task 3); `notchCuts`' `base` (Task 7).
- Produces: `FingerCornerPlan` gains `base: [number, number]` (each side's part-local J offset: Hi's `plainMin`, Lo's `0`) and
  `swapKept: boolean`. On an uneven corner, `planCorner` refuses an even count (`boxOddCount` with `w′`, or `boxOddCountAny`), sets
  Hi `fingerAtMin: false` and Lo `true` (odd `N`: both ends), ignores `opts.swap`; `signature` appends `base` Shape-local
  (`flips.j`: the part's own other margin).

- [ ] **Step 1: Failing tests:**
  - A drawer (sides 5 1/4" tall, front 1/2" taller above, 3/4" fingers, N = 7): plans; recognising every planned part returns its
    planned layout and span (Task 7's oracle) — the front's set has `span`, the sides' have none; the two parts' notches are exact
    complements over the shared span (`expectPartition`'s box-joint twin in `boxJoints.test.ts`) and the plain band is the front's
    wood alone.
  - Selection order: front first and side first give equal plans.
  - Even count: `(5.5, 3/4)` refuses with `try 5/8" fingers.`; a metric `(140 mm, 12 mm)` with its `w′`; a case with no odd width
    down to 1/4" gives the fallback.
  - Swap on an uneven drawer: the phase is unchanged and the note is in the notes; on a mixed selection (one even corner, one
    uneven), the even corner swaps.
  - Re-plan in place: running again on an uneven drawer replaces the set (same notches), one undo entry (store test).
  - Staggered: `cornerStaggered` for box joints now.
  - Linked sides on an uneven drawer plan; linked fronts with different margins refuse with `boxLinkedDisagree`.
  - **Mutate:** let `planCorner` keep an even count (the recogniser test of the result must fail); let Swap apply (the phase test fails).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document src/store` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(uneven): box joint the corners on an uneven corner — odd counts, the taller part notched at both ends`.

### Task 9: Box-joint readers, and the keep sites pinned (spec §4.4, §5.1)

**Files:**
- Modify: `src/document/boxJointText.ts` (`fingerSetLine`).
- Test: `src/document/cutlist.test.ts` (box-joint lines), the diagram and drawing tests that cover `fingerNotes` and `box` tags,
  `src/generate/joints/fingerClaim.test.ts` (or the file pinning `claimFingerSets`), `src/document/leanKeep.test.ts`,
  `src/document/camJoint.test.ts` (the box-joints refusal).

- [ ] **Step 1: Failing tests:** the front's line with its span (imperial and metric, Review Focus 4); the sides' lines and every
  existing set's line byte for byte; the diagram's `fingerNotes` text the same line; no plain-band edge carries the `box` tag;
  Refine keeps an uneven box-jointed drawer whole and Repair claims its sets; joinery leaves it alone; the cam joint refuses it;
  Stretch along J refuses it.
- [ ] **Step 2: Run.** Expected: FAIL (the line); the pins may already pass.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` (full) and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(uneven): box-joint lines over the shared span; keep sites pinned`.

### Task 10: Records

**Files:** `CLAUDE.md`, `docs/invariants.md`, `docs/module-map.md`, `docs/versioning.md`, `docs/follow-ups.md`,
`docs/feature-gaps.md`, `docs/history.md`, the spec's status line.

- [ ] **Step 1:** Inv 61 in full in `docs/invariants.md` (the recogniser's pass 2; the restated inverse, spec §4.3's words; the
  uneven phase rule and the odd count, "the user's ruling 2026-11-01") and condensed in CLAUDE.md; inv 62 likewise (`plainMin`,
  `plainMax`, the second span source, the `plain` fault and its place in the order, Hi's roles, the uneven heights test); remove
  CLAUDE.md inv 62's "a flush front taller than its sides still refuses (fu 485)". Every PROHIBITION verbatim in both.
  CLAUDE.md's Versioning line (`CURRENT_VERSION` is **35**) and test count. Keep CLAUDE.md under 60000 bytes (`wc -c`).
- [ ] **Step 2:** `docs/follow-ups.md`: fu 485 closed (its last `**Status:**` line); fu 556's "schema 35 now" → 36; new entries
  from spec §11 numbered from 646, each with a `**Status:**` line; the indexes at the top updated. `docs/feature-gaps.md`'s
  dovetails row. `docs/module-map.md` for every file whose role changed. `docs/history.md`'s narrative.
- [ ] **Step 3: Run** `npm run build` and `npx vitest run`. Expected: PASS.
- [ ] **Step 4: Commit** `docs: uneven corners records (invs 61, 62, schema 35, fu 485 closed)`.

### Task 11: Browser verification (dev server, the user's Chrome over the tunnel; the user watches)

**Files:** `docs/browser-verification-uneven-corners.md` (new).

- [ ] **Step 1:** `npm run dev -- --port 5199` on the merged tree. Through claude-in-chrome in the user's Chrome, in NEW test
  projects (left in place; never `localStorage.clear()`):
  1. A drawer, front 1" above its sides: Dovetail the corners (Half-blind); the viewport shows the sockets over the sides' height
     and the plain wood above; the note's plain line.
  2. The same with the front 1/2" below and 1" above; the design check is clean on the floor.
  3. Lipped, Ends only, on a taller front: the end rabbet runs the whole height. `Ends and top` refuses with its sentence.
  4. Through with the sides taller (Swap): the plain wood on the side.
  5. Box joint the corners, `3/4"` fingers on 5 1/4" sides, front 1/2" taller: fingers over the sides' height, the front's top
     notch housing the side's finger.
  6. The same at 5 1/2": the odd-count refusal suggesting 5/8".
  7. The cut list's lines for 1 and 5; Plans: the callout tags stop at the shared span.
  8. Undo and Redo of 1 and 5.
  9. A metric project: 1 again in mm.
  Record each as PASS / FAIL / by eye in the file.
- [ ] **Step 2: Commit** `docs: uneven corners browser verification`.
