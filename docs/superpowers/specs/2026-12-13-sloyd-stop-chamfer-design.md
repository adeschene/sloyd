# Sloyd — "Stop it": an Angles chamfer made a stopped chamfer in place (fu 894)

Date 2026-12-13. The user's order (2026-12-12: 894 after 892 + 1053) and "go ahead with 894", which answers the entry's
"ask first". Earlier, for this batch, the user said "just dive in": every call below is Claude's, with its reason. **No schema change**: both
stored forms exist (the stopped chamfers spec's `ProfileCut` chamfer, and since schema 56 its unequal legs). `DESIGN_SCHEMA` is
untouched, so fu 322's compile probe does not apply.

## 1. Purpose

The stopped chamfers spec (C4) keeps one form per wood. A chamfer the whole length of a straight edge is an Angles chamfer, and a
stopped one is a profile. Turning one into the other used to mean deleting the Angles row, adding a Chamfer profile on the
same edge, and retyping both legs. This adds that conversion as a button on the Angles chamfer row.

## 2. Calls (all Claude's)

- **S1: Which rows convert.** An Angles `chamfer` row converts only when `chamferFields` reads it AND its canonical edge
  is a broad face meeting a side (`along === 'thickness'`: 8 of the 12 edges). The 4 edges that run through the thickness are
  vertical arrises that no profile can hold, so their rows show no button. Reason: a profile always runs on a broad face's
  side.
- **S2: The mapping, pinned by volume, not by argument.**
  - The broad face is `alongFrom` → the profile's `face`.
  - The side is `{ across: face, from }`.
  - `legFace` (into the side's dimension, i.e. across the broad face) → `size` (Reach).
  - `legAlong` (into the thickness, down the edge) → `depth`.
  - The result goes through `profileFromFields`, so equal legs store no `depth` key (schema 56's canonical form).
- **S3: The run.** Stopped, seeded exactly as Run → Stopped and the Chamfer preset: `min(3, L/4)` in from each end.
  `stoppedSeed` moves from `Profiles.tsx` into `profiles.ts` as its one home. Reason: a stopped run is the only form a straight
  chamfer may take as a profile (C4). The stations are then edited in the Profiles row as usual.
- **S4: Not on a shaped side.** If the End to end profile on that side would be swept (`isSwept`: the side follows a curve), the
  profile would follow the outline, but the Angles chamfer is a flat plane. That is different wood, not a conversion, so the
  converter returns null and no button shows. Same for a leg already past its dimension (the row's "bigger than its edge" note).
- **S5: One fit decider.** The Profiles Add menu's `fits` checks become `profileAddRefusal` in `curveRefusal.ts`, a sentence or
  null, read by both. The checks: the chunk-1 curve's faults when not swept, the new profile's own faults, a fault ADDED to any
  stored profile (`profileRefusal`, the same keys as `addedToStored`), and the hole and mortise refusals. For Stop it, the
  check runs on the part with the Angles row already removed.
- **S6: Withheld with a reason (fu 388).** When the decider refuses, the button is disabled and the reason shows beside it
  (`role="status"`). The row's alert carries only what the store refuses.
- **S7: One store action, one undo entry.** `stopChamfer(boardId, cutId)` removes the Angles row and appends the profile in ONE
  `mapWorld` write, so a Shape's users and mirrored placements each get their own hand (inv 44, 45). It applies the guards
  `addProfiles` applies (`readOnly`, `jointClearRefusal`, `slotRefusal`), decided before `edit()`, then `judgeHeld()`. Null and
  nothing written for a row that does not convert. Reason: a remove then an add would be two undo entries, and a refused add
  would leave the chamfer already gone.
- **S8: Words (owed to the copy review).** The button reads `Make it stopped`. Its title: `Replace with a stopped chamfer under
  Profiles, 3" in from each end`, the length in the project's units and `min(3, L/4)` as seeded. Reason: the entry's working
  name "Stop it" reads as "halt" on a button.

## 3. Verification

- Unit tests:
  - per convertible edge, unequal legs both ways: the End to end profile is the Angles chamfer's SAME wood (equal volume,
    and both together remove no more than either); the STORED stopped run is contained in the plane's wood and its mid-run
    section (`sectionCaps`) is the plane's, area ½·legFace·legAlong (mutations: swapping size and depth, flipping the face or
    side: 8–11 tests red each). Bands never enter the bodies (inv 54: the model is the finished size), so a banded side
    converts with the same legs; its test pins only that it converts, not a band-specific volume;
  - the 4 vertical edges, a swept side and an overlong leg give null;
  - equal legs store no `depth`;
  - one undo restores the row exactly;
  - a refusal writes nothing;
  - a Shape-shared part and a mirrored placement get the right hand.
- Panel: the button converts, and is withheld with its reason.
- Browser (the viewport has no unit tests): the stopped chamfer draws with its run-outs; the Profiles row reads Reach and
  Depth; undo brings back the Angles row; no console errors.
