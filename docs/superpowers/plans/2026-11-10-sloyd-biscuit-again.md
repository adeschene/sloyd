# Biscuit again and Remove biscuits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-plan already-biscuited joints (Biscuit again) and clear them (Remove biscuits), each in one undo entry, in both biscuit panels.

**Architecture:** Both planners (`biscuitPlan`, `buttBiscuitPlan` in `src/document/biscuits.ts`) gain one optional argument that restricts them to chosen joints at per-joint sizes. Again is a pure planner per kind over that argument (the butt one a fixed point that keeps skipped joints' old slots). Remove is a pure planner that reads slots and the recogniser, not the finders. One shared-storage pre-check refuses a write that would reach an unselected Shape user or definition copy. Store actions and panel buttons sit on top.

**Tech Stack:** TypeScript, Vitest, React panels. `npm test` (no typecheck); `npm run build` is the typecheck gate.

**Spec:** `docs/superpowers/specs/2026-11-10-sloyd-biscuit-again-design.md` — read it whole first (it carries the builder check's rulings), then CLAUDE.md invariants 45, 46, 55, 68, 70.

## Global Constraints

- No schema change; nothing new is stored. A document nobody uses these on is byte for byte as before; every existing test passes UNEDITED.
- Slot lists are written ONLY through `withMiterSlots` / `withBiscuitSlots` (inv 68, 70); world edits are written back through `writePlanned` (keepWorld, inv 46).
- Every refusal is decided before ANY mutation; each action is ONE undo entry; the planners' recogniser ASSERTION runs on every Again result.
- Size Auto in Again = each joint's kept size (the largest of its old slots), never stepping down; Count Auto re-counts (spec C1, C2).
- Each panel acts on its own kind: miter biscuit slots (`isBiscuitSlot`) in Biscuit the miters, face slots in Biscuit the joints (C4). Never touch spline slots, kerfs, bores.
- Copy drafts (exact, for the next copy review):
  - `Nothing to biscuit again: none of these joints has biscuit slots.`
  - `Nothing to remove: none of these parts has biscuit slots.`
  - `These corners have different biscuit sizes — pick a Size to biscuit them again.`
  - `<Part> is linked to <other part>, which isn't selected — select it too.`
  - skip tail: ` — its old biscuits are kept.` (appended to the skip reason of a butt joint Again could not place)
  - buttons `Biscuit again`, `Remove biscuits`; beside them `N biscuit slot(s)`; Remove's note `Removed N biscuit slot(s).`
- Tests first with a real RED; mutate every test justified by an ordering, a refusal or a "keeps" property (CLAUDE.md).

## Review Focus

1. A stile shared by two butt joints where Again re-plans one and must keep the other's old slots: the new slots are fault-checked WITH the kept ones present — Task 2.
2. Selecting ONE part of a carcase and pressing Remove biscuits in Biscuit the joints clears the partner parts' halves too — Task 3.
3. A Shape whose other user is not selected: both actions refuse, naming it, nothing changes — Tasks 1 (helper), 2, 3.
4. Again on a joint whose kept FF slots are still valid after an unrelated edit (nothing resized): the result is identical slots (ids may differ), not a skip — Task 2.
5. The main buttons still refuse/skip biscuited joints exactly as today — Task 4 (panel) and every existing test unedited.

---

### Task 1: Restrict the planners; the contact predicate; the shared-storage check

**Files:** Modify `src/document/biscuits.ts`; Test: create `src/document/biscuits.restrict.test.ts`.

**Interfaces — Produces:**
- `export interface PlanScope { only: (sides: readonly string[]) => boolean; sizeFor?: (sides: readonly string[]) => BiscuitSize | null }` — `sides` is the joint's two world part ids in the finder's side order, plus (for a miter corner) nothing else; builder may pass a richer key if both ids are ambiguous (two contacts between the same two parts): then use the finder's joint object and say so in the report.
- `biscuitPlan(doc, ids, f, scope?: PlanScope)` and `buttBiscuitPlan(doc, ids, f, scope?: PlanScope)`: with `scope`, the finder's joints are filtered by `only` right after the finder (before the "already" checks), and `sizeFor(joint) ?? f.size` is that joint's size (miters: every kept joint's `sizeFor` must agree, else the mixed-size refusal; the butt planner tries `[sizeFor]` alone when given, else its normal list). Without `scope`: byte for byte today's behaviour.
- `export function faceSlotsInContact(side: FaceSide): BiscuitSlot[]` — the slots `faceBlocked`'s first clause finds; `faceBlocked` reads it.
- `export function sharedOutsideSelection(doc: SloydDocument, written: readonly string[], selected: readonly string[]): { part: string; other: string } | null` — for each written world part id, any OTHER world part sharing its stored slot list (same Shape, or the same storage target per `storageKey`) that is not in `selected`; display names.

- [ ] **Step 1: Failing tests** — restriction: a selection with a biscuited butt joint and a never-biscuited one, `scope.only` picking the first: only it is planned; a miter selection with a splined corner and a plain one, `only` picking the plain: no refusal; `sizeFor` returning `'FF'` plans FF for that joint while `f.size` is null; without scope, the same documents give today's results (compare `JSON.stringify` of the plan's parts to a call without the argument). `faceSlotsInContact` returns exactly the slot inside the rectangle, not one beside it. `sharedOutsideSelection`: a Shape of two users with one selected → names the other; both selected → null; a definition with two instances, one selected → names the other.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.restrict.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/document` — PASS, existing tests unedited; `npm run build` clean.
- [ ] **Step 5: Mutate** (drop the `only` filter — the restriction tests RED); revert; commit `feat(fu 836, 852): the planners take a scope`.

### Task 2: Biscuit again (both kinds)

**Files:** Modify `src/document/biscuits.ts` (or create `src/document/biscuitAgain.ts` if `biscuits.ts` passes ~1100 lines — builder's choice, one module); `src/document/biscuitText.ts` (the Again copy); Test: create `src/document/biscuits.again.test.ts`.

**Interfaces — Produces:**
- `biscuitAgainPlan(doc, ids, f): BiscuitPlan | string` — spec §4 for miters: biscuited corners (§3), the trial without their old miter biscuit slots, `biscuitPlan(trial, ids, f, scope)`; refusals per spec; the result's `parts` are the FULL new boards relative to the ORIGINAL doc (so `applyBiscuits(doc, plan)` writes removal and plan in one edit).
- `buttAgainPlan(doc, ids, f): ButtPlan | string` — spec §4 for butt joints with the fixed point (step 5); `skipped` reasons carry the tail; `applyButtBiscuits(doc, plan)` writes it in one edit.
- Both run `sharedOutsideSelection` before planning and refuse with its sentence.

- [ ] **Step 1: Failing tests** (fixtures: `biscuits.butt.test.ts`' `pair(w)` face frame and carcase fixtures; `splineFixtures` frames):
  - butt: a 2 1/2" rail biscuited (#0), then made 3" wide (the rail's width and position edited so it still butts the stile): Again at Auto → old slots gone, new #0 slots centred on the 3" run, count per Auto, every slot fault-free (`biscuitSlotFaults`), `biscuitJoints` one face pair per slot; typed `#20` → #20.
  - butt FF kept: a 1 1/2" rail biscuited at FF, Again at Auto → FF again (not skipped).
  - butt fixed point: a stile with two rails biscuited; one rail made too narrow for its kept size: that joint skipped with ` — its old biscuits are kept.`, its old slots still on the stile and rail unchanged; the other joint re-planned; its new slots confirmed with the kept ones present (assert `biscuitSlotFaults` clean on the stile's final list).
  - butt contact with another feature (a bore in the contact): skipped `already joined` + tail, slots kept.
  - miter: a biscuited 45° frame, Again with typed Count 2 → two per corner; Auto → same size; mixed kept sizes → the mixed refusal; a corner with a spline at an end → refuses as today; (the resize case only if the builder finds a resize that keeps the corner found — spec §7; report what was tried).
  - nothing biscuited → `Nothing to biscuit again…`; a Shape user whose sharer is unselected → the linked refusal; nothing mutated in every refusal (same object).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run src/document`; `npm run build`.
- [ ] **Step 5: Mutate**: (a) one pass instead of the fixed point — the kept-slots test RED; (b) Auto re-chooses instead of keeping — the FF-kept test RED. Revert; commit `feat(fu 836, 852): Biscuit again`.

### Task 3: Remove biscuits

**Files:** Modify `src/document/biscuits.ts` (or the Task 2 module); `src/document/biscuitText.ts`; Test: create `src/document/biscuits.remove.test.ts`.

**Interfaces — Produces:** `removeBiscuitsPlan(doc, ids, kind: 'miter' | 'face'): { parts: Map<string, Board>; slots: number } | string` — spec §5; `applyRemoveBiscuits(doc, plan)` (writePlanned).

- [ ] **Step 1: Failing tests**: a biscuited carcase, ONE side selected, kind `'face'`: that side's slots and every partner's slot gone; the `#… biscuits` type kept; spline slots and bores untouched; kind `'miter'` on a biscuited frame: all biscuit miter slots of the selected parts and partners gone, a spline slot on another end kept; a leaning or compound-mitered part's biscuit slot removable (no finder); an unpaired slot on a selected part removed; nothing → `Nothing to remove…`; the shared-storage refusal; a mirrored instance's slots removed and written back (the stored slots gone).
- [ ] **Steps 2–4** as Task 2. **Step 5: Mutate** (skip partners — the one-side test RED); commit `feat(fu 836, 852): Remove biscuits`.

### Task 4: Store, panels, records

**Files:** `src/store/store.ts` (`biscuitMitersAgain(ids, f)`, `biscuitButtsAgain(ids, f)`, `removeBiscuits(ids, kind)`: each decides via its planner before `edit()`, ONE `edit()`, `judgeHeld()` after, refused while exploded or gesturing, the same return shapes as `biscuitMiters`/`biscuitButts`); `src/panels/BiscuitMiters.tsx`, `src/panels/BiscuitJoints.tsx` (the two buttons and the count, spec §6); tests: `src/store/store.biscuitAgain.test.ts` (one undo entry each; undo restores exactly; refusals leave the doc the same object, no undo entry), the two panels' tests (buttons shown only with a slot of the kind selected; clicking calls the action; the main button unchanged). Records: invariants 68/70 full + condensed (one clause each: Again and Remove, their ONE homes, C9's refusal), `docs/module-map.md`, `docs/follow-ups.md` (836, 852 closed — built, not merged; 771, 806, 818 note the scope argument exists; the next free number for anything new is 862), CLAUDE.md count and NEXT line, `docs/browser-verification-biscuit-again.md` from spec §7 (NOT RUN).

- [ ] Steps: failing store and panel tests → implement → `npm run build` and the full `npm test` (timing guards: re-run alone) → update the test count → commit `feat(fu 836, 852): Biscuit again and Remove biscuits in the panels` and `docs(fu 836, 852): records, browser check doc`.
