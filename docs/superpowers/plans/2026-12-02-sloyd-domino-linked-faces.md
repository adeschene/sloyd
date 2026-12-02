# Domino corners on linked legs (face rule) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Add apron's linked legs take Domino aprons in any order: a Domino entering a leg's `thickness` face is offset up by the clearing step.
**Architecture:** `looseTenonPlan.ts`: `LooseOpts.offsetFaces` (world ids); after step 6 a FIXED per-joint shift (`fixedShift`, never cleared by a skip) for every joint with a Domino entry on an offset face; the corner loop's reset reads `shift ?? fixedShift`; `dominoSkip` treats a fixed-shift joint as already shifted and tests `linked` first. `aprons.ts` passes its Shape-user legs as `offsetFaces`.
**Spec:** `docs/superpowers/specs/2026-12-02-sloyd-domino-linked-faces-design.md`

## Global Constraints
- No schema; unlinked and shop-made byte for byte; nothing stored moves; Loose tenon the joints unchanged (no caller passes `offsetFaces`).
- `s = ceilGrid(W + TOUCH)`, direction fu 932 M3's tie rule; outside `runBounds` → skip, `dominoLinkedNoRoom(part)` (draft).

## Review Focus
1. Every add order on both fixtures (24 each): 8 joints, identical leg mortises. 2. A narrow apron on a thickness face: the new sentence, nothing written. 3. A face-offset joint meeting something else on the leg: `dominoLinkedMeet` words. 4. A skip elsewhere does not drop the face offset. 5. Fit keeps the offset.

### Task 1: the face rule (planner + Add apron), tests in `apronLoose.test.ts`
- [ ] Tests: both fixtures × 24 orders (8 joints, same signature); turn-0 numbers (width faces y 26.5, thickness 27.3125); quarter-turned one end each; one apron only on a thickness face offset; 2" apron refusal sentence; Fit keeps it. Run: FAIL.
- [ ] Implement as Architecture. Run: PASS. Mutate: width instead of thickness; drop side B; drop the bound; clear `fixedShift` on skip.
- [ ] Commit.
### Task 2: docs (inv 71 full + condensed, fu 936 closed, new fu copy review + direct-path follow-up + head-on record), full suite, build, browser check (quarter-turned linked Domino table, four Adds), final review.
