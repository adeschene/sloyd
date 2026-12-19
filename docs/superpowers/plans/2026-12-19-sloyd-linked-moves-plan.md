# fu 1126 plan: a linked leg's move refused on the Move tool, Align and spacing

As written before the build (2026-12-19); what changed at build is in the spec's "Amended at build" (the decider judged against the follow itself: a leg moved off its seat skipped, a copy re-fitted under whatever seat it stands, the seat at its new place; fu 1125's keep-the-ends shortcut retired). DEPLOYED 2026-12-19, merge `904b2355`, `index-hQEq8voW.js`.

Spec: docs/superpowers/specs/2026-12-19-sloyd-linked-moves-design.md (approved; Q1: a refused Move-tool commit drops the grab).
Branch: linked-moves-1126 from master. No schema change; rollback free.

## Task 1: the decider (legSockets.ts)
- movesRefusal(doc, moves: ReadonlyMap<string, readonly number[]>): fu 1125's clauses per moved part, plus the added clause:
  every other user of its Shape, at moves.get(u) ?? its own place, re-fits (its BEFORE seat row, fittedTop) to the same
  stored fit (storedFit / sameStoredFit); a copy with no plan disagrees.
- heightRefusal(doc, ids, position) becomes a wrapper (ids → position); callers unchanged.
- Tests first (store.linkedMoves.test.ts, decider block): the pair together not refused; one copy refused; typed answers unchanged.
- Mutate: the added clause off; "no plan" counted as agreeing.

## Task 2: the store
- translateBoards returns string | null: outside a gesture, moves read off translateItems' result (world parts whose position
  changed), movesRefusal before edit(); inside a gesture unchanged.
- commitSnapMove returns it; on a refusal: grabbed null, moveNotice {text, doc, selectedIds, tool} set; shownMoveNotice(s) the
  ONE reader (null unless doc, selection, tool are the raised ones and grabbed is null).
- applyDeltas returns it (Align, distribute, pitch, gap through their existing returns).
- Tests: Move tool Y refused (doc same object, no undo, grab dropped, notice), X followed, unlinked followed; grouped alone;
  moveGroupTo and Align of Front right + Front left refused, the linked pair followed, all unlinked followed; inside a gesture
  written; gap on Y refused; notice hidden after selection, tool, undo, a new grab.

## Task 3: the panel
- ViewportControls: under the Move tool, <p className="viewport-hint" role="alert"> with shownMoveNotice. Test it renders and hides.

## Task 4: decider against the follow (the matrix)
- Paths x leg subsets (1-4, and grouped alone) x moves (±1/4", ±1" on X, Y, Z) x linked/unlinked:
  not refused ⇒ every moved leg ends socketed; refused ⇒ the plain move (translateItems) leaves a copy-disagreement
  (socketPlan by the follow's sentence). Record any mismatch; do not loosen to pass.

## Task 5: records and gates
- Inv 58 (full, condensed, CLAUDE.md line), module map, fu 1126 Status, spec "Amended at build" if anything moves.
- Every clause mutated; full suite in a detached worktree; npm run build.
- Fresh-subagent final review; fix findings test-first.
- Browser on dev (the user's Chrome, a duplicate stool): Move tool sentence, Align sentence, the pair together followed.
- Stop for the user's merge and deploy.
