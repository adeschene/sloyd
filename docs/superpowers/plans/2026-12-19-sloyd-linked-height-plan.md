# fu 1125 plan: a linked leg's height move refused

As written before the build (2026-12-19); what changed at build is in the spec's "Amended at build" (the decider sits in `legSockets.ts`, the sentence names the fitted ends, not inside a gesture). DEPLOYED `1a9ab22c`.

Branch `linked-height-1125` from master. Spec: `docs/superpowers/specs/2026-12-19-sloyd-linked-height-design.md`.

## Task 1: tests first (red)
- `src/document/linkedHeight.test.ts`: the decider on the `distinctPins()` stool.
- Linked Front right, Y -1/4 and +1/4: refused, the sentence names Back left.
- Linked, X or Z typed: null (the re-fit keeps the length).
- Unlinked Front right, Y: null.
- A hand-typed top tenon (not fitted): null. A leg under no seat: null. No position change: null.
- `store.legTurns.test.ts`: the old 'left stale' test becomes refused, the doc the same object, no undo entry.
- Store: the linked pair moved together on Y (moveGroupTo, Y only) still followed and pinned.

## Task 2: the decider
- `heightRefusal(doc, ids, position)` in `treeEdit.ts` beside `turnRefusal`; exported through `document.ts`.
- Clauses: leans; Shape with another user by storageKey; position changes; seated with a fitted top (BEFORE pairing); `fitTop` at the new place changes a stored field.
- Needs a `legSockets.ts` helper exporting the shared-field comparison (changesNothing without position).
- Check the layer order (treeEdit importing legSockets) against `layers.test.ts`; place the decider where the imports allow.

## Task 3: wiring
- `updateBoards`: `postureRefusal ?? turnRefusal ?? heightRefusal`, before any mutation.
- Properties: X, Y, Z read the decider as TurnField does; the sentence under Position; the field shows the stored value.

## Task 4: checks
- Mutate each decider clause and the store wiring; each must turn a test red.
- `npm run build`; the full suite in a detached worktree; a fresh-subagent review.
- Browser on dev: a new project with the stool, type Y on Front right (sentence, field reverts, no undo), then on an unlinked leg (followed).

## Task 5: records
- inv 57 or 58 line (full, condensed, CLAUDE.md), module-map, fu 1125 status, exports allow-list unchanged.
- Stop before merge and deploy.