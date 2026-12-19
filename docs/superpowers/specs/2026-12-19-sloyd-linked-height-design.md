# Sloyd — a linked leg's height move refused (fu 1125) — design

2026-12-19. Status: DEPLOYED 2026-12-19 (merge `1a9ab22c`, `index-CxQKIh89.js`; the words approved: "Yes, go ahead"). APPROVED (the user: "Approved, write the plan and build it"); built on `linked-height-1125`, see "Amended at build"; plan `docs/superpowers/plans/2026-12-19-sloyd-linked-height-plan.md`.
Was: DRAFT (the user: "Refuse it; yes, write the short design"). Ruling taken: (a), refuse; (b), carry the copies, declined.

## The measurement (fu 1125's Status has it in full)

The four-legged stool through the store (`distinctPins()`: linked legs, sockets bored with FITTED tenons, both diagonal closures
pinned), legs moved ±1/4" on Y only:

| What moves | Today |
|---|---|
| One linked leg alone (typed Y) | written; the follow refuses; that leg stale, the other three pinned, its copy untouched |
| Both legs of a linked pair, or all four, together | followed: each re-fitted to meet the seat, all pinned, one undo entry |
| One unlinked leg | followed, the same |

Why: the follow re-fits a fitted leg with `fitTop`, which rewrites its `length` (and the level end cut and tenon with it), not only
its `position`. `length` lives on the Shape the linked copies share, so the moved leg and the copy that stayed would need two
lengths: `fitLegs` returns `legCopiesDisagree` and the follow skips the group.

## Decisions (Claude's, for approval)

**D1. One decider, `heightRefusal(doc, ids, position)` (`treeEdit.ts`, beside `turnRefusal`).** A position patch on world part
`b` is refused when ALL of:
- `b` leans and its Shape has another user (by `storageKey`, exactly `turnRefusal`'s test: copies of one definition move
  together and are not "another");
- the patch changes `b`'s position;
- `b` is seated with a FITTED top in a level seat: a seat row with `isSocketOf(seat, row, b)` (read BEFORE the move, as the
  follow pairs) and `fittedTop(seat, b, row.diameter, units, row.taper)` (the follow re-fits only such a tenon);
- the re-fit at the new place (`fitTop` on `b` moved) would change a field the Shape stores: anything `changesNothing` compares
  except `position` (length, end cuts, tenons, holes, mortises).

So it fires exactly when the follow would refuse for this reason, and nowhere else: a typed X or Z on the stool re-fits to the same
length and is followed as today; a hand-typed tenon (`fittedTop` false) or an unseated leg moves as today; an unlinked leg is
followed as today. Named with the copies that share it, the first refused target only (as `turnRefusal`).

**D2. The sentence** (owed the user's eye; draft, in `treeEdit.ts` beside `leanTurnLinked`):
`Front right shares its length with Back left (linked): move them together, or unlink it to move it alone.`
"Length" because that is the shared field the move would change; "move them together" because that path is followed today.

**D3. Where it is read.** `updateBoards` refuses before any mutation (inv 4: nothing written, no undo entry), the same line as
`postureRefusal ?? turnRefusal`, and returns the sentence. The Position block's X, Y and Z fields read the same decider, shaped as
`TurnField`: the commit is refused, the field shows the STORED value again (inv 5), and the sentence shows under Position
(`field-error`, `role="alert"`) while the attempt is still refused; it clears on the next accepted edit or a selection change.

**D4. Tests** (`store.legTurns.test.ts` and a new `linkedHeight.test.ts` for the decider):
- the existing "linked, typed Y −1/4": Front right left stale" becomes: refused, the document unchanged (same object), no undo entry,
  the sentence names Back left; and +1/4" too;
- typed X and Z on the linked stool still followed (the existing `paths` tests stay green, unchanged);
- the unlinked stool's typed Y still followed (unchanged);
- the linked pair moved together on Y still followed (new: `moveGroupTo` on Y only; the decider is not on that path);
- a linked leg with a hand-typed top tenon (not `fittedTop`): not refused; a linked leg under no seat: not refused;
- the decider alone: each clause mutated off turns a case red.
- Browser (dev, the user's Chrome): type Y on Front right of a duplicate stool: the sentence, the field back to its stored value,
  nothing in the undo stack; type Y on an unlinked leg: followed.

## Amended at build (2026-12-19)

- **The cause, corrected (measured with `legTenonPlan` on the moved leg):** the re-fit does NOT change `length`. `fitTop` keeps the
  length, slides the leg along its own axis back to the seat (a typed Y −1/4" nets about −0.008" in Y and ±0.05" in X/Z), and
  re-levels both end cuts (by about 0.008"). The end cuts are what the linked copies share and would disagree on. The measurement
  table above stands; its "Why" and D2's word "length" were wrong (the "linked pair moved together" case does not lengthen either).
- **D2, the sentence:** `Front right shares its fitted ends with Back left (linked): unlink it to move it alone.` (`fittedMoveLinked`,
  `tenonText.ts`). "Move them together" dropped: it re-seats both copies too, so it is no way to change a height. Owed the user's eye.
- **D1, placed in `legSockets.ts`** (it owns `fitTop`/`fittedTop`; `legSockets` already imports `treeEdit`, so the other way
  round would cycle). Two clauses dropped as mutation survivors no test could reach: "`b` leans" (only leaning legs are bored) and
  an unchanged-position skip (an unmoved fitted leg's re-fit changes nothing). The copies check (a Shape whose only users are
  placements of one definition) survives mutation: deleting the copy drops the Shape; kept as `turnRefusal`'s guard.
- **D3, not inside a gesture** (final review F1): a gizmo drag writes `updateBoard` every frame inside `beginGesture`, where the
  follow does not run; refusing there froze the drag with no sentence. `updateBoards` reads the decider only when not gesturing.
- **Seen in the browser, record-only:** a typed Y on an UNLINKED fitted, seated leg is re-seated by the follow, so the field shows
  where the leg went (typed −1-1/16", stored −3/4"), not what was typed. Pre-existing (fu 436 + 448's re-fit), not changed here.

## Non-goals (record-only)

- (Superseded for the Move tool, `moveGroupTo`, Align and spacing by fu 1126: `2026-12-19-sloyd-linked-moves-design.md`.)
- **The other paths that can move one linked leg apart from its copy** (the Move tool's snap commit and `moveGroupTo`, Align and
  space evenly): they have no field to show a sentence in, and a silent refusal reads as a broken tool. They stay as today: the move
  is written, the leg is stale, and Bore leg sockets then says fu 1123's words. (A gizmo drag is a gesture and is not followed at
  all, as before.)
- Carrying the copies (ruling (b), declined).
- No schema change (still 76); rollback free.

## Q1 (for the user)

None needed to build; the sentence's words (D2) are owed your eye in the browser check.
