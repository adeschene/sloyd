# Loose aprons in an assembly placed more than once — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add apron's Loose tenon joint plans between legs inside an assembly placed more than once, and inside one placed off the origin.

**Architecture:** `loosePlan` (`src/document/aprons.ts`) loses the copy refusal, inserts the apron at its WORLD placement, and skips parts new
in the trial. THE planner is unchanged.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-sloyd-apron-loose-copies-design.md`

## Global Constraints

- No schema change; THE loose planner (`looseTenonPlan`) unchanged (inv 71); unlinked legs at the root byte for byte as before.
- `legRefusal` stays the first leg check (containers, mirrored placement).

## Review Focus

- A placement turned 180 or 270 (the apron reversed along its run in that copy): Fit through the plain placement keeps the document.
- Copied legs that are also Shape users: the linked branch's union write, inserted at world.
- A copy mirrored while the selected one is plain: its apron and mortises reflect (flag flips); joints recognised in both.
- Adding through the SECOND placement: the same document as through the first, but for names and ids.
- Root-level legs: unchanged (the existing `apronLoose.test.ts` suite).

---

### Task 1: Lift the copy refusal, insert at world, skip new parts

**Files:**
- Modify: `src/document/aprons.ts` (`loosePlan`: the `copied` refusal; `insertItems(doc, container, …)` for `base` and for `apron`; the
  two `before.get(b.id)!` note filters and the union fault loop)
- Modify: `src/document/apronText.ts` (remove `apronLooseLinked`), `src/document/apronLoose.test.ts`
- Fixture: `src/document/apronLooseFixture.ts` `placedTwiceTableDocument(rot2 = 0, mirrored = false, linked = false)` (defaults keep
  today's callers)

- [ ] **Step 1: Failing tests** in `apronLoose.test.ts`, describe `fu 931: an assembly placed more than once`:
  - for rot 0/90/180/270 × mirrored × linked, through `i1`: all four aprons plan; `looseTenonJoints` count 16; fault-free; 0 strays;
    Fit on each `i1` apron writes nothing (`applyRefit` equal).
  - through `i2` (x 60) unmirrored: four aprons, 16 joints; through `i2` mirrored: `apronMirrored(...)`.
  - a definition placed ONCE at x 60: Front left – Front right plans; the apron's world min x equals the one at the origin + 60.
  - replace the "placed twice refuses" test.
- [ ] **Step 2:** run, expect red (refusal; `wouldn't sit flat`).
- [ ] **Step 3:** implement (spec §Design 1–3); `insertAtWorld(doc, container, board): SloydDocument` local to `aprons.ts` (insert, then
  `mapWorld` sets `{ ...board, id: joinPath(container, board.id) }`).
- [ ] **Step 4:** `npx vitest run src/document/apronLoose.test.ts src/document/aprons.test.ts` green; mutate (restore the refusal; the
  local insert): new pins red.
- [ ] **Step 5:** full suite, `npm run build`; commit.

### Task 2: Docs and browser check

- [ ] inv 66 (full and condensed): "a definition copy refuses" becomes the copies rule; `docs/follow-ups.md` fu 931 status; module map;
  CLAUDE.md test count and NEXT.
- [ ] Dev-server check through the store's `addApron` (placed-twice table; an off-origin assembly); record in
  `docs/browser-verification-apron-loose-copies.md`; commit.
