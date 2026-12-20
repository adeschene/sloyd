# Sloyd — four-finger box-joint corners (fu 489, narrowed)

Status: BUILT 2026-12-19 on branch `fingers-489` (Claude's pick under "choose a feature-sized task/follow-up, use your best
judgement when it comes to questions, and build it"; every decision below is Claude's call, recorded with its reason). No
schema change (77). Browser check 5/5 PASS 2026-12-20 (`docs/browser-verification-four-finger-corners.md`).

## Intent

A short drawer side, a tray rim or a box lid's skirt is often too short for five fingers at the width the stock suggests
(1/2" stock, a 2" side: four 1/2" fingers). Today Box joint refuses (`too narrow for five 1/2" fingers`) and the
woodworker must take narrower fingers than they want. Fu 489 asks for corners with fewer than five fingers.

## What was measured (scratch test, not committed)

The floor of five exists because a part's box-joint reading is PART-LOCAL (`fingerSetAt`, about thirty callers: the cut
list, Refine's keep, joinery's left-alone, the store's refusals, Stretch, drawings) and never consults the partner. With the
floor dropped to three (layout, `readSegments`, and `segmentsAt` taking one notch):

- an existing hand-cut equal-thirds tenon (two edge notches through the thickness) READS as a three-finger set, and
- a single centred open slot (a bridle's slot, an open mortise) READS as a three-finger set,

so every saved project holding either shape would silently turn into box joints on load (no schema gate guards a
recogniser): joinery would leave the part alone, Refine would keep it whole, the cut list would print a finger line for
a tenon. Fu 489's named remedy ("teach the tenon finder to give way") would make that worse, not better.

With the floor at FOUR: a planned four-finger drawer reads on all eight ends, pairs at all four corners, and `findTenons`
claims nothing on any part (both parts of a four-finger corner leave TWO rectangles of wood at the end, never one). The one
new part-local reading is the four-segment alternating shape itself (two equal through notches, equal fingers), which is
what a four-finger box-joint end is.

## Decisions (Claude's calls)

- **D1. The floor is four, not three.** Layout (`fingerLayout`) and reading (`readSegments`, both passes) refuse
  `N < 4`. Reason: the measurement above; four carries no tenon or slot ambiguity. Three fingers stays open in fu 489: it
  needs a reading CONFIRMED by the partner (the `fingerCorners` route) for every part-local caller, a design of its own.
- **D2. Nothing else about the layout changes.** `N = 4` is even, which the layout already allows on an even corner (a
  finger at one edge, a notch at the other). An uneven corner still needs an odd count (its `'even'` refusal and
  `oddFingerWidth` as before); a peeled (span-read) set has a notch at both ends, so it is odd and at least five anyway.
- **D3. Words.** `boxTooShort`: "too narrow for four <w> fingers"; Stretch's `boxJointsTooShort` unchanged (it names no
  count). Its doc comment: a corner shorter than four fingers (`H < 3¼w`: `k = 3` and a sliver under `w/4` merged).
- **D4. Tests.** A four-finger drawer plans, is complementary, pairs at four corners, and `findTenons` claims nothing on
  any part, every phase and odd end (the existing `EVERY` matrix widened to four-finger heights); three still refuses; the
  equal-thirds tenon and the centred slot still read as no set (pinned, so a later floor change meets them). Mutations: the
  floor back to five (the four-finger tests red), down to three (the tenon/slot pins red).

## Non-goals

Three-finger corners (above); glue clearance (fu 487); any change to Stretch beyond the floor it shares.
