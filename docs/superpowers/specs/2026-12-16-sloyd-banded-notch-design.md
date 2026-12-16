# Sloyd — a notch through an edge band (fu 1098 (b))

Status: APPROVED by the user 2026-12-16 ("Design and wording approved, build it yourself"); BUILT on branch `banded-notch-1098b`; MERGED and DEPLOYED 2026-12-16 as `3e4ae88d` (`index-CkG2iw_j.js`). Amends the open holes spec (2026-12-15) §4.

## 1. What was measured (2026-12-16, scratch test on `2c964577`, removed)

An 18 × 6 × 3/4 birch-ply drawer front banded on its width-max side, with a 1-1/2" open finger pull through that side
(fu 331's `PULL`), against a 1/4" maple solid band and a tape band:

| Case | `holeFaults` | `bandFaults` | strips / tape | glue lines |
|---|---|---|---|---|
| open pull, stopped or through | `breaks-out` (the band clause at `holeFaults.ts:975`) | none | 18-1/2" / 19", unchanged | full length, across the notch |
| mid-run RECT notch (2" wide, 1/2" deep, full thickness) through the same band | — (no fault) | none | unchanged | full length, **across the notch, through air** |

So:

- The band clause is reachable by construction, as recorded: any open notch on a banded side faults.
- It is NOT the app's rule for notches in general. A rectangular notch mid-run through a band is accepted. The model is band
  first, then cut (strip length unchanged, `runCuts` P12/P13 shortens a run only for a cut at an END of it). The open notch
  is the one shape refused.
- The visible harm the clause was guarding against already exists for rect notches. `glueLines` (`banding.ts`) draws a solid
  band's seam as two straight lines over the full side. Plans (`drawing.ts:519`) and the viewport (`BoardMesh.tsx:382`) draw
  them unclipped, across the notch's gap, which breaks inv 16 ("a line sits only on a drawn feature"). The same holds for a
  face hole whose mouth crosses the seam. Glue-up seams (fu 562) are already right: `glueSeams.ts` slices the part's own bodies
  (`sliceOutline`), so they stop at a hole's rim.

## 2. The ruling (Claude's recommendation)

1. **An open notch may cross a banded side.** Drop the band clause from `holeFaults`' `exempt`, for tape and solid alike.
   The shop order is the one rect notches already assume: band the edge, then bore the notch through band and core. Strips,
   tape runs, core size, weight and `bandFaults` are unchanged (measured: none reads holes). Tape is not asked to follow the
   curve; it is cut by the bit like the core. Alternative considered: solid only. Rejected, because a rect notch through tape is
   already accepted, so refusing the round one would be the same inconsistency again.
2. **A solid band's glue lines are drawn only on wood.** `glueLines` keeps its runs and mitres as the DECISION (which
   sides, where a run stops, give-way, mitres: unchanged). Each RUN line on a broad face is then clipped to where the
   seam plane meets the part's surface, by the slicer glue-up seams already use (`sliceOutline` at the seam plane, kept
   to its segments on the two broad faces and on any bore or notch wall between them). So the line stops at a notch's
   or a hole's edge and runs down its wall, as a glue-up seam does. Mitre lines are untouched (they sit at a corner no hole may
   reach without faulting). This fixes the pre-existing line through air over rect notches and face holes too. It is the
   real cause; the fault only hid it for one shape.
3. **Nothing else changes.** `openNotch`, `holeInStock`, every other fault kind and every band number. No new words: a
   banded notch shows no message, as an unbanded one shows none.

## 3. Schema

No bump. No field is added and none is read differently on load. `open` is known since 69. A project with a banded notch
saved by this build and opened on the current production build (70) loads with `breaks-out` on that hole. The row is
well-formed, so it is kept with its flag (versioning: "a faulted but well-formed one is KEPT"), and the next build shows
it clean again. Rolling back costs nothing. To be confirmed by a load test, not assumed.

## 4. Tests (each mutated red)

- `openHole.faults.test.ts`: the banded case flips to no fault, for tape and solid, stopped and through. A corner, a sliver,
  a cam pair and an end-cut entry on a banded side still break out.
- `banding.test.ts` (glue lines): over a mid-run rect notch, a stopped pull, a through pull and a face hole crossing the seam,
  the drawn segments never pass through air: every sampled point lies on the part's surface. Wall segments appear for each.
  An un-notched part's lines are unchanged, exactly (ends, order, count).
- Plans: the band's tagged segments over the notch fixture.
- The open-holes load test: a banded notch at 70 round-trips its flag.

## 5. Verification

Dev server in the user's Chrome: the banded pull drawn (band texture on the notch walls, the glue line stopping at the
notch, top and bottom), Plans and the cut list. The look is the user's eye. Production by bundle hash and CSP only (the
deployment rule).

## 6. Residue (record-only)

- A CLOSED hole bored into a solid band's strip (into the band from the face, or into the edge) is never judged against the
  band. `holeFaults` reads bands only at the exemption and at a stopped profile (`holeFaults.ts:785`). Mortises refuse the
  same thing (`bandsMeet`). Unchanged here.
- The other order (bore first, band after, the band closing the notch) is not modelled.
