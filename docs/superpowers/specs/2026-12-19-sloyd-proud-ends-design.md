# Proud fingers and tails (fu 487 + 499) — design

Status: DRAFT 2026-12-19. Picked by Claude under the user's "Choose another feature-sized follow-up and build it"; every decision
below is **Claude's call** (the user delegates questions: memory "delegates decisions; record them"). Schema 77.

## 1. What and why

Sloyd models the finished, flush corner: a box joint's fingers and a through dovetail's tails and pins are exactly the mating
part's thickness deep. In the shop they are cut a hair long, 1/32" or 1/16" (about 1 mm), so after glue-up they stand proud of
the mating faces and are sanded or planed flush. Cut to the model's numbers, the fingers end up short of flush if anything moves,
which is why nobody cuts them that way. Today a woodworker has to add the allowance in their head, to every jointed part's length
and every finger and tail depth. fu 487 (box joints) and fu 499 (dovetails) ask for it; they are one feature.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) A per-project **Proud allowance** (`stock.proud`, inches, default 0 = off) beside Saw kerf and the glue-up allowances.
- (G2) With it set, every part is CUT that much longer at each proud end: the cut list's size, Buying, nesting and part labels
  read the cut size. A proud end is each box-joint finger set's end and each THROUGH dovetail's end (tails and pins).
- (G3) The cut list says so on the part, once: which ends, and that the fingers / tails there are cut that much deeper than the
  joint line prints.

**Non-goals (follow-ups)**
- Half-blind and lipped dovetails (their tails stop in sockets; whether to leave the pins proud is a separate call).
- Glue clearance (a few thou of slop in the joint): a layout change, not a length one.
- Drawing the proud wood in the model, Plans or part diagrams: the model stays the finished joint.
- Per-joint allowances.

**Anti-goals**
- **A project with the allowance at 0 is byte for byte as before**, cut list included.
- The model is never changed: no stored size, cut or joint moves (the banding precedent, inv 54: the model is the FINISHED size,
  the cut list prints what is cut).
- No reader computes a proud size on its own: ONE home.

## 3. Approaches (Claude's call)

- **A. Cut-list-only, composed with the banding core (chosen).** One module, `proud.ts`: `proudEnds(board)` (which ends) and
  `cutSize(board, bandTypes, proud)` = `coreSize` plus the allowance per proud end. Every "what is cut" reader goes through it:
  the cut list row size, `cutStock` (Buying, nesting), part labels, the glue-up panel's strips.
- B. Lengthen the parts in the model: every joint, check and drawing would see wood that is not in the finished piece.
- C. Print an instruction only, sizes unchanged: Buying and nesting would under-buy by the allowance, and the user would
  still add it to every size by hand.

## 4. The design

### 4.1 The field (schema 77)
`stock.proud`: inches, kept in [0, 1/4"), else 0 (a typo, not an allowance; the store refuses the same). Field `Proud allowance`
in the cut list's settings row, max 1/8". Harm a 76 build would do: its loader rebuilds `stock` key by key and drops `proud`;
the next autosave erases it, and the cut list and Buying silently go back to flush sizes. So a 77 file is refused by a 76 build.
Document-level, no step (absent = 0).

### 4.2 Proud ends
`proudEnds(board)`: the distinct (dim, end) pairs of `fingerSets(board)` and of `dovetailsOf(board)` entries with neither `lap`
nor `lip`. Recognised, never stored. A part's cut size grows by `proud` on `dim` for each.

### 4.3 The cut list words (draft, copy review)
One setup line per part with proud ends, after its joint lines:
`Proud <p>: cut <p> long at the <dim> <end> end (and …), and cut the fingers / tails / pins there <p> deeper than printed, so
they stand proud; sand or plane flush after glue-up.`

### 4.4 Invariant
New inv 72: **A proud allowance is what is CUT, never the model; `proud.ts` is its ONE home (`cutSize`).**

## 5. Left to the builder
Exact names; whether the part labels' size line shows the cut size (yes, as it shows the banded core today).
