# Drawbore pins on the part diagram (fu 1105) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every drawn drawbore pin bore (`pinHoles`) appears on its part's cut-list diagram as a hole row's bore does, opening its entry face's view.

**Architecture:** `buildDiagrams` (`src/document/diagram.ts`) gains a second source of hole instances: `pinHoles(stored)`, grouped per `pin:<id>` row with a synthetic `{ id, face: h.axis, from: h.dir > 0 ? 'min' : 'max' }` key. The entry-view pass, the circle loop and the depth-box loop iterate rows ∪ pin groups; pins never `mark` (no hole note).

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-sloyd-diagram-pins-design.md`

## Global Constraints

- No schema change, no new words or labels; `holeNotes` unchanged for every part.
- A part with no pinned rect tenon or pinned mortise: `pinHoles` is not called, diagram byte-identical (same views, order, keys).
- A pin never enters `board.holes` or any fault reader (inv 50, inv 67; `drawbore.ts`).
- Pins open their entry views AFTER the hole rows' and the mortises' (existing views keep their order).

## Review Focus

1. A pin on a MITRED tenon end: must draw a plain circle/box, not a slid `cutEntry` ellipse (its mouth is on the cheek, in the stock). Test in Task 1.
2. A pinned part that also has hole rows: `holeNotes` lists the rows only, in stored order. Test in Task 1.
3. A corner leg with two pinned mortises on different faces: each pin opens its own face's view. Test in Task 1.
4. A ROUND-ended tenon's pin: no `open` flag (`openNotch` false). Test in Task 1.
5. A faulted pin (e.g. `leaves-tenon`) and a pinned tenon that does not build: nothing drawn, no view opened by it. Test in Task 1.

---

### Task 1: pins drawn in `buildDiagrams`

**Files:**
- Modify: `src/document/diagram.ts` (`buildDiagrams`: the entry-view pass after the mortises loop; the circle loop; the depth-box loop)
- Test: `src/document/diagramPins.test.ts` (new)

**Interfaces:**
- Consumes: `pinHoles(b: Board): Hole[]` from `./drawbore` (row `pin:<feature id>`, index 0/1).
- Produces: `DiagramView.holes` / `holeSides` entries with `row: 'pin:<id>'`; no type change.

Fixtures (from `drawborePins.test.ts`): apron 10 × 3 × 3/4, `TENON` (max end, length 1, width 2 at inset 0.5, thickness 1/4 at inset 1/4, shoulder x 9) with `{ pinDiameter: 0.25, pinAt: 0.5 }` → bore centre (9.5, 1.5, 0.25), axis thickness, dir +1, through, depth 1/4. Leg 20 × 1.5 × 1.5, `MORTISE` (width-min face, station 10, across thickness) with `{ pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' }` → axis thickness, entry `thickness|min`.

- [ ] **Step 1: Write the failing tests**
  - `tenon pin: a circle on thickness|min at (9.5, 1.5) r 1/8, row 'pin:t' index 0`; and a box in the end view (`length|max`) spanning thickness [0.25, 0.5], bottomAt null (through).
  - `mortise pin opens thickness|min`: the leg without the pin has no `thickness|min` view; with it, the view exists, last in order, and holds one circle row `pin:m`; `width|min` holds a depth box (axis along thickness, the 0..1.5 through span).
  - `a pair draws two circles` (`pinSpacing: 0.75` on the leg): indexes 0 and 1, centres 0.75 apart along length.
  - `a stopped mortise pin` (`pinDepth: 1`): side box `bottomAt` set, through false.
  - Review Focus 1–5 as listed above (mitred: `angleCuts` miter at the tenon's end as in `diagramRectTenon.test.ts`; assert no `rx`).
  - `unpinned part unchanged`: `buildDiagrams` of an unpinned apron/leg deep-equals the result with the module's pin path bypassed — assert no `pin:` row anywhere and the views' keys equal those before (hard-coded list).
- [ ] **Step 2: Run** `npx vitest run src/document/diagramPins.test.ts` — expected FAIL (no pin rows).
- [ ] **Step 3: Implement** in `buildDiagrams`: gate on `stored.rectTenons?.some(t => t.pinDiameter !== undefined) || mortisesOf(stored).some(m => m.pinDiameter !== undefined)`; `pins = pinHoles(stored)` grouped by row; after the mortises loop `ensure(face, from)` per group; extend both instance loops to the groups (key `{ id, face, from }` in place of `r`), skipping `mark`.
- [ ] **Step 4: Run** the new file, then `npx vitest run src/document/diagram` (all diagram suites) and `src/document/drawborePins.test.ts` — PASS.
- [ ] **Step 5: Mutate**: drop the entry-view `ensure` (mortise-view test red); drop the gate's mortise half (mortise tests red); let pins `mark` (Review Focus 2 red). Restore.
- [ ] **Step 6: Commit** (explicit paths).

### Task 2: records, build, browser

- [ ] `npm run build` clean; full suite in a detached worktree (memory: run-full-suite-in-a-worktree).
- [ ] `docs/module-map.md` diagram.ts entry: pins drawn from `pinHoles`; `docs/invariants.md`, condensed and CLAUDE.md inv 50 unchanged (pins still ride `partGeometry().holes` only for the model; the diagram reads `pinHoles`, the ONE gather) — add a clause to inv 67's full text only if review says so.
- [ ] Browser on dev (user's Chrome, localhost:5199): a drawbored apron/leg project (duplicate, never the user's originals) — the leg's cut-list diagram shows the pin's own face view with its circle(s), the apron's thickness view its pin circle; record in `docs/browser-verification-diagram-pins.md`.
- [ ] fu 1105 Status line (in its entry), commit.
