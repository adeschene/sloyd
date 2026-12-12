# Add false front (fu 641) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Select a drawer box's front and add a sized false front over its outside face, optionally screwed on, in one undo entry.

**Architecture:** A pure planner `src/document/falseFront.ts` decides the outside face (the section's gate) and builds the
plan: the new world part, the front's new hole rows and hardware links, and a new `Screw` type if needed. The store's
`addFalseFront` checks and writes it in one `edit()` the way `addApron` does (`insertItems` then `mapWorld` at the WORLD
placement, fu 931). A React section `src/panels/FalseFront.tsx` in Properties drives it. Words live in `falseFrontText.ts`.

**Tech Stack:** TypeScript, React, Zustand, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-12-sloyd-false-front-design.md`

## Global Constraints

- No schema change; nothing new stored (inv 55: the screw count is a link, `count: 1` per hole of a row, never a product).
- Every edit through `treeEdit.ts` (inv 46); one undo entry; the new part selected afterwards (as `addApron`'s `() => [at]`).
- Lengths a person reads or types go through `units/length.ts` with the document's `Units` (inv 52).
- Defaults: `Overlap at the sides` 1/2"; `Overlap at top and bottom` 1/2"; `Thickness` 3/4"; `Screw it on (4 screws)` on.
- Screws: 2 rows × 2 holes, diameter 3/16", `depth: 'through'`, from the INSIDE face; stations 1-1/2" from each end of the
  front's horizontal dimension; rows inset 1-1/4" from the bottom and from the top. Too small: under 3" long or 2-1/2" high.
- The `Screw` type: the project's type named exactly `Screw` that carries no marker (`dowel`, `biscuit`, `domino`, `cam`);
  else a new `{ name: uniqueName('Screw', types), packSize: 100, pricePerPack: null }`.
- Name `False front` through `uniqueName` among the front's container's boards and instances; material the front's; grain
  along the horizontal.
- The new export guard (`src/exports.test.ts`) must be green at the END of each task: export only what a production module imports.

## Review Focus

- A drawer resting on the floor: the bottom overlap puts the false front below y = 0; the add still works (the design check
  says what it says; the user positions the drawer). Test: Task 1, "a drawer on the floor still plans".
- A front already carrying a false front: parts now touch both faces, so the section hides (no second false front stacked).
  Test: Task 1, "hides once a false front is on".
- A front in an assembly placed off the origin: the false front lands at the WORLD place (fu 931's bug class). Test: Task 2.
- A front that is a Shape user (link): screws refused (its holes are every link-mate's); unticked, the false front adds.
  Test: Task 1.
- Two typings in a field: a typed metric overlap `12mm` in an imperial project parses as 12 mm (the document's `parseLength`).
  Test: Task 2.

---

### Task 1: The planner and its words

**Files:**
- Create: `src/document/falseFront.ts`, `src/document/falseFrontText.ts`
- Test: `src/document/falseFront.test.ts`

**Interfaces:**
- Produces:
  - `export interface FalseFrontOptions { sides: number; ends: number; thickness: number; screws: boolean }` (`ends` = top and
    bottom overlap, inches).
  - `export interface FalseFrontFace { id: string; axis: 0 | 2; outside: 1 | -1; box: { min: V3; max: V3 } }`: the front's world
    thickness axis (x or z), the outward sign, and the BOX outline: the world bounds union of the front and every part touching it.
  - `export function falseFrontFace(doc: SloydDocument, id: string): FalseFrontFace | null`: the gate (null = hide).
  - `export interface FalseFrontPlan { part: Board; container: string | null; holes: HoleRow[] | null; hardware: HardwareUse[] | null; newType: HardwareType | null }`
    (`holes`/`hardware` are the FRONT's full new lists in its own frame, null when unscrewed).
  - `export function falseFrontPlan(doc: SloydDocument, id: string, o: FalseFrontOptions): FalseFrontPlan | string`.
  - `falseFrontText.ts`: `FF_OVERLAP_INVALID`, `FF_THICKNESS_INVALID`, `FF_TOO_SMALL`, `ffOverlaps(part: string)`,
    `ffShared(front: string)`, `ffMirrored(front: string)`, `ffScrewFault(front: string, words: string)`.

**Rulings carried from the spec (record in the ledger):** the size is the BOX outline in the face plane, not the front alone.
The spec says "the front plus the overlaps", but the user chose "from the box", and fu 516's overlay is 14 wide over a 13"
box whose front is 12 between the sides. Amend the spec (build).

- [ ] **Step 1: Write the failing tests** in `src/document/falseFront.test.ts`. The fixture is `rawDrawer` from
  `designCheck.dovetails.test.ts:235`, raised 1" (`position[1] + 1`), half-blind front by `dovetailPlan` as `build('half-blind')`
  there. Copy it into this test file; do not import a test file. Tests:
  - `the gate: the drawer's front is a false-front face, outward -z, the box 0..13 × 1..7`: `falseFrontFace(doc,'f')`
    toMatchObject `{ axis: 2, outside: -1 }`; the box min x 0, max x 13, min y 1, max y 7, min z 0.
  - `the gate hides a lying part, a part touching nothing, a leaning part, and a side (touched on both faces)`: null for the
    bottom laid flat, for a lone board, for `f` with a lean, and for `l`.
  - `hides once a false front is on`: after applying a plan, `falseFrontFace(doc,'f')` is null.
  - `plans a 14 × 7 × 3/4 false front 1/2" past the box, on the outside face`: the part's world bounds are x -0.5..13.5,
    y 0.5..7.5, z -0.75..0. Its name is `False front`, its material `f`'s, and `checkDesign(flat(after), NO_LIMITS)` is `[]`.
  - `four screws: two through rows from the inside, linked to a new Screw type`: `holes` has 2 rows, each `{ face: 'thickness',
    depth: 'through', diameter: 3/16, count: 2, station: 1.5, along: 'length' }` with insets 1.25 from each side, entering
    the face toward +z. `hardware` links each row `{ count: 1, row }`. `newType.name` is `Screw`, pack 100.
    `hardwareTotals(after)` gives Screw 4.
  - `reuses the project's Screw type; a marked one is not a Screw`: the existing id is reused; a type named `Screw` with a
    `dowel` marker is not.
  - `refusals`: negative or NaN overlap gives `FF_OVERLAP_INVALID`; thickness 0 gives `FF_THICKNESS_INVALID`; a front 2" high
    gives `FF_TOO_SMALL`, and the same front with `screws: false` plans; a part where the false front would go gives
    `ffOverlaps('<its name>')`.
  - `a Shape-user front refuses screws, adds without them`: `ffShared('Front')`; with `screws: false`, a plan.
  - `a drawer on the floor still plans` (unraised fixture): a plan whose part's min y is -0.5.

- [ ] **Step 2: Run** `npx vitest run src/document/falseFront.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `falseFront.ts` and `falseFrontText.ts`:
  - Gate:
    - Hide when the part `leans`, its rotation is not a multiple of 90, or its world thickness axis is y.
    - Touching parts are other world parts whose `partBounds` meet the front's grown by `TOUCH`.
    - Each touching part's bounds centre along the axis lies on one side of the front's centre, and none on the other. The outside
      is the empty side. With no touching part, hide.
  - Plan:
    - Refuse in this order: options, then mirrored container (as `legRefusal`), then screws (shared, too small, `holeFaults` via
      `holeFaultText`), then overlap (`addedOverlaps` on a trial doc built with `insertAtWorld`'s pattern).
    - The part: `createBoard` with posture `on-edge`. Its turn is such that thickness lies on the face axis and length on the
      horizontal one. Use `length` and `width` from the box outline plus the overlaps, and `grain: 'length'`.
    - Hole rows: in the front's own frame. Map the world inside face and the horizontal and vertical axes through `axisFrame`.
  - Every string goes in `falseFrontText.ts`. It imports nothing from `units` unless a string carries a length.

- [ ] **Step 4: Run** `npx vitest run src/document/falseFront.test.ts src/layers.test.ts`. Expected: PASS. The exports guard
  stays red until Task 2 (ruled; record it).

- [ ] **Step 5: Mutate.** For each of these, check that a test fails, then restore:
  - the outward sign flipped;
  - the box as the front alone;
  - the screw inset 1-1/4" → 1";
  - the marked-type filter dropped;
  - the shared refusal dropped.
  Commit `fu 641: the false-front planner`.

### Task 2: The store action and the Properties section

**Files:**
- Modify: `src/store/store.ts` (beside `addApron`), `src/panels/Properties.tsx` (after `SplineMiters`)
- Create: `src/panels/FalseFront.tsx`
- Test: `src/store/store.falseFront.test.ts`, `src/panels/FalseFront.test.tsx`

**Interfaces:**
- Consumes: Task 1's `falseFrontFace`, `falseFrontPlan`, `FalseFrontOptions`, `FalseFrontPlan`.
- Produces: store `addFalseFront: (id: string, o: FalseFrontOptions) => string | null` (null = added; else the refusal).
  `FalseFront({ id }: { id: string })`.

- [ ] **Step 1: Write the failing tests.**
  - Store:
    - `adds the part, the holes, the links and the Screw type in ONE undo entry, and selects the part`: after one `undo()`,
      the doc equals the doc before.
    - `in an assembly placed off the origin, the part lands at the world place`: wrap the drawer in an instance at [10,0,5];
      the world bounds are as in Task 1's test, shifted by it.
    - `a refusal writes nothing`.
  - Panel:
    - `shows only for a false-front face`: the heading `False front` for `f`, nothing for `l`.
    - `the defaults: 1/2", 1/2", 3/4", Screw it on (4 screws) ticked`.
    - `Add false front adds and selects it`.
    - `a refusal shows as an alert and Add stays usable after a field change`.
    - `a metric typing: 12mm in an imperial project`: the store is called with `sides` 12/25.4.

- [ ] **Step 2: Run** them. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - The store mirrors `addApron`: `readOnly`/`gesturing` guards, the plan before `edit()`, `insertItems` then `mapWorld` (part at
    its world placement; the front's `holes`/`hardware` set), `newType` appended, select `[at]`, then `judgeHeld()`.
  - The panel takes the fields, `parseLength` with the doc's units, the checkbox, and an Add button `Add false front`. The
    refusal shows as `role="alert"`, cleared by a field change.
  - Mount it in Properties for exactly one selected part when `falseFrontFace` is non-null.

- [ ] **Step 4: Run** the two files, `src/exports.test.ts`, `src/layers.test.ts`, then `npm run build`. Expected: all PASS, build 0.

- [ ] **Step 5: Mutate.** For each of these, check that a test fails:
  - the world placement replaced by the local one;
  - `newType` not appended;
  - the alert not cleared.
  Commit `fu 641: Add false front in Properties`.

### Task 3: Docs, suite, browser check

- [ ] `docs/module-map.md`: entries for the four new files, and `falseFrontText.ts` in the `→ units` list if it gained the edge.
- [ ] `docs/follow-ups.md`:
  - fu 641's Status: BUILT, on branch.
  - A copy-review entry with every new string.
  - Spec amendments (box outline).
- [ ] Full `npm test` (re-run the timing guards alone if they are the only reds); `npm run build`.
- [ ] Browser check on dev `localhost:5199` (a DUPLICATE of a dovetailed drawer project). Record it in
  `docs/browser-verification-false-front.md`:
  - the section shows on the front only;
  - Add places the part and selects it, one Undo removes all of it;
  - Buying lists 4 screws;
  - a refusal shows;
  - no console errors.
