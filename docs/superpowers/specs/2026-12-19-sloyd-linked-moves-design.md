# Sloyd — a linked leg's height move refused on every followed path (fu 1126) — design

2026-12-19. Status: APPROVED (the user: "Approved, drop the grab; write the plan and build it"); plan `docs/superpowers/plans/2026-12-19-sloyd-linked-moves-plan.md`.
Was: DRAFT (the user: "Refuse them; yes, write the short design"). Ruling taken: refuse, with fu 1125's words.
Precedent: `2026-12-19-sloyd-linked-height-design.md` (fu 1125, the typed move).

## The measurement (fu 1126's Status has it in full)

The `distinctPins()` stool through the store (linked legs: Front right + Back left, Front left + Back right; sockets bored with
FITTED tenons; both diagonal closures pinned), each case repeated with every leg unlinked:

| Path | One linked leg moved apart from its copy | Every leg unlinked |
|---|---|---|
| Typed Position (fu 1125) | refused | followed |
| Move tool snap commit (`commitSnapMove` → `translateBoards`) | written, that leg stale | followed |
| `moveGroupTo` / Align / spacing (`applyDeltas`), Front right + Front left | BOTH stale (one refused leg spoils the rest) | followed |
| The linked pair moved together, by any of these | followed | followed |
| Gizmo drag (a gesture) | stale | stale (fu 1120 (c)'s ruling: never followed) |
| Stretch (`stretchPlan`) | stale | stale (no follow at all) |
| Front right grouped alone, the instance moved by the Move tool | stale | followed |

No other writer of a part's position runs the follow: an assembly has no typed Position field (its moves are the Move tool, the
gizmo, `moveGroupTo` and Align), and the assembly Turn and Mirror and a part's own Mirror (`turnAssembly`, `mirrorAssembly`,
`mirrorLinkedPart`) are fu 1120 (b)/(c)'s, not moves.

## Decisions (Claude's, for approval)

**D1. One decider, widened: `movesRefusal(doc, moves)` (`legSockets.ts`), with `heightRefusal(doc, ids, position)` kept as
its typed form** (`moves` = each id → `position`; its callers, `updateBoards` and Properties' `PositionFields`, and fu 1125's
tests, unchanged). `moves` maps a world part id to its new (pre-lean) world position. fu 1125's clauses, unchanged, for each moved part `b`: its Shape has another user (by `storageKey`);
it sits, by the BEFORE pairing, in a level seat's socket with a fitted top (`isSocketOf`, `fittedTop`); and its re-fit at the new
place (`fitTop`) would change a stored field (`keepsStored` false). One clause is ADDED, the one fu 1125 never needed (only one
part could move): the move is NOT refused when every user of that Shape, at its own new place or where it stands, re-fits to the
same stored fit, judged by `storedFit` / `sameStoredFit`, the comparison `fitLegs` itself makes. So a linked pair moved
together stays followed (as measured), and a refusal fires exactly where the follow would refuse for this reason. A copy whose
re-fit is not a plan (under no seat, or faulted) counts as disagreeing, as today. The typed form's answers are unchanged for one target (its copy does not move, so the added clause never lets it through).
With several targets of one Shape at one typed position (a multi-selection's Position is not offered today), the added clause
judges them as the follow would.

**D2. The sentence:** fu 1125's, unchanged (`fittedMoveLinked`, `tenonText.ts`): `Front right shares its fitted ends with Back
left (linked): unlink it to move it alone.` The first refused part only, as today. No new words.

**D3. Where it is read, all refusing before any mutation (inv 4: nothing written, no undo entry, held points untouched):**
- **`translateBoards`** (the Move tool's commit and `moveGroupTo`), outside a gesture only: the moves are read off
  `translateItems`' result (the world parts whose position changed), so assemblies, turns and mirrors need no second
  computation. Inside a gesture (a gizmo drag) nothing changes: not followed, not refused (fu 1120 (c)'s ruling; fu 1125 F1).
  It returns the sentence or null.
- **`commitSnapMove`** returns it too (today `void`), and on a refusal drops the grab (as `cancelGrab`: the user grabs again)
  and sets a store `moveNotice`. Shown by ViewportControls under the Move tool, beside its "Select a part to move" hint, as
  `<p className="viewport-hint" role="alert">`. Read through ONE reader, `shownMoveNotice` (as `shownTapeNotice`): shown only
  while the document, the selection, the tool and `grabbed` (null when raised) are the ones it was raised against, so the next
  grab, a selection change, a tool change, an undo or any edit hides it without a writer of its own.
- **`applyDeltas`** (Align, space evenly, pitch, gap) returns it; AlignSection already shows a returned string (`refused`,
  cleared on a document or selection change). No panel change.

**D4. Tests** (a new `store.linkedMoves.test.ts`, the `distinctPins()` stool):
- the Move tool, one linked leg −1/4" on Y: refused (the document the same object, no undo entry, the grab dropped, the notice
  the sentence); on X: followed (the re-fit keeps the ends); unlinked: followed;
- `moveGroupTo` outside a gesture, and Align to a value, of Front right + Front left: refused, nothing written; every leg
  unlinked: followed; the linked pair (Front right + Back left) together: followed (the added clause);
- inside a gesture (`beginGesture`, `moveGroupTo`): not refused (written, as today);
- space evenly / gap on Y, one linked leg moved: refused;
- Front right grouped alone, the instance moved by the Move tool on Y: refused; unlinked: followed;
- the decider alone: the added clause mutated off (the linked pair together refused) goes red; fu 1125's tests stay green
  unchanged (the typed form kept);
- **the decider against the follow** (as fu 1125's review matrix): over every path here (Move tool, `moveGroupTo`, Align to
  each target, space evenly, pitch, gap), every subset of legs of size 1 to 4 (and each grouped alone), moves of ±1/4" and ±1"
  on each axis, linked and unlinked: `movesRefusal` is non-null EXACTLY when the unguarded edit (the follow run on the plain
  move) leaves a moved leg stale for this reason (`legCopiesDisagree` or the stray sentence). Align and spacing give each item
  its own delta and can put a copy under no seat, which is where the added clause could drift from `fitLegs`; the matrix is
  what checks it.
- `shownMoveNotice`: null after a selection change, a tool change and an undo.
- Browser (dev, the user's Chrome, on a duplicate stool): Move tool, Front right's corner to a point below: the sentence under
  the tool, nothing moved; Align Front right + Front left to the floor: the sentence in the Align section; the linked pair
  together: followed.

## Non-goals (record-only)

- A gizmo drag: unfollowed and unrefused, by fu 1120 (c)'s ruling.
- Stretch: it runs no leg follow at all, linked or not (a leg wholly past the line is left stale); a separate question.
- No schema change (still 76); rollback free. Inv 58's fu 1125 clause widens from "a linked leg's typed move" to "a linked
  leg's move (typed, the Move tool, a group move, Align, spacing)" in all three places.

## Records

fu 1125's spec non-goal ("the other paths that can move one linked leg apart from its copy") is superseded by this design for
the Move tool, `moveGroupTo`, Align and spacing; the gizmo and Stretch stay its non-goals.

## Q1 (for the user)

None needed to build. One call of Claude's worth a look: on a refused Move-tool commit the grab is DROPPED (rather than kept in
hand for another target), so the sentence is not hidden by a live grab marker; a kept grab would let the user try another point
straight away.
