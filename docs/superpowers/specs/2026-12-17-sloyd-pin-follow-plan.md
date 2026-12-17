# Sloyd — pins follow the leg (fu 1113) — plan

Spec: `2026-12-17-sloyd-pin-follow-design.md` (APPROVED with P5 (A)). Branch `pin-follow-1113`. Built inline (one pure function
and one call site; no subagents).

## Task 1 — `followPins` (pure, `src/document/roundPinPlan.ts`)

`export function followPins(before: SloydDocument, after: SloydDocument, legIds: Iterable<string>): SloydDocument`

- Every round-tenon joint of `before` (`tenonJoints(flatDocument(before))`, indices into `worldParts(before)`) whose tenon part's
  id is in `legIds` and which reads `pinned` or `drawbored` there (P2).
- Skip it when, in the CURRENT document (the follow's result so far), the same joint (tenon part id, tenon id, socket part id,
  row id) still reads as before: unbroken, or already re-pinned with an earlier joint's closure (P3).
- `spec` = `currentRoundPin(before, legId, tenonId)` (P3). `roundPinPlan(doc, legId, tenonId, spec)`; on a refusal of a STOPPED
  spec, once more with `depth` = that side's `stoppedLength` from `roundPinSides(doc, …, spec)` (undefined: through) (P4).
- A document result replaces `doc`; null or a refusal leaves it (P5 (A)). Returns `doc` (the SAME `after` when nothing was
  re-pinned: inv 4).

Tests first (`src/document/pinFollow.test.ts`), spec tests 1–5 at the document level through the store's `setLean` and
`updateBoard`, and 6–7 (gesture, Clear) through the store. Each mutated: drop the call; drop the fallback; re-pin a
before-misaligned joint.

## Task 2 — the call (`src/store/store.ts`, `followLegs`)

After the socket re-bores: `return followPins(before, doc, edited.keys())`. Update `followLegs`' doc comment.

## Task 3 — records

`docs/module-map.md` (roundPinPlan's entry), inv 58 full/condensed/CLAUDE.md line if its text names who writes pins (it says the
writer is `setRoundPin`: add "and the leg follow re-pins through it, fu 1113"), `docs/follow-ups.md` (1113 status; the non-goals
as new entries: turns/moves, seat edits), `docs/rounds.md` at deploy.

## Task 4 — gates

`npm run build`; the full suite in a detached worktree; the browser check (spec's last section) on a duplicate of the staked
stool; then ask for merge and deploy.
