# Proud fingers and tails (fu 487 + 499) — design

Status: DEPLOYED 2026-12-19 (merge `94a25b56`, `index-DWqgUBAX.js`, SCHEMA 77; built on branch `proud-ends-487`, amended as built: §4.3–§4.6 and §6 record the calls a review and the browser check made). Picked by Claude under the user's "Choose another feature-sized follow-up and build it"; every decision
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

### 4.3 The cut list words (draft; copy review owed)
- At a proud end the joint line prints the depth to CUT: `Box joint — 8 fingers 1/2" wide, 9/16" deep, …` for a finished 1/2"
  (finger sets and THROUGH dovetails, the stored depth plus the allowance; `setupLines` only). The reader never adds it in their head.
- One proud line per part, after its joint lines:
  `Proud 1/16": cut this part 1/16" over at each of the length min and max ends, so its fingers stand proud; sand or plane flush after
  glue-up. Every other mark on it is from the finished ends, 1/16" in from the cut ends; its drawings show the finished joint.`
  Kinds join (`its pins and fingers`); ends join by dimension (`the length min end and the width min end`).

### 4.4 Stations: measured from the FINISHED end (Claude's call)
Lengthening a part moves its cut end, so a hole `3" from the length min end` is 3-1/16" from the cut end. Rebasing every setup line
(holes, cuts, mortises, dadoes …) would touch every line-builder and split the sheet from Plans and the model. The banding precedent
(a banded part is drawn and measured at its finished size, `coreNote` says what is cut) is followed: every station stays the
model's, and the proud line says where they are measured from. A woodworker marks the finished line (the baseline) first anyway.

### 4.5 Diagrams and Plans stay the finished joint (Claude's call)
The part diagrams (cut list and Plans) are the model's drawing; their finger and dovetail notes keep the finished depth. The proud
line says so (`its drawings show the finished joint`). Seen in the browser check: a row reads 9/16" in its joint lines and 1/2"
under its diagrams; the sentence is the reconciliation. The user's eye on this is owed.

### 4.6 Readers of "what is cut" (all through `proud.ts`)
The cut list's row size AND row key (`cutSize`), `proudCutStock` for the cut list's cut parts (nesting, glue-up setup lines) and
Buying (`buildPurchase`), part labels' `Finished` line (`cutSize`; a proud piece's label reads its cut size and `Finished <size>`),
the glue-up panel's strip size, and a banded part's diagram note (`coreNote`, `cut … before banding`, now `cutSize`; found by the final review). The dovetail
bench stays the finished joint: the review proposed gauging its baseline at the depth to cut, but measured, that re-slopes every
tail (40 values moved, the pin fixed at the end), so it was reverted; its baseline is a mark from the finished end like every
other station. Weight stays the finished piece (`coreWeight`). At 0, `proudCutStock` returns `cutStock`'s array
itself and `cutSize` the core, so nothing churns and the identity hashes hold.

### 4.4 Invariant
New inv 72: **A proud allowance is what is CUT, never the model; `proud.ts` is its ONE home (`cutSize`).**

## 5. Field
`Proud allowance` in the cut list's settings row beside the glue-up allowances (class `cutlist-proud`), max 1/8", one undoable edit
(`setProud`, refused outside [0, 1/4"), never clamped). Locked while exploded with its neighbours (inside the same `EditLock`).

## 6. Calls recorded (Claude's, under the user's "use your best judgement")
1. One feature for fu 487 and 499 (the same allowance at the same kind of end).
2. Per project, default 0 (off): a project saved before this round reads exactly as before; turning it on is one field.
3. Half-blind and lipped dovetails are not proud (their tails stop in sockets): fu 499 narrowed, not closed.
4. Glue clearance (fu 487's second half) is a layout change, left open.
5. An end with an end band is left flush (a band's core and a proud end contradict).
6. Stations from the finished end (§4.4); diagrams and dovetail benches finished (§4.5); joint lines the depth to cut (§4.3).
7. Schema 77: the bump exists for the refusal gate (a 76 build would erase the field and under-cut every jointed part).

## 6a. Residue (record-only, fu 1129)
Edging strips and tape runs are sized from the finished length (a long-edge band on a part with proud length ends is 2 × the
allowance short of the cut part when the band type's length allowance is 0); the nominal stock name (`sectionName(cut)`) can stop
matching for a part proud on its width; the tails line's `each <Te> wide at the end` names neither end (cut or finished).

## 7. Tests
`src/document/proud.test.ts` (loader, store, `proudEnds`, `cutSize`/`proudCutStock`, the cut list, Buying, labels, `proudLine`), the
panel's field (`CutList.test.tsx`), the identity renders (`CutList.dovetailIdentity`, `CutList.splineIdentity`: the field asserted and
removed, the hashes unchanged). Mutations (each went red): Buying reading flush, the lap filter, the band skip, the finger and
dovetail depth, labels at 0, the early return at 0, the loader bound.
