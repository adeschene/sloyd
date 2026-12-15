# Sloyd: a stored glue-up on the part (fu 556)

**Date:** 2026-12-14 · **Status:** approved and shipped: merge `e0c48b10` (fu 556, schema 61), DEPLOYED 2026-12-14 (`docs/rounds.md`).

**Origin:** fu 556 (glue-ups spec `2026-10-29-sloyd-glue-ups-design.md` §2, option B). The user: "go ahead with 556", then, asked
what it is for, "use your best judgement". So every call below is Claude's, each with its reason.

## Intent

Today every glue-up is DERIVED: Buying decides it from the shop's stock list (browser-level, `sloyd.shop.v1`) and prices, and only
for by-the-piece materials. The document never knows a part is glued, so:

- the cut list (built from the document) cannot show the strips, and a hardwood (board-foot) project never gets strips at all;
- a woodworker cannot say "I glue this top from four strips", which is often a choice (grain match, stability, the jointer's width),
  not a stock shortage;
- the Plans drawings have nothing to draw glue lines from (fu 562 waits on this).

This round stores the woodworker's choice on the part: "glue this part from N strips". Where it is set, it governs; where it is not,
everything is derived exactly as today.

## Goals, non-goals, anti-goals

**Goals**
1. `Board.glueUp?: { strips: number }`, set in Properties for a solid, long-grain part (grain along length or across): N equal
   strips side by side across the part's width, 2 ≤ N ≤ `GLUE_MAX_STRIPS` (24).
2. The cut list prints it under the part's row as a setup line, in every buying mode.
3. Board-foot Buying counts the strips (with the project's glue allowances), not the finished part.
4. By-the-piece Buying buys the stored strips instead of deriving a glue-up for that part.
5. The Labels sheet prints the strips' stickers (fu 563) in every buying mode.

**Non-goals (Claude's calls)**
- A stored lamination or scarf (face or end glue-ups): derived as today. The woodworker's common choice is an edge glue-up; the
  other two are rarer and each would need its own field.
- Unequal strips, strip widths typed by hand, or a stored stock thickness: N equal strips, as Buying's derived glue-ups are.
- Glue lines in the viewport or on Plans: fu 562, next.
- Generate and joinery never author a glue-up (the AI's schema is unchanged).
- A suggestion of N in Properties from the shop (Properties does not read the shop; the woodworker types N).

**Anti-goals**
- **Any change to a part with no stored glue-up**, in any output (cut list, Buying, labels, weight, Plans): byte for byte as today.
- **A stored glue-up silently lost.** It is a stored field: the schema bump (below) makes an older build REFUSE a project that may
  carry one, rather than drop it on load and erase it on the next autosave.
- Two parts with different glue-ups sharing one cut-list row.

## Approaches

- **A. Store the strip count only; everything else derived from it (CHOSEN).** The field is one integer; strip sizes come from the
  part and the project's existing glue allowances (`stock.glueWidth`, `stock.glueLength`), exactly as Buying derives them today, so
  there is ONE strip geometry.
- B. Store the count and a stock thickness (or a stock size) per glue-up. Declined: it ties the document to the shop's list, which is
  browser-level and changes under the project; Buying already picks thickness by price.
- C. Store nothing; print Buying's derived strips on the cut list. Declined: impossible as built (the cut list cannot see the shop),
  and it would still give a board-foot project nothing.

## Design

### 1. The field
- `Board.glueUp?: { strips: number }`, an integer 2..24. ABSENT when not set (never `undefined` or `null` on the object; the parts with
  none are byte for byte as before). SHARED in `LINK_FIELDS` (inv 45: linked parts share their shape), so it is on `Shape` too and
  every link, mirror and copy path carries it (a mirror needs no flag flip: strips are symmetric). It is an OBJECT, so it gets the
  same hand-written link plumbing as `lean`: excluded from `_sharedPrimitives`' check, compared by value in `sameShared`, copied in
  `sharedOf` and `sharedPatch`, read in `resolveBoard` and `groupSignature` (builder check).
- **Validation** (in `validateSharedFields`, which rebuilds every shared field for boards AND Shapes; `validateBoard` returns early
  for a part using a Shape, so validating there alone would drop it from Shapes): not an object, or `strips` not an integer in 2..24 → the key is DROPPED (malformed). On a part
  where it cannot apply (end grain, a sheet good, an edging strip has no board) it is well-formed but faulted: KEPT and ignored (the
  repo's rule: a faulted but well-formed entry is kept), and Properties says why (below).
- **Schema 61.** The step from 60 is empty (an absent field defaults). The bump exists for the refusal gate: a build at 60 rebuilds
  each part through `validateBoard`, drops the unknown key, and the next autosave erases every stored glue-up. Rolling back past it
  strands projects saved at 61 (export first). `docs/versioning.md` gains the row.

### 2. ONE strip geometry
A new `document/glueStrips.ts` is the ONE home of an edge glue-up's strip size, used by the cut list, both Buying modes and (through
Buying) the labels: for part P and N strips, along = `grainFootprint(P).w + glueLength`, across = `grainFootprint(P).h`, each strip
`thickness P.thickness × width (across / N + glueWidth) × length along`, P being the CORE-sized part for a banded part (the cut list
and Buying already work on the core, inv 54), named `${P.name} strip i of N`, id `${P.id}#glue:i`. `gluePlan`
(derived) builds its strips through it too, so derived and stored strips can never differ in size. (It lives in `document`, below
`purchase.ts` and `cutlist.ts`, which both import it; neither imports the other for this.)

### 3. The cut list
- The part's row stays at its finished size. A setup line is added: `Glue up from 4 strips, each 3/4" × 5-5/8" × 41"` (new words:
  copy review owed), after the row's existing setup lines.
- The row key includes the stored strip count, so two otherwise equal parts with different glue-ups (or one with none) are two rows.
  `rowKey` is a hand-built list (not inv 40's `satisfies` table): the count is appended only when present, so keys without one are
  unchanged.
- Board-foot stock: the row's `stockInches` (plain L×W×T in `stockInchesOf`) counts the N strips' volume, the allowances included,
  in place of the part's.

### 4. Buying by the piece
- A part with a stored glue-up (and where it applies) is never placed as a board, glued in place of planing (fu 558) or derived by
  `gluePlan`. It joins `glued` as a `GluePlan` whose strips are the stored N at each thickness that is thick enough and has a size
  holding one strip; the DEFAULT is the thinnest such thickness, the others its `others`. So the first half's price loop and the
  joint switch pick its thickness exactly as for any glue-up; the strip COUNT never changes.
- Its note: `Top (3/4" × 22" × 40"): glue up from 4 strips, 3/4" × 5-5/8" × 41" — as set on the part`, then the planing note when
  the chosen thickness reads thicker (new tail: copy review owed).
- When no thickness holds a strip: `Top (3/4" × 22" × 40") fits no pine stock — its 4 glue-up strips are 5-5/8" × 41"` and the part
  counts as unplaceable (new words: copy review owed). Never a fallback to a derived glue-up: the woodworker's choice is shown
  failing, not overridden.
- `buildPurchase`'s `glueUps` out array (fu 563) carries the stored strips like any glue-up.

### 5. Buying by the board foot
- The plain path builds its lines from the groups' `stockInches`, so it follows the cut list. The ROUGH path (fu 271, `isRough`)
  does not read `stockInches`: it finds each `cutStock` board by id and sums `length × width` per rough class (and `L × W × T` for
  parts too thick for the table). Both sums must count a stored glue-up's strips in place of the part (builder check; tests in
  rough mode too). No layouts (board-foot has none).
- `buildPurchase` also pushes (BEFORE the rough branch's early return, so rough mode gets them too) each stored glue-up's strips to its `glueUps` out array for a board-foot material, so the Labels sheet
  prints their stickers (fu 563) in that mode too. Sheet goods never.

### 6. Properties
- A "Glue-up" section for ONE selected part where it applies (a multi-selection shows no section: Claude's call, so "none" never
  meets `CountField`'s "mixed"). With none stored: a `Glue up from strips` button, which stores 2 strips. With one stored: a
  `Strips` count field (`CountField`, its `min` 2, max 24; out of range is refused with a sentence, inv 5, the field keeping the
  stored value) and a `Remove glue-up` button that removes the key. `CountField` cannot express "empty means none" (an emptied
  field is refused, and `null` means mixed), so clearing is the button, never an empty field; the field's shared behaviour for
  hole and hardware counts is unchanged. Under it, one line: the strip size from `glueStrips.ts` (`4 strips, each 3/4" × 5-5/8"
  × 41"`). New words: copy review owed.
- Where it does not apply (end grain, a sheet good) and a stored value is present: the section shows the value and one sentence
  why it is ignored, with a way to clear it. Absent and not applicable: no section.
- Every edit goes through the store and `treeEdit.ts` (inv 46), one undo step, linked parts edited together.

### 7. Everything else
- Weight: unchanged (the finished part's wood).
- Stretch (inv 64): the count is kept; the strips follow the new size.
- Refine (inv 56): a KEPT part goes in as stored, so its glue-up survives. A refined part's carry (`carryFromOriginal`,
  `featureCarry.ts`) copies grain and the stored features; `glueUp` is carried beside `grain` (Claude's call: otherwise Refine would
  silently drop it, against the anti-goal).
- The "As bought" weight (fu 995, fed by `bought`) rises for a part with a stored glue-up: its strips' allowances are bought wood.
  Expected; only such parts change.
- Generate: never authors it; the design schema is unchanged.
- Plans, the viewport, diagrams: unchanged (fu 562).

## Testing (hand-derived, each mutated red)
- Load: a malformed `glueUp` dropped; a well-formed one on an end-grain part kept; a schema-60 document loads with none; a project
  with one saves at 61; an older version number refuses as every bump does.
- Links: a glue-up set on one linked part shows on its partner; mirrors and copies keep it.
- Cut list: the setup line; two parts differing only in glue-up are two rows; a board-foot group's stock counts the strips.
- Buying by the piece: the stored count used (not the derived one) on a part that is too wide AND on one that fits a board; thickness
  by price among thicknesses holding a strip; the refusal when none does; the `glueUps` out array.
- Board-foot: the stickers via `glueUps`; sheet goods never.
- Properties: set, clear, refuse out of range; the ignored case's sentence.
- Every identity hash unchanged (no fixture stores a glue-up).

## Builder check (2026-12-14) and Claude's calls on it

A fresh builder read this design against the code: nothing for the user; four statements about the code corrected above (the
rough board-foot path, validation in `validateSharedFields`, the object-field link plumbing, `CountField`'s empty/mixed), and
Refine's carry decided (carried). Banded parts use the core; `rowKey` appends the count only when present; the as-bought weight
change noted.

## Records on shipping
fu 556 DEPLOYED (SCHEMA 61; rollback past it refuses projects saved at 61); `docs/versioning.md` row; `docs/module-map.md`
(`glueStrips.ts` new, its ONE-home row; `cutlist.ts`, `purchase.ts`, `Properties.tsx`); copy review of the new words as a follow-up;
fu 562 unblocked.
